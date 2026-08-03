// Point d'entrée : assemble génération, monde, joueur, contrôles, inventaire.
window.__start = function () {
  if (window.__started || typeof BABYLON === "undefined") return;
  window.__started = true;

  const canvas = document.getElementById("game");
  const engine = new BABYLON.Engine(canvas, true, {
    antialias: false,
    stencil: false,
    powerPreference: "high-performance"
  });
  engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, 2));

  const scene = new BABYLON.Scene(engine);
  const SKY = new BABYLON.Color3(0.53, 0.74, 0.95);
  scene.clearColor = new BABYLON.Color4(SKY.r, SKY.g, SKY.b, 1);
  scene.ambientColor = new BABYLON.Color3(0, 0, 0);
  scene.fogMode = BABYLON.Scene.FOGMODE_LINEAR;
  scene.fogColor = SKY;
  scene.fogStart = 30;
  scene.fogEnd = 52;

  // Voûte céleste et nuages, si les images sont fournies.
  // Le brouillard prend la couleur de l'horizon pour que la limite de vue
  // se fonde dans le ciel au lieu de former un anneau visible.
  let clouds = null, skyMaterial = null, cloudMaterial = null;
  if (window.__hasSky) {
    const skyTex = new BABYLON.Texture("assets/ui/sky.png", scene);
    skyTex.wrapU = BABYLON.Texture.CLAMP_ADDRESSMODE;
    const skyMat = new BABYLON.StandardMaterial("skyMat", scene);
    skyMat.emissiveTexture = skyTex;
    skyMat.diffuseColor = new BABYLON.Color3(0, 0, 0);
    skyMat.specularColor = new BABYLON.Color3(0, 0, 0);
    skyMat.backFaceCulling = false;
    skyMat.disableLighting = true;
    const dome = BABYLON.MeshBuilder.CreateSphere("sky",
      { diameter: 300, segments: 32, sideOrientation: BABYLON.Mesh.BACKSIDE }, scene);
    dome.material = skyMat;
    skyMaterial = skyMat;
    dome.infiniteDistance = true;
    dome.applyFog = false;
    dome.isPickable = false;
    dome.renderingGroupId = 0;

    // Couleur de l'horizon prélevée dans l'image préchargée
    try {
      const img = window.__skyImage;
      const c = document.createElement("canvas");
      c.width = 1; c.height = 1;
      const g = c.getContext("2d");
      // bande située aux trois quarts de la hauteur : la zone d'horizon
      g.drawImage(img, 0, Math.floor(img.height * 0.74), img.width, 4, 0, 0, 1, 1);
      const p = g.getImageData(0, 0, 1, 1).data;
      const col = new BABYLON.Color3(p[0] / 255, p[1] / 255, p[2] / 255);
      scene.fogColor = col;
      scene.clearColor = new BABYLON.Color4(col.r, col.g, col.b, 1);
    } catch (e) { /* couleur par défaut conservée */ }

    const cloudMat = new BABYLON.StandardMaterial("cloudMat", scene);
    const cloudTex = new BABYLON.Texture("assets/ui/clouds.png", scene);
    cloudTex.uScale = cloudTex.vScale = 12;
    cloudTex.hasAlpha = true;
    cloudMat.emissiveTexture = cloudTex;
    cloudMat.opacityTexture = cloudTex;
    cloudMat.diffuseColor = new BABYLON.Color3(0, 0, 0);
    cloudMat.specularColor = new BABYLON.Color3(0, 0, 0);
    cloudMat.disableLighting = true;
    cloudMat.backFaceCulling = false;
    clouds = BABYLON.MeshBuilder.CreateGround("clouds",
      { width: 600, height: 600 }, scene);
    clouds.material = cloudMat;
    clouds.applyFog = false;
    clouds.isPickable = false;
    clouds.position.y = 96;
    clouds._tex = cloudTex;
    cloudMaterial = cloudMat;
  }

  // Lumière volontairement PLATE : tout l'ombrage vient des couleurs de sommets
  // (occlusion ambiante + orientation de face) calculées au maillage.
  const light = new BABYLON.HemisphericLight("l", new BABYLON.Vector3(0, 1, 0), scene);
  light.diffuse = new BABYLON.Color3(1, 1, 1);
  light.groundColor = new BABYLON.Color3(1, 1, 1);
  light.specular = new BABYLON.Color3(0, 0, 0);
  light.intensity = 1;

  const camera = new BABYLON.UniversalCamera("cam", new BABYLON.Vector3(0, 40, 0), scene);
  camera.minZ = 0.08;
  camera.maxZ = 140;
  camera.fov = 1.25;
  camera.inputs.clear();

  // --- Monde ---
  const saved = Save.load();
  // Le cycle a besoin de la couleur d'horizon déjà prélevée et de l'heure
  // sauvegardée : on l'initialise donc après la lecture de la sauvegarde.
  DayNight.init(scene, light, skyMaterial, cloudMaterial, scene.fogColor);
  if (typeof saved.time === "number") DayNight.setTime(saved.time);

  const seed = saved.seed ?? (Math.random() * 2 ** 31) | 0;
  Save.setSeed(seed);
  WorldGen.init(seed);

  const world = new World(scene);
  const player = new Player(world);

  if (saved.player) {
    player.pos.set(saved.player.x, saved.player.y, saved.player.z);
    player.yaw = saved.player.yaw; player.pitch = saved.player.pitch;
  }

  // Inventaire : petit stock de départ pour pouvoir construire tout de suite
  Inventory.load(saved.slots || saved.inv || [
    [Blocks.B.PLANK, 32], [Blocks.B.COBBLE, 16], [Blocks.B.SAND, 8]
  ]);
  Panels.build();

  const controls = new Controls(canvas, player);
  canvas.addEventListener("pointerdown", () => Sound.resume(), { once: true });
  Effects.init(scene, camera, world);
  Build.init(world);
  Save.onError(msg => {
    const box = document.getElementById("savewarn");
    if (!box) return;
    box.hidden = !msg;
    if (msg) box.textContent = msg;
  });
  Falling.init(world);
  Shadows.init(scene, light, world);
  Homes.init(world);
  Homes.attachScene(scene);
  Homes.load(saved.homes);
  Panels.buildForms(controls);

  // --- Outils de construction ---
  let creative = false;

  // Boîte matérialisant la zone sélectionnée
  const zoneBox = BABYLON.MeshBuilder.CreateBox("zone", { size: 1 }, scene);
  const zoneMat = new BABYLON.StandardMaterial("zoneMat", scene);
  zoneMat.emissiveColor = new BABYLON.Color3(1, 0.86, 0.3);
  zoneMat.diffuseColor = new BABYLON.Color3(0, 0, 0);
  zoneMat.specularColor = new BABYLON.Color3(0, 0, 0);
  zoneMat.alpha = 0.18;
  zoneMat.backFaceCulling = false;
  zoneBox.material = zoneMat;
  zoneBox.isPickable = false;
  zoneBox.applyFog = false;
  zoneBox.setEnabled(false);

  function refreshZone() {
    const b = Build.bounds();
    Panels.Zone.refresh();
    if (!b) { zoneBox.setEnabled(false); return; }
    zoneBox.setEnabled(true);
    zoneBox.scaling.set(b.x1 - b.x0 + 1, b.y1 - b.y0 + 1, b.z1 - b.z0 + 1);
    zoneBox.position.set((b.x0 + b.x1) / 2 + 0.5, (b.y0 + b.y1) / 2 + 0.5,
                         (b.z0 + b.z1) / 2 + 0.5);
  }

  const buildCtx = {
    pickCorner(which) {
      const r = player.raycast(creative ? 12 : 6);
      if (!r) { flash("Vise un bloc"); return; }
      Build.setCorner(which, r.hit);
      refreshZone();
      buzz(12);
    },
    applyZone(mode, empty) {
      const id = empty ? Blocks.B.AIR : shapedBlock();
      if (!empty && !id) { flash("Emplacement vide"); return; }
      const res = Build.apply(mode, id);
      if (!res.ok) { flash(res.reason); return; }
      flash(res.count + " blocs");
      buzz(20);
    },
    undo() {
      const res = Build.undo();
      flash(res.ok ? "Annulé (" + res.count + " blocs)" : res.reason);
      refreshZone();
    },
    pickBlock(id) {
      Inventory.setSlot(controls.selectedSlot, id, creative ? 64 : 1);
    },
    copy() {
      const res = Build.copy();
      flash(res.ok ? res.count + " cases copiées" : res.reason);
      Panels.Zone.refreshClip();
    },
    paste() {
      const r = player.raycast(creative ? 12 : 6);
      if (!r) { flash("Vise l'endroit où coller"); return; }
      const res = Build.paste(r.prev);
      flash(res.ok ? res.count + " blocs collés" : res.reason);
    },
    rotateClip() {
      const res = Build.rotateClip();
      flash(res.ok ? "Structure tournée" : res.reason);
      Panels.Zone.refreshClip();
    },
    mirrorClip() {
      const res = Build.mirrorClip("x");
      flash(res.ok ? "Structure retournée" : res.reason);
      Panels.Zone.refreshClip();
    },
    replaceIn() {
      // Remplace le matériau visé par celui tenu en main
      const r = player.raycast(creative ? 12 : 6);
      if (!r) { flash("Vise le matériau à remplacer"); return; }
      const from = world.getBlock(r.hit.x, r.hit.y, r.hit.z);
      const stack = controls.selectedStack;
      if (!stack) { flash("Emplacement vide"); return; }
      const v = Blocks.VARIANT_OF[from];
      const res = Build.replace(v ? v.base : from, stack.id);
      flash(res.ok ? res.count + " blocs remplacés" : res.reason);
    },
    applyTint(i) {
      const slot = controls.selectedSlot;
      const stack = Inventory.get(slot);
      if (!stack) { flash("Emplacement vide"); return; }
      const nid = Blocks.recolor(stack.id, i);
      if (nid === stack.id) { flash("Seul le béton se teinte"); return; }
      Inventory.setSlot(slot, nid, stack.n);
      controls.select(slot);
      flash("Béton " + Blocks.TINTS[i][0]);
    },
    refreshZone
  };
  Panels.Zone.build(buildCtx);
  Panels.Palette.build(buildCtx);
  Panels.Tints.build(buildCtx);

  // Modèles tout faits : bâtis dans le matériau tenu, chargés en mémoire
  const modelsPanel = document.getElementById("models");
  const modelsList = document.getElementById("models-list");
  for (const m of Structures.MODELS) {
    const row = document.createElement("button");
    row.className = "model-row";
    row.innerHTML = `${m.name}<span>${m.size}</span>`;
    UI.tap(row, () => {
      const stack = controls.selectedStack;
      const mat = stack ? stack.id : Blocks.B.COBBLE;
      const base = Blocks.VARIANT_OF[mat] ? Blocks.VARIANT_OF[mat].base : mat;
      Build.setClip(Structures.toClip(m, base));
      Panels.Zone.refreshClip();
      modelsPanel.classList.add("hidden");
      flash(m.name + " en mémoire — vise et colle");
      Sound.pick();
    });
    modelsList.appendChild(row);
  }
  UI.tap(document.getElementById("zone-models"), () => {
    modelsPanel.classList.remove("hidden");
  });
  UI.tap(document.getElementById("models-close"),
         () => modelsPanel.classList.add("hidden"));

  // Bloc effectivement posé : matériau tenu, mis à la forme choisie
  function shapedBlock() {
    const stack = controls.selectedStack;
    if (!stack) return 0;
    const form = controls.form;
    if (form !== "full" && Blocks.canShape(stack.id))
      return Blocks.variant(stack.id, form, 0);
    return stack.id;
  }

  function setCreative(on) {
    creative = on;
    Inventory.setCreative(on);
    player.setFlying(on && flyWanted);
    document.getElementById("mode-creative").classList.toggle("active", on);
    document.getElementById("btn-fly").classList.toggle("hidden", !on);
    flash(on ? "Mode construction" : "Mode survie");
  }
  let flyWanted = false;
  function setFly(on) {
    flyWanted = on;
    player.setFlying(creative && on);
    document.getElementById("mode-fly").classList.toggle("active", player.flying);
  }

  const modePanel = document.getElementById("mode");
  UI.tap(document.getElementById("btn-zone"), () => Panels.Zone.toggle());
  UI.tap(document.getElementById("btn-mode"), () => modePanel.classList.toggle("hidden"));
  UI.tap(document.getElementById("mode-close"), () => modePanel.classList.add("hidden"));
  UI.tap(document.getElementById("mode-creative"), () => setCreative(!creative));
  UI.tap(document.getElementById("mode-fly"), () => setFly(!flyWanted));
  UI.tap(document.getElementById("mode-palette"), () => {
    modePanel.classList.add("hidden");
    Panels.Palette.toggle(true);
  });
  // Ombres portées : coûteuses, donc laissées au choix du joueur
  UI.tap(document.getElementById("mode-shadows"), () => {
    const on = !Shadows.isEnabled();
    const ok = Shadows.setEnabled(on, { x: Math.floor(player.pos.x / CHUNK.SIZE),
                                        z: Math.floor(player.pos.z / CHUNK.SIZE) });
    document.getElementById("mode-shadows").classList.toggle("active", ok && on);
    if (!ok) { flash("Ombres indisponibles sur cet appareil"); return; }
    flash(on ? "Ombres activées — surveille les FPS" : "Ombres désactivées");
  });

  // Son
  UI.tap(document.getElementById("mode-sound"), () => {
    const on = !Sound.isEnabled();
    Sound.setEnabled(on);
    document.getElementById("mode-sound").classList.toggle("active", on);
    flash(on ? "Sons activés" : "Sons coupés");
  });

  // Distance de vue : le brouillard suit, sinon on verrait le vide au-delà
  function setViewDistance(r) {
    world.RADIUS = r;
    scene.fogEnd = r * 16 - 4;
    scene.fogStart = scene.fogEnd * 0.55;
    camera.maxZ = r * 16 * 2.6;
    for (const id of [2, 3, 4, 5])
      document.getElementById("view-" + id).classList.toggle("active", id === r);
    flash("Vue : " + r + " chunks");
  }
  for (const r of [2, 3, 4, 5])
    UI.tap(document.getElementById("view-" + r), () => setViewDistance(r));
  setViewDistance(world.RADIUS);

  // Mondes et sauvegarde de secours
  const worldsPanel = document.getElementById("worlds");
  const worldsList = document.getElementById("worlds-list");
  const worldsText = document.getElementById("worlds-text");

  function refreshWorlds() {
    worldsList.innerHTML = "";
    const all = Save.worlds();
    for (const [id, info] of Object.entries(all)) {
      const row = document.createElement("div");
      row.className = "world-row" + (id === Save.worldId ? " active" : "");
      const name = document.createElement("div");
      name.className = "world-name";
      name.textContent = info.name + (id === Save.worldId ? " (en cours)" : "");
      row.appendChild(name);
      if (id !== Save.worldId) {
        const go = document.createElement("button");
        go.textContent = "Ouvrir";
        UI.tap(go, () => {
          // Recharger la page est le moyen le plus sûr de repartir d'un monde
          // propre : chunks, habitants et inventaire sont réinitialisés.
          Save.switchTo(id);
          location.reload();
        });
        row.appendChild(go);
        const del = document.createElement("button");
        del.className = "danger";
        del.textContent = "Supprimer";
        UI.tap(del, () => { Save.deleteWorld(id); refreshWorlds(); });
        row.appendChild(del);
      }
      worldsList.appendChild(row);
    }
    const o = Save.measure();
    document.getElementById("worlds-size").textContent =
      "Monde en cours : " + (o / 1024).toFixed(1) + " Ko enregistrés.";
  }

  UI.tap(document.getElementById("mode-worlds"), () => {
    modePanel.classList.add("hidden");
    refreshWorlds();
    worldsPanel.classList.remove("hidden");
  });
  UI.tap(document.getElementById("worlds-close"),
         () => worldsPanel.classList.add("hidden"));
  UI.tap(document.getElementById("worlds-new"), () => {
    const id = Save.createWorld("Monde " + (Object.keys(Save.worlds()).length + 1));
    Save.switchTo(id);
    location.reload();
  });
  UI.tap(document.getElementById("worlds-export"), () => {
    Save.flush();
    worldsText.value = Save.exportText();
    flash((worldsText.value.length / 1024).toFixed(1) + " Ko exportés");
  });
  UI.tap(document.getElementById("worlds-copy"), () => {
    worldsText.select();
    try {
      navigator.clipboard ? navigator.clipboard.writeText(worldsText.value)
                          : document.execCommand("copy");
      flash("Copié");
    } catch (e) { flash("Copie impossible, sélectionne le texte à la main"); }
  });
  UI.tap(document.getElementById("worlds-import"), () => {
    const res = Save.importText(worldsText.value.trim());
    if (!res.ok) { flash(res.reason); Sound.fail(); return; }
    flash("Monde importé, rechargement…");
    setTimeout(() => location.reload(), 600);
  });

  UI.tap(document.getElementById("mode-tints"), () => {
    modePanel.classList.add("hidden");
    Panels.Tints.toggle(true);
  });
  UI.tap(document.getElementById("mode-invite"), () => {
    modePanel.classList.add("hidden");
    const room = Homes.findRoom(Math.floor(player.pos.x),
                                Math.floor(player.pos.y),
                                Math.floor(player.pos.z));
    if (!room) {
      flash("Place-toi dans une pièce fermée et couverte");
      return;
    }
    if (!Homes.standable(room).length) { flash("Pas de sol où se tenir"); return; }
    invitePending = room;
    document.getElementById("chars-hint").textContent =
      "Choisis qui emménage dans cette pièce de " + room.length + " cases.";
    charsPanel.classList.remove("hidden");
  });
  UI.tap(document.getElementById("mode-cycle"), () => {
    const on = !DayNight.running;
    DayNight.setRunning(on);
    document.getElementById("mode-cycle").classList.toggle("active", on);
    flash(on ? "Le temps s'écoule" : "Heure figée");
  });
  for (const [id, h] of [["mode-morning", 0.27], ["mode-noon", 0.5], ["mode-night", 0.9]])
    UI.tap(document.getElementById(id), () => { DayNight.setTime(h); flash(DayNight.clock()); });
  UI.tap(document.getElementById("mode-evict"), () => {
    Homes.removeAll();
    flash("Maisons vidées");
  });
  UI.hold(document.getElementById("btn-fly"),
          () => player.sinking = true, () => player.sinking = false);
  controls.onSelect = id => Effects.setHandBlock(id, world.mats.solid);
  controls.select(6); // planches

  // Personnage 3D : chargé s'il est fourni, sinon la vue reste subjective
  const viewBtn = document.getElementById("btn-view");
  const charsPanel = document.getElementById("chars");
  const charsList = document.getElementById("chars-list");

  let invitePending = null;    // liste des cases du logis en attente d'habitant

  function buildCharacterMenu() {
    for (const entry of Character.ROSTER) {
      const row = document.createElement("button");
      row.className = "char-row";
      row.textContent = entry.name;
      row.dataset.id = entry.id;
      const choose = async e => {
        e.preventDefault();
        // Menu ouvert pour loger quelqu'un : on installe au lieu de changer d'avatar
        if (invitePending) {
          if (entry.id === "player") { flash("Choisis un vrai personnage"); return; }
          const res = Homes.add(entry.id, invitePending);
          invitePending = null;
          charsPanel.classList.add("hidden");
          document.getElementById("chars-hint").textContent =
            "Le personnage n'apparaît qu'en vue extérieure (bouton œil).";
          flash(res.ok ? entry.name + " emménage" : res.reason);
          return;
        }
        return choosePlayer(e);
      };
      const choosePlayer = async e => {
        e.preventDefault();
        row.classList.add("busy");
        row.textContent = entry.name + " …";
        const ok = await Character.load(scene, entry.id);
        row.textContent = entry.name;
        row.classList.remove("busy");
        if (!ok) { flash("Chargement impossible : " + entry.name); return; }
        [...charsList.children].forEach(c =>
          c.classList.toggle("active", c.dataset.id === entry.id));
        viewBtn.classList.remove("hidden");
        Character.setView(true);
        viewBtn.classList.add("active");
        charsPanel.classList.add("hidden");
      };
      UI.tap(row, choose);
      charsList.appendChild(row);
    }
  }
  buildCharacterMenu();

  UI.tap(document.getElementById("btn-char"),
         () => charsPanel.classList.toggle("hidden"));
  UI.tap(document.getElementById("chars-close"),
         () => charsPanel.classList.add("hidden"));
  UI.tap(viewBtn, () => viewBtn.classList.toggle("active", Character.toggleView()));

  Character.load(scene, saved.character || "player").then(ok => {
    if (!ok) {
      const hint = document.querySelector(".chars-hint");
      if (hint) hint.textContent =
        "Le chargeur 3D n'a pas pu démarrer : les personnages sont indisponibles.";
      return;
    }
    viewBtn.classList.remove("hidden");
    [...charsList.children].forEach(c =>
      c.classList.toggle("active", c.dataset.id === Character.currentId));
  });

  // --- Surbrillance du bloc visé (12 arêtes) ---
  const E = [[0,0,0],[1,0,0],[1,0,1],[0,0,1],[0,1,0],[1,1,0],[1,1,1],[0,1,1]];
  const edges = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]]
    .map(([a, b]) => [
      new BABYLON.Vector3(E[a][0], E[a][1], E[a][2]),
      new BABYLON.Vector3(E[b][0], E[b][1], E[b][2])
    ]);
  const highlight = BABYLON.MeshBuilder.CreateLineSystem("hl", { lines: edges }, scene);
  highlight.color = new BABYLON.Color3(0.05, 0.05, 0.05);
  highlight.isPickable = false;
  highlight.scaling = new BABYLON.Vector3(1.004, 1.004, 1.004);
  highlight.setEnabled(false);

  // --- Casser / poser ---
  const buzz = ms => navigator.vibrate && navigator.vibrate(ms);

  function doBreak() {
    if (Panels.Zone.isOpen) { buildCtx.pickCorner("a"); return; }
    const r = player.raycast(creative ? 12 : 6);
    if (!r) return;
    const id = world.getBlock(r.hit.x, r.hit.y, r.hit.z);
    if (id === Blocks.B.AIR) return;
    if (!Blocks.canBreak(id)) { flash("Indestructible"); return; }
    if (id === Blocks.B.CHEST) {
      const lost = Chests.spill(r.hit.x, r.hit.y, r.hit.z);
      if (lost) flash("Une partie du contenu est perdue");
    }
    const drop = Blocks.dropOf(id);
    if (Inventory.freeSpace(drop) < 1) { flash("Inventaire plein"); return; }
    if (world.setBlock(r.hit.x, r.hit.y, r.hit.z, Blocks.B.AIR)) {
      Build.record(r.hit.x, r.hit.y, r.hit.z, id);
      Inventory.add(drop, 1);
      Sound.breakBlock(id);
      Effects.blockBurst(r.hit.x, r.hit.y, r.hit.z, id);
      Effects.swing();
      Character.swing();
      buzz(15);
    }
  }

  // Orientation d'une forme d'après la normale de la face visée (nx, ny, nz)
  // et, à défaut, d'après le regard du joueur.
  function orientFor(form, nx, ny, nz, yaw) {
    // Quadrant du regard : 0 nord (-Z), 1 est (+X), 2 sud (+Z), 3 ouest (-X)
    const q = ((Math.round(yaw / (Math.PI / 2)) % 4) + 4) % 4;
    const look = [2, 1, 0, 3][q];
    switch (form) {
      case "panel":
        // La normale va du bloc touché vers la case libre : le mur est donc
        // du côté opposé, et c'est là que le panneau doit s'appliquer.
        if (nz < 0) return 2;          // mur au sud de la case
        if (nx > 0) return 3;          // mur à l'ouest
        if (nz > 0) return 0;          // mur au nord
        if (nx < 0) return 1;          // mur à l'est
        return look;                   // sol ou plafond : selon le regard
      case "beam":
        if (ny !== 0) return 0;        // debout sur un sol ou sous un plafond
        return nx !== 0 ? 1 : 2;       // couchée dans l'axe du mur
      case "step":
        return look;
      default:
        return 0;
    }
  }

  function doPlace() {
    if (Panels.Zone.isOpen) { buildCtx.pickCorner("b"); return; }
    // Viser un coffre l'ouvre au lieu de poser
    const aimAt = player.raycast(creative ? 12 : 6);
    if (aimAt) {
      const t = world.getBlock(aimAt.hit.x, aimAt.hit.y, aimAt.hit.z);
      if (t === Blocks.B.CHEST) {
        Panels.Chest.show(aimAt.hit.x, aimAt.hit.y, aimAt.hit.z);
        Sound.open(); buzz(12);
        return;
      }
    }
    const stack = controls.selectedStack;
    if (!stack) { flash("Emplacement vide"); return; }
    const r = player.raycast(creative ? 12 : 6);
    if (!r) { flash("Vise un bloc"); return; }
    const p = r.prev;
    // La forme choisie s'oriente d'après la face touchée : un panneau se colle
    // au mur visé, une poutre suit l'axe de la face, une dalle se pose en haut
    // si l'on vise un plafond. C'est ce qui permet de bâtir sans réfléchir à
    // une orientation abstraite.
    let id = stack.id;
    const form = controls.form;
    if (form !== "full" && Blocks.canShape(id)) {
      const nx = p.x - r.hit.x, ny = p.y - r.hit.y, nz = p.z - r.hit.z;
      id = Blocks.variant(id, form, orientFor(form, nx, ny, nz, player.yaw));
    } else {
      const fam = Blocks.stairFamily(id);
      if (fam) id = Blocks.stairsFor(fam, player.yaw);
    }
    const at = world.getBlock(p.x, p.y, p.z);
    if (at !== Blocks.B.AIR && at !== Blocks.B.WATER) { flash("Emplacement occupé"); return; }
    if (Blocks.isSolid(id) && player.overlapsPlayer(p.x, p.y, p.z)) {
      flash("Tu es sur cet emplacement"); return;
    }
    if (world.setBlock(p.x, p.y, p.z, id)) {
      Build.record(p.x, p.y, p.z, at);
      Sound.placeBlock(id);
      Inventory.takeFrom(controls.selectedSlot, 1); Effects.swing(); buzz(10);
    } else {
      flash("Hors de la zone chargée");
    }
  }

  const toast = document.getElementById("toast");
  let toastT = 0;
  function flash(msg) { toast.textContent = msg; toast.style.opacity = 1; toastT = 1.4; }

  // --- Démarrage : pré-chargement puis placement du joueur en surface ---
  world.update(player.pos, 4);
  const loading = document.getElementById("loading");
  const bar = document.getElementById("loading-bar");
  const total = world.pendingBuilds || 1;

  (function warmup() {
    world.update(player.pos, 4);
    const done = 1 - world.pendingBuilds / total;
    bar.style.width = Math.max(4, done * 100) + "%";
    if (world.pendingBuilds > 0) return requestAnimationFrame(warmup);
    if (!saved.player) player.spawn();
    loading.style.display = "none";
  })();

  // --- Boucle ---
  const info = document.getElementById("info");
  let saveT = 0, infoT = 0, breakT = 0, placeT = 0, stepT = 0, shadowT = 0, wasOnGround = true;

  engine.runRenderLoop(() => {
    const dt = engine.getDeltaTime() / 1000;

    player.update(dt, Panels.anyOpen() ? { moveX: 0, moveY: 0, jump: false } : controls.input);
    world.update(player.pos);

    DayNight.update(dt);
    if (Shadows.isEnabled()) {
      Shadows.update(player.pos, DayNight.sample(DayNight.time).level * 0.32);
      shadowT -= dt;
      if (shadowT <= 0) {
        shadowT = 0.5;      // la liste des projeteurs ne change pas si vite
        Shadows.refreshCasters({ x: Math.floor(player.pos.x / CHUNK.SIZE),
                                 z: Math.floor(player.pos.z / CHUNK.SIZE) });
      }
    }
    Falling.update();
    Homes.update(dt);
    Homes.render(player.pos);
    Character.update(player, controls.input, world);
    camera.rotation.y = player.yaw;
    camera.rotation.x = -player.pitch;
    if (Character.isThirdPerson) {
      // Recule la caméra derrière le joueur, en s'arrêtant au premier mur
      const eye = player.eyePos(), f = player.forward();
      let d = 4.6;
      for (let s = 0.4; s <= 4.6; s += 0.4) {
        const bx = Math.floor(eye.x - f.x * s), by = Math.floor(eye.y - f.y * s),
              bz = Math.floor(eye.z - f.z * s);
        if (Blocks.isOpaque(world.getBlock(bx, by, bz))) { d = Math.max(0.6, s - 0.4); break; }
      }
      camera.position.set(eye.x - f.x * d, eye.y - f.y * d + 0.55, eye.z - f.z * d);
    } else {
      camera.position.copyFrom(player.eyePos());
    }
    Effects.update(dt, player, controls.input);

    // Bruits de pas : rythmés par la marche, timbrés selon le sol foulé
    const marche = Math.hypot(controls.input.moveX, controls.input.moveY);
    if (player.onGround && marche > 0.1 && !player.flying) {
      stepT -= dt * marche;
      if (stepT <= 0) {
        stepT = 0.42;
        const sous = world.getBlock(Math.floor(player.pos.x),
                                    Math.floor(player.pos.y - 0.2),
                                    Math.floor(player.pos.z));
        if (sous) Sound.step(sous);
      }
    }
    if (player.onGround && !wasOnGround) Sound.land();
    if (!player.onGround && wasOnGround && player.vel.y > 0) Sound.jump();
    wasOnGround = player.onGround;

    // Bloc visé
    const aim = player.raycast(creative ? 12 : 6);
    if (aim) {
      highlight.setEnabled(true);
      highlight.position.set(aim.hit.x - 0.002, aim.hit.y - 0.002, aim.hit.z - 0.002);
    } else highlight.setEnabled(false);

    // Surface de l'eau : respiration lente de la transparence
    const t = performance.now() / 1000;
    world.mats.water.alpha = 0.70 + Math.sin(t * 1.1) * 0.05;

    // Nuages : suivent le joueur et dérivent lentement
    if (clouds) {
      clouds.position.x = player.pos.x;
      clouds.position.z = player.pos.z;
      clouds._tex.uOffset += dt * 0.004;
      clouds._tex.vOffset += dt * 0.0015;
    }

    // Répétition casser / poser
    breakT -= dt; placeT -= dt;
    if (controls.breaking && breakT <= 0) { doBreak(); breakT = 0.25; }
    if (controls.placing && placeT <= 0) { doPlace(); placeT = 0.22; }

    if (toastT > 0) { toastT -= dt; if (toastT <= 0) toast.style.opacity = 0; }

    saveT += dt;
    if (saveT > 2) {
      saveT = 0;
      Save.setPlayer(player.pos, player.yaw, player.pitch);
      Save.setTime(DayNight.time);
    }

    infoT += dt;
    if (infoT > 0.5) {
      infoT = 0;
      info.textContent =
        `FPS ${engine.getFps().toFixed(0)}   XYZ ${player.pos.x.toFixed(0)} ` +
        `${player.pos.y.toFixed(0)} ${player.pos.z.toFixed(0)}` +
        (controls.breaking ? "   ⛏" : "") + (controls.placing ? "   ▣" : "") +
        "   " + DayNight.clock() +
        (Character.isThirdPerson ? "   [vue ext.]" : "");
    }

    scene.render();
  });

  window.addEventListener("resize", () => engine.resize());
};

