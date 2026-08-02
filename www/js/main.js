// Point d'entrée : assemble les sous-systèmes (génération, monde, joueur,
// contrôles, sauvegarde) dans la boucle de rendu Babylon.
window.__start = function () {
  if (window.__started || typeof BABYLON === "undefined") return;
  window.__started = true;

  const canvas = document.getElementById("game");
  const engine = new BABYLON.Engine(canvas, true, {
    antialias: false,                        // pixels nets + perf mobile
    powerPreference: "high-performance"
  });
  engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio, 2));

  const scene = new BABYLON.Scene(engine);
  scene.clearColor = new BABYLON.Color4(0.55, 0.75, 0.95, 1);
  scene.fogMode = BABYLON.Scene.FOGMODE_LINEAR;
  scene.fogColor = new BABYLON.Color3(0.55, 0.75, 0.95);
  scene.fogStart = 40;
  scene.fogEnd = 60;
  scene.autoClear = true;

  // Lumières : ambiance + soleil directionnel
  const hemi = new BABYLON.HemisphericLight("hemi", new BABYLON.Vector3(0.3, 1, 0.2), scene);
  hemi.intensity = 0.85;
  hemi.groundColor = new BABYLON.Color3(0.4, 0.4, 0.45);
  const sun = new BABYLON.DirectionalLight("sun", new BABYLON.Vector3(-0.5, -1, -0.3), scene);
  sun.intensity = 0.5;

  // Caméra pilotée manuellement (position/rotation = celles du joueur)
  const camera = new BABYLON.UniversalCamera("cam", new BABYLON.Vector3(0, 40, 0), scene);
  camera.minZ = 0.1;
  camera.maxZ = 120;
  camera.inputs.clear();                     // on gère nous-mêmes les entrées

  // --- Initialisation du monde ---
  const saved = Save.load();
  const seed = saved.seed ?? (Math.random() * 2 ** 31) | 0;
  Save.setSeed(seed);
  WorldGen.init(seed);

  const world = new World(scene);
  const player = new Player(world);

  if (saved.player) {
    player.pos.set(saved.player.x, saved.player.y, saved.player.z);
    player.yaw = saved.player.yaw; player.pitch = saved.player.pitch;
  } else {
    player.spawn();
  }

  const controls = new Controls(canvas, player);

  controls.onBreak = () => {
    const r = player.raycast();
    if (r) world.setBlock(r.hit.x, r.hit.y, r.hit.z, Blocks.B.AIR);
  };
  controls.onPlace = () => {
    const r = player.raycast();
    if (!r) return;
    const p = r.prev;
    if (player.overlapsPlayer(p.x, p.y, p.z)) return;
    if (world.getBlock(p.x, p.y, p.z) !== Blocks.B.AIR &&
        world.getBlock(p.x, p.y, p.z) !== Blocks.B.WATER) return;
    world.setBlock(p.x, p.y, p.z, controls.selectedBlock);
  };

  // Pré-chargement autour du spawn avant de masquer l'écran de chargement
  world.update(player.pos);
  const loading = document.getElementById("loading");
  const warmup = () => {
    world.update(player.pos);
    if (world.pendingBuilds > 0) { requestAnimationFrame(warmup); }
    else { loading.style.display = "none"; }
  };
  warmup();

  // --- Boucle de jeu ---
  const info = document.getElementById("info");
  let saveTimer = 0, infoTimer = 0;

  engine.runRenderLoop(() => {
    const dt = engine.getDeltaTime() / 1000;

    player.update(dt, controls.input);
    world.update(player.pos);

    camera.position.copyFrom(player.eyePos());
    camera.rotation.y = player.yaw;
    camera.rotation.x = -player.pitch;

    saveTimer += dt;
    if (saveTimer > 2) {
      saveTimer = 0;
      Save.setPlayer(player.pos, player.yaw, player.pitch);
    }

    infoTimer += dt;
    if (infoTimer > 0.5) {
      infoTimer = 0;
      info.textContent =
        `FPS ${engine.getFps().toFixed(0)}\n` +
        `XYZ ${player.pos.x.toFixed(0)} ${player.pos.y.toFixed(0)} ${player.pos.z.toFixed(0)}\n` +
        `Chunks ${world.chunks.size}`;
    }

    scene.render();
  });

  window.addEventListener("resize", () => engine.resize());
};

// Babylon chargé en local -> démarrage direct ; sinon le fallback CDN
// (dans index.html) appellera window.__start une fois chargé.
if (typeof BABYLON !== "undefined") window.__start();
