// Personnages 3D. Chaque modèle est chargé à la demande (jamais tous en
// mémoire), et l'absence de fichier ne bloque jamais le jeu : on retombe
// simplement en vue subjective.
const Character = (() => {
  const DIR = "assets/models/";
  // Les modèles sont livrés déjà mis à l'échelle (1,80 m, pieds à l'origine)
  // par tools/build_characters.py — voir « VoxelCraftRoot » dans les fichiers.

  const ROSTER = [
    { id: "player",            name: "Bloc" },
    { id: "pirate_champi",     name: "Pirate Champi" },
    { id: "baron_cactus",      name: "Baron Cactus" },
    { id: "cyborg_frigo",      name: "Cyborg Frigo" },
    { id: "punk_nuage",        name: "Punk Nuage" },
    { id: "chevalier_poisson", name: "Chevalier Poisson" },
    { id: "docteur_telephone", name: "Docteur Téléphone" },
    { id: "heros_smiley",      name: "Héros Smiley" },
    { id: "nimja_cristal",     name: "Nimja Cristal" },
    { id: "robot_banane",      name: "Robot Banane" }
  ].map(e => Object.assign({ file: e.id + ".glb" }, e));

  let scene = null;
  let root = null, pivot = null, meshes = [];
  let anims = {}, current = null, loaded = false, currentId = null;
  let shadow = null;
  let thirdPerson = false;
  let swingUntil = 0;
  let loading = false;

  const ALIASES = {
    idle: ["idle", "repos", "stand", "immobile"],
    walk: ["walk", "marche", "walking"],
    run:  ["run", "course", "sprint", "running"],
    jump: ["jump", "saut", "jumping_up"],
    fall: ["fall", "chute", "falling", "jumping_down"],
    mine: ["mine", "attack", "punch", "swing", "dig", "frappe"],
    swim: ["swim", "nage", "swimming"]
  };

  function indexAnimations(groups) {
    anims = {}; current = null;
    for (const g of groups) {
      g.stop();
      const n = (g.name || "").toLowerCase();
      for (const [key, words] of Object.entries(ALIASES))
        if (!anims[key] && words.some(w => n.includes(w))) anims[key] = g;
    }
    if (!anims.idle && groups.length) anims.idle = groups[0];
  }

  // Les modèles Meshy arrivent en PBR, dont le rendu vire au noir sans carte
  // d'environnement : la scène n'a qu'une lumière plate. On repasse en
  // matériau standard, avec la même texture, pour un rendu lisible.
  function flattenMaterials() {
    for (const m of meshes) {
      const mat = m.material;
      if (!mat) continue;
      const isPBR = typeof mat.getClassName === "function" &&
                    mat.getClassName().indexOf("PBR") >= 0;
      if (!isPBR) continue;
      try {
        const std = new BABYLON.StandardMaterial((mat.name || "char") + "_std", scene);
        const tex = mat.albedoTexture || mat.emissiveTexture;
        if (tex) {
          std.diffuseTexture = tex;
        } else if (mat.albedoColor) {
          std.diffuseColor = mat.albedoColor.clone();
        }
        std.specularColor = new BABYLON.Color3(0, 0, 0);
        std.emissiveColor = new BABYLON.Color3(0.16, 0.16, 0.16);
        std.backFaceCulling = mat.backFaceCulling !== false;
        m.material = std;
      } catch (e) { /* on garde le matériau d'origine */ }
    }
  }

  function clear() {
    if (current) { current.stop(); current = null; }
    for (const g of Object.values(anims)) { try { g.dispose(); } catch (e) {} }
    anims = {};
    for (const m of meshes) { try { m.dispose(); } catch (e) {} }
    meshes = [];
    if (pivot) { pivot.dispose(); pivot = null; }
    if (root) { root.dispose(); root = null; }
    loaded = false;
  }

  async function pluginReady() {
    if (typeof BABYLON.SceneLoader === "undefined") return false;
    for (let i = 0; i < 40; i++) {
      if (BABYLON.SceneLoader.IsPluginForExtensionAvailable(".glb")) return true;
      await new Promise(r => setTimeout(r, 100));
    }
    return false;
  }

  // Charge un personnage du catalogue. Renvoie false sans rien casser si le
  // fichier est absent ou illisible.
  async function load(_scene, id) {
    scene = _scene || scene;
    if (loading) return false;
    const entry = ROSTER.find(e => e.id === id) || ROSTER[0];
    if (!await pluginReady()) {
      console.info("Chargeur glTF indisponible : vue première personne.");
      return false;
    }
    loading = true;
    try {
      const res = await BABYLON.SceneLoader.ImportMeshAsync("", DIR, entry.file, scene);
      clear();

      meshes = res.meshes.slice();
      root = new BABYLON.TransformNode("charRoot", scene);
      pivot = new BABYLON.TransformNode("charPivot", scene);
      pivot.parent = root;
      for (const m of meshes) {
        if (!m.parent) m.parent = pivot;
        m.isPickable = false;
      }
      flattenMaterials();

      // La taille est figée dans le fichier par tools/build_characters.py
      // (nœud « VoxelCraftRoot » : 1,80 m, pieds à l'origine). Mesurer ici
      // donnerait des résultats faux sur un modèle à squelette, dont la boîte
      // englobante ne reflète pas ce qui est réellement affiché.
      pivot.scaling.set(1, 1, 1);
      pivot.position.set(0, 0, 0);
      root.computeWorldMatrix(true);

      indexAnimations(res.animationGroups || []);
      if (typeof Shadows !== "undefined") Shadows.addEntity(meshes);
      ensureShadow();
      root.setEnabled(false);
      loaded = true;
      currentId = entry.id;
      Save.setCharacter(entry.id);
      console.log(`Personnage « ${entry.name} » : ` +
                  `animations ${Object.keys(anims).join(", ")}`);
      return true;
    } catch (e) {
      console.info("Personnage indisponible (" + entry.file + ") :", e.message || e);
      return false;
    } finally {
      loading = false;
    }
  }

  // Tache d'ombre sous les pieds : sans elle, le personnage semble flotter.
  function ensureShadow() {
    if (shadow) return;
    try {
      const tex = new BABYLON.DynamicTexture("blob", { width: 64, height: 64 }, scene, true);
      const g = tex.getContext();
      const grd = g.createRadialGradient(32, 32, 2, 32, 32, 30);
      grd.addColorStop(0, "rgba(0,0,0,0.55)");
      grd.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = grd;
      g.fillRect(0, 0, 64, 64);
      tex.update(true);
      tex.hasAlpha = true;

      const mat = new BABYLON.StandardMaterial("blobMat", scene);
      mat.diffuseTexture = tex;
      mat.opacityTexture = tex;
      mat.emissiveColor = new BABYLON.Color3(0, 0, 0);
      mat.diffuseColor = new BABYLON.Color3(0, 0, 0);
      mat.specularColor = new BABYLON.Color3(0, 0, 0);
      mat.disableLighting = true;
      mat.backFaceCulling = false;

      shadow = BABYLON.MeshBuilder.CreateGround("blob", { width: 1.1, height: 1.1 }, scene);
      shadow.material = mat;
      shadow.isPickable = false;
      shadow.setEnabled(false);
    } catch (e) { shadow = null; }
  }

  function play(key) {
    const g = anims[key] || anims.idle;
    if (!g || g === current) return;
    if (current) current.stop();
    g.start(true, 1, g.from, g.to, false);
    current = g;
  }

  function update(player, input, world) {
    if (!loaded) return;
    root.setEnabled(thirdPerson);
    if (shadow) shadow.setEnabled(thirdPerson);
    if (!thirdPerson) return;

    root.position.set(player.pos.x, player.pos.y, player.pos.z);
    // Le chargeur glTF de Babylon retourne déjà l'axe Z pour passer en repère
    // gaucher : ajouter un demi-tour de plus faisait marcher le personnage à
    // reculons, face à la caméra.
    root.rotation.y = player.yaw;

    if (shadow && world) {
      // Descend jusqu'au premier bloc solide sous les pieds
      let y = Math.floor(player.pos.y);
      const bx = Math.floor(player.pos.x), bz = Math.floor(player.pos.z);
      let found = -1;
      for (let k = 0; k < 6 && y - k >= 0; k++) {
        if (Blocks.isSolid(world.getBlock(bx, y - k, bz))) { found = y - k + 1; break; }
      }
      if (found >= 0) {
        shadow.setEnabled(true);
        shadow.position.set(player.pos.x, found + 0.02, player.pos.z);
        const drop = Math.max(0, player.pos.y - found);
        shadow.scaling.setAll(Math.max(0.45, 1 - drop * 0.12));
        shadow.visibility = Math.max(0.15, 1 - drop * 0.15);
      } else shadow.setEnabled(false);
    }

    if (performance.now() < swingUntil) return;   // le coup de pioche prime

    const speed = Math.hypot(input.moveX, input.moveY);
    if (player.inWater()) play("swim");
    else if (!player.onGround) play(player.vel.y > 0 ? "jump" : "fall");
    else if (speed > 0.75) play("run");
    else if (speed > 0.05) play("walk");
    else play("idle");
  }

  function swing() {
    if (!loaded || !anims.mine) return;
    if (current) current.stop();
    anims.mine.stop();
    anims.mine.start(false);
    current = anims.mine;
    swingUntil = performance.now() + 560;
  }

  function toggleView() { thirdPerson = !thirdPerson; return thirdPerson; }
  function setView(v) { thirdPerson = v; }

  return {
    load, update, swing, toggleView, setView, ROSTER,
    get isLoaded() { return loaded; },
    get isThirdPerson() { return thirdPerson; },
    get currentId() { return currentId; }
  };
})();
