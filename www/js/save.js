// Sauvegarde : seuls les blocs MODIFIÉS sont stockés (le reste est régénérable
// par la fonction de génération, qui est déterministe). Écriture différée.
const Save = (() => {
  const KEY = "voxelcraft_world_v1";
  let data = { seed: null, edits: {}, player: null };
  let dirty = false;

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) data = JSON.parse(raw);
    } catch (e) { console.warn("Sauvegarde illisible, monde neuf.", e); }
    if (!data.edits) data.edits = {};
    return data;
  }

  function flush() {
    if (!dirty) return;
    try { localStorage.setItem(KEY, JSON.stringify(data)); dirty = false; }
    catch (e) { console.warn("Échec sauvegarde", e); }
  }

  // Édition d'un bloc : clé de chunk "cx,cz", index local -> id de bloc
  function setEdit(chunkKey, index, blockId) {
    if (!data.edits[chunkKey]) data.edits[chunkKey] = {};
    data.edits[chunkKey][index] = blockId;
    dirty = true;
  }

  function getEdits(chunkKey) { return data.edits[chunkKey] || null; }

  function setPlayer(pos, yaw, pitch) {
    data.player = { x: pos.x, y: pos.y, z: pos.z, yaw, pitch };
    dirty = true;
  }

  function setSeed(seed) { data.seed = seed; dirty = true; }

  function reset() {
    data = { seed: null, edits: {}, player: null };
    localStorage.removeItem(KEY);
  }

  setInterval(flush, 3000);                 // sauvegarde auto toutes les 3 s
  window.addEventListener("pagehide", flush);

  return { load, flush, setEdit, getEdits, setPlayer, setSeed, reset, get data() { return data; } };
})();
