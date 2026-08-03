// Sauvegarde : seuls les blocs MODIFIÉS sont stockés (le terrain est
// régénérable, la génération étant déterministe). Écriture différée.
const Save = (() => {
  const KEY = "voxelcraft_world_v2";
  let data = { seed: null, edits: {}, player: null, slots: null, chests: {} };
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

  function setEdit(chunkKey, index, blockId) {
    if (!data.edits[chunkKey]) data.edits[chunkKey] = {};
    data.edits[chunkKey][index] = blockId;
    dirty = true;
  }
  const getEdits = chunkKey => data.edits[chunkKey] || null;

  function setPlayer(pos, yaw, pitch) {
    data.player = { x: pos.x, y: pos.y, z: pos.z, yaw, pitch };
    dirty = true;
  }
  function setSlots(slots) { data.slots = slots; dirty = true; }

  // Coffres : seuls ceux que le joueur a ouverts sont mémorisés, les autres
  // restent régénérables à partir de leur position.
  function setChest(k, slots) {
    if (!data.chests) data.chests = {};
    data.chests[k] = slots; dirty = true;
  }
  const getChest = k => (data.chests && data.chests[k]) || null;
  function clearChest(k) {
    if (data.chests) { delete data.chests[k]; dirty = true; }
  }
  function setCharacter(id) { data.character = id; dirty = true; }
  function setHomes(list) { data.homes = list; dirty = true; }
  function setTime(t) { data.time = t; dirty = true; }
  function setSeed(seed) { data.seed = seed; dirty = true; }

  function reset() {
    data = { seed: null, edits: {}, player: null, slots: null, chests: {} };
    localStorage.removeItem(KEY);
  }

  setInterval(flush, 3000);
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); });

  return { load, flush, setEdit, getEdits, setPlayer, setSlots, setChest, getChest, clearChest, setCharacter, setHomes, setTime,
           setSeed, reset, get data() { return data; } };
})();
