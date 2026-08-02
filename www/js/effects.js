// Effets qui donnent du mouvement à la scène : le bloc tenu en main, les
// éclats projetés quand un bloc casse, le balancement de la marche.
// Chaque effet est isolé dans un try/catch : un échec ne bloque pas le jeu.
const Effects = (() => {
  let scene = null, camera = null, world = null;
  let hand = null, handBlock = -1;
  let burst = null, burstEmitter = null;

  // Balancement
  let bobPhase = 0, bobAmount = 0;
  let swingT = 0;        // animation du coup, 0 = au repos
  let landT = 0;         // amorti d'atterrissage
  let wasGround = true;

  function init(_scene, _camera, _world) {
    scene = _scene; camera = _camera; world = _world;
    initBurst();
  }

  // --- Bloc tenu en main ---------------------------------------------------
  function setHandBlock(blockId, atlasMat) {
    if (!scene || blockId === handBlock) return;
    try {
      if (hand) hand.dispose();
      hand = BABYLON.MeshBuilder.CreateBox("hand", {
        size: 0.32, faceUV: Blocks.boxFaceUV(blockId), wrap: true
      }, scene);
      hand.material = atlasMat;
      hand.parent = camera;
      hand.isPickable = false;
      hand.applyFog = false;
      hand.renderingGroupId = 1;      // toujours dessiné par-dessus le décor
      hand.rotation.set(0.22, -0.5, 0.1);
      handBlock = blockId;
    } catch (e) { hand = null; }
  }

  // --- Éclats de bloc ------------------------------------------------------
  function initBurst() {
    try {
      const tex = new BABYLON.DynamicTexture("spark", { width: 8, height: 8 },
        scene, false, BABYLON.Texture.NEAREST_SAMPLINGMODE);
      const g = tex.getContext();
      g.fillStyle = "#ffffff";
      g.fillRect(0, 0, 8, 8);
      tex.update(false);

      burstEmitter = new BABYLON.Vector3(0, 0, 0);
      burst = new BABYLON.ParticleSystem("burst", 200, scene);
      burst.particleTexture = tex;
      burst.emitter = burstEmitter;
      burst.minEmitBox = new BABYLON.Vector3(-0.35, -0.35, -0.35);
      burst.maxEmitBox = new BABYLON.Vector3(0.35, 0.35, 0.35);
      burst.minSize = 0.06; burst.maxSize = 0.16;
      burst.minLifeTime = 0.35; burst.maxLifeTime = 0.7;
      burst.emitRate = 0;                        // uniquement par rafales
      burst.manualEmitCount = 0;
      burst.gravity = new BABYLON.Vector3(0, -14, 0);
      burst.direction1 = new BABYLON.Vector3(-2.2, 1.5, -2.2);
      burst.direction2 = new BABYLON.Vector3(2.2, 4.5, 2.2);
      burst.minEmitPower = 0.6; burst.maxEmitPower = 1.8;
      burst.blendMode = BABYLON.ParticleSystem.BLENDMODE_STANDARD;
      burst.start();
    } catch (e) { burst = null; }
  }

  function blockBurst(x, y, z, blockId) {
    if (!burst) return;
    try {
      const c = Blocks.averageColor(blockId);
      burst.color1 = new BABYLON.Color4(c.r, c.g, c.b, 1);
      burst.color2 = new BABYLON.Color4(c.r * 0.7, c.g * 0.7, c.b * 0.7, 1);
      burst.colorDead = new BABYLON.Color4(c.r * 0.5, c.g * 0.5, c.b * 0.5, 0);
      burstEmitter.set(x + 0.5, y + 0.5, z + 0.5);
      burst.manualEmitCount = 22;
    } catch (e) { /* sans particules */ }
  }

  function swing() { swingT = 0.001; }

  // --- Balancement de la vue ----------------------------------------------
  // Appelé après le placement de la caméra : ajoute le mouvement de marche,
  // l'amorti d'atterrissage et anime le bloc tenu.
  function update(dt, player, input) {
    const moving = Math.hypot(input.moveX, input.moveY);

    if (player.onGround && !wasGround) landT = 0.2;      // impact
    wasGround = player.onGround;
    if (landT > 0) landT = Math.max(0, landT - dt);

    const target = player.onGround ? moving : 0;
    bobAmount += (target - bobAmount) * Math.min(1, dt * 8);
    bobPhase += dt * 9 * (0.4 + moving);

    if (!Character.isThirdPerson) {
      const b = bobAmount;
      camera.position.y += Math.sin(bobPhase * 2) * 0.042 * b
                         - Math.sin(landT * 15.7) * 0.34 * landT;
      camera.position.x += Math.cos(bobPhase) * 0.03 * b * Math.cos(player.yaw);
      camera.position.z -= Math.cos(bobPhase) * 0.03 * b * Math.sin(player.yaw);
      camera.rotation.z = Math.sin(bobPhase) * 0.014 * b;
    } else {
      camera.rotation.z = 0;
    }

    if (hand) {
      hand.setEnabled(!Character.isThirdPerson);
      if (swingT > 0) {
        swingT += dt * 3.6;
        if (swingT >= 1) swingT = 0;
      }
      const s = swingT > 0 ? Math.sin(swingT * Math.PI) : 0;
      hand.position.set(
        0.30 - s * 0.06,
        -0.26 + Math.sin(bobPhase * 2) * 0.022 * bobAmount - s * 0.14,
        0.62 - s * 0.08
      );
      hand.rotation.set(0.22 + s * 0.9, -0.5 + s * 0.4, 0.1 - s * 0.5);
    }
  }

  return { init, setHandBlock, blockBurst, swing, update };
})();
