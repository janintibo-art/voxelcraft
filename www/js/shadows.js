// Ombres portées.
//
// C'est le seul poste capable de faire chuter la fréquence d'images : la scène
// doit être rendue une seconde fois depuis le soleil. Trois garde-fous :
// l'option est désactivée par défaut, seuls les chunks proches projettent, et
// la carte d'ombre suit le joueur au lieu de couvrir tout le monde.
const Shadows = (() => {
  const MAP_SIZE = 1024;
  const CASTER_RADIUS = 2;     // en chunks : au-delà, on ne projette plus

  // Même direction que le soleil cuit dans les couleurs de sommets, sinon les
  // ombres tomberaient du mauvais côté par rapport à l'ombrage des faces.
  const DIR = new BABYLON.Vector3(-0.58, -0.78, -0.34);

  let scene = null, sun = null, gen = null, hemi = null;
  let enabled = false;
  let world = null;
  const casters = new Set();

  function init(_scene, _hemi, _world) {
    scene = _scene; hemi = _hemi; world = _world;
  }

  function build() {
    if (gen) return true;
    try {
      sun = new BABYLON.DirectionalLight("sun", DIR.clone(), scene);
      sun.intensity = 0;
      sun.specular = new BABYLON.Color3(0, 0, 0);
      sun.shadowMinZ = 1;
      sun.shadowMaxZ = 90;
      sun.autoUpdateExtends = false;
      sun.orthoLeft = -34; sun.orthoRight = 34;
      sun.orthoTop = 34; sun.orthoBottom = -34;

      gen = new BABYLON.ShadowGenerator(MAP_SIZE, sun);
      gen.usePercentageCloserFiltering = false;
      gen.useExponentialShadowMap = true;      // le moins coûteux des filtres
      gen.depthScale = 30;
      gen.darkness = 0.45;
      gen.bias = 0.0025;
      return true;
    } catch (e) {
      console.info("Ombres indisponibles :", e.message || e);
      gen = null;
      return false;
    }
  }

  // Un maillage de chunk vient d'être créé
  function addChunkMesh(mesh, cx, cz, playerChunk) {
    if (!enabled || !gen) return;
    mesh.receiveShadows = true;
    if (playerChunk &&
        Math.max(Math.abs(cx - playerChunk.x), Math.abs(cz - playerChunk.z)) > CASTER_RADIUS)
      return;
    gen.addShadowCaster(mesh, false);
    casters.add(mesh);
  }

  function removeMesh(mesh) {
    if (!gen || !casters.has(mesh)) return;
    gen.removeShadowCaster(mesh, false);
    casters.delete(mesh);
  }

  // Les personnages projettent toujours, ils sont peu nombreux
  function addEntity(meshes) {
    if (!enabled || !gen || !meshes) return;
    for (const m of meshes) {
      try { gen.addShadowCaster(m, false); casters.add(m); } catch (e) {}
    }
  }

  // Recalcule la liste des projeteurs autour du joueur, et recentre la carte
  function update(playerPos, intensity) {
    if (!enabled || !gen || !sun) return;
    sun.intensity = intensity;
    // La lumière est placée en amont du joueur le long de sa direction :
    // la carte d'ombre reste ainsi centrée sur ce qu'on regarde.
    sun.position.set(playerPos.x - DIR.x * 45,
                     playerPos.y - DIR.y * 45,
                     playerPos.z - DIR.z * 45);
  }

  function refreshCasters(playerChunk) {
    if (!enabled || !gen || !world) return;
    for (const m of [...casters]) {
      if (m._chunkKey === undefined) continue;
      const [cx, cz] = m._chunkKey.split(",").map(Number);
      if (Math.max(Math.abs(cx - playerChunk.x), Math.abs(cz - playerChunk.z)) > CASTER_RADIUS)
        removeMesh(m);
    }
    for (const [key, c] of world.chunks) {
      const [cx, cz] = key.split(",").map(Number);
      if (Math.max(Math.abs(cx - playerChunk.x), Math.abs(cz - playerChunk.z)) > CASTER_RADIUS)
        continue;
      for (const m of c.meshes) if (!casters.has(m)) {
        m._chunkKey = key;
        try { gen.addShadowCaster(m, false); casters.add(m); } catch (e) {}
      }
    }
  }

  function setEnabled(on, playerChunk) {
    if (on && !build()) return false;
    enabled = on;
    if (!gen) return false;
    if (!on) {
      for (const m of [...casters]) removeMesh(m);
      sun.intensity = 0;
      if (hemi) hemi.intensity = 1;
      for (const c of world.chunks.values())
        for (const m of c.meshes) m.receiveShadows = false;
    } else {
      // On cède une part de la lumière ambiante au soleil, sinon l'ombre
      // n'aurait rien à retirer et resterait invisible.
      if (hemi) hemi.intensity = 0.78;
      for (const c of world.chunks.values())
        for (const m of c.meshes) m.receiveShadows = true;
      if (playerChunk) refreshCasters(playerChunk);
    }
    return true;
  }

  const isEnabled = () => enabled;
  const casterCount = () => casters.size;

  return { init, setEnabled, isEnabled, update, refreshCasters, addChunkMesh,
           addEntity, removeMesh, casterCount, CASTER_RADIUS };
})();
