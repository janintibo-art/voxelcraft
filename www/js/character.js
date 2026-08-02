// Personnage 3D optionnel (www/assets/models/player.glb).
// Si le fichier est absent, tout ici reste inactif et le jeu tourne
// exactement comme avant : la vue à la première personne est le défaut.
const Character = (() => {
  const FILE = "player.glb";
  const DIR = "assets/models/";
  const TARGET_HEIGHT = 1.8;   // hauteur du joueur en blocs

  let root = null, anims = {}, current = null, loaded = false;
  let thirdPerson = false;
  let swingUntil = 0;   // horodatage de fin du coup de pioche

  // Retrouve une animation quel que soit son nom exact dans le fichier
  const ALIASES = {
    idle:  ["idle", "repos", "stand", "tpose", "immobile"],
    walk:  ["walk", "marche", "walking", "move"],
    run:   ["run", "course", "sprint", "running"],
    jump:  ["jump", "saut", "jumping"],
    fall:  ["fall", "chute", "falling", "air"],
    mine:  ["mine", "attack", "punch", "swing", "dig", "frappe", "coup"],
    swim:  ["swim", "nage", "swimming"]
  };

  function indexAnimations(groups) {
    for (const g of groups) {
      g.stop();
      const n = g.name.toLowerCase();
      for (const [key, words] of Object.entries(ALIASES)) {
        if (!anims[key] && words.some(w => n.includes(w))) anims[key] = g;
      }
    }
    // Repli : la première animation sert d'idle si rien n'a été reconnu
    if (!anims.idle && groups.length) anims.idle = groups[0];
  }

  async function load(scene) {
    if (typeof BABYLON.SceneLoader === "undefined") return false;
    // Le plugin glTF peut arriver via le repli CDN : on lui laisse un délai
    for (let i = 0; i < 40 && !BABYLON.SceneLoader.IsPluginForExtensionAvailable(".glb"); i++)
      await new Promise(r => setTimeout(r, 100));
    if (!BABYLON.SceneLoader.IsPluginForExtensionAvailable(".glb")) {
      console.info("Chargeur glTF indisponible : vue première personne.");
      return false;
    }
    try {
      const res = await BABYLON.SceneLoader.ImportMeshAsync("", DIR, FILE, scene);

      // Emprise réelle du modèle, matrices monde forcées (sinon boîtes vides)
      let min = null, max = null;
      for (const m of res.meshes) {
        if (!m.getBoundingInfo || m.getTotalVertices() === 0) continue;
        m.computeWorldMatrix(true);
        m.refreshBoundingInfo();
        const bb = m.getBoundingInfo().boundingBox;
        min = min ? BABYLON.Vector3.Minimize(min, bb.minimumWorld) : bb.minimumWorld.clone();
        max = max ? BABYLON.Vector3.Maximize(max, bb.maximumWorld) : bb.maximumWorld.clone();
      }

      root = new BABYLON.TransformNode("playerRoot", scene);
      const pivot = new BABYLON.TransformNode("playerPivot", scene);
      pivot.parent = root;
      for (const m of res.meshes) {
        if (!m.parent) m.parent = pivot;
        m.isPickable = false;
        m.applyFog = true;
      }

      // Échelle sur la hauteur cible, puis translation pour poser les pieds
      // exactement sur le sol (le modèle peut avoir son origine sous les pieds).
      const h = (min && max) ? (max.y - min.y) : TARGET_HEIGHT;
      const s = h > 0.01 ? TARGET_HEIGHT / h : 1;
      pivot.scaling.set(s, s, s);
      pivot.position.y = -(min ? min.y : 0) * s;

      indexAnimations(res.animationGroups || []);
      root.setEnabled(false);
      loaded = true;
      console.log(`Personnage chargé : hauteur ${h.toFixed(2)} -> ${TARGET_HEIGHT}, ` +
                  `animations ${Object.keys(anims).join(", ") || "aucune"}`);
      return true;
    } catch (e) {
      console.info("Pas de personnage 3D (" + DIR + FILE + ") : vue première personne.");
      return false;
    }
  }

  function play(key) {
    const g = anims[key] || anims.idle;
    if (!g || g === current) return;
    if (current) current.stop();
    g.start(true, 1, g.from, g.to, false);
    current = g;
  }

  // Choix de l'animation d'après l'état du joueur
  function update(player, input) {
    if (!loaded) return;
    root.setEnabled(thirdPerson);
    if (!thirdPerson) return;

    root.position.set(player.pos.x, player.pos.y, player.pos.z);
    root.rotation.y = player.yaw + Math.PI;   // glTF : le modèle regarde +Z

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
    swingUntil = performance.now() + 600;
  }

  function toggleView() { thirdPerson = !thirdPerson; return thirdPerson; }

  return {
    load, update, swing, toggleView,
    get isLoaded() { return loaded; },
    get isThirdPerson() { return thirdPerson; }
  };
})();
