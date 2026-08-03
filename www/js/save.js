// Sauvegarde.
//
// Seuls les blocs modifiés sont conservés : le terrain se régénère à partir de
// la graine. Les modifications sont écrites par plages plutôt que bloc par
// bloc, sinon un remplissage de zone produirait des dizaines de milliers
// d'entrées et dépasserait vite la place disponible.
const Save = (() => {
  const PREFIX = "voxelcraft_w_";
  const CURRENT = "voxelcraft_current";
  const LIST = "voxelcraft_worlds";

  let worldId = "1";
  let data = blank();
  let dirty = false;
  let lastError = null;
  const listeners = [];

  function blank() {
    return { seed: null, edits: {}, player: null, slots: null,
             chests: {}, homes: [], time: 0.32, character: "player" };
  }

  const key = id => PREFIX + id;

  // --- Compression des modifications ---------------------------------------
  // { index: id } devient [début, longueur, id, …]. Un mur uniforme tient en
  // quelques valeurs au lieu d'une par bloc.
  function packEdits(edits) {
    const out = {};
    for (const [ck, map] of Object.entries(edits)) {
      const idx = Object.keys(map).map(Number).sort((a, b) => a - b);
      if (!idx.length) continue;
      const runs = [];
      let start = idx[0], prev = idx[0], id = map[idx[0]];
      for (let i = 1; i <= idx.length; i++) {
        const k = idx[i];
        const contigu = k === prev + 1 && map[k] === id;
        if (!contigu) {
          runs.push(start, prev - start + 1, id);
          if (k === undefined) break;
          start = k; id = map[k];
        }
        prev = k;
      }
      out[ck] = runs;
    }
    return out;
  }

  function unpackEdits(packed) {
    const out = {};
    for (const [ck, runs] of Object.entries(packed || {})) {
      const map = {};
      for (let i = 0; i + 2 < runs.length + 1; i += 3) {
        const [s, n, id] = [runs[i], runs[i + 1], runs[i + 2]];
        if (s === undefined) break;
        for (let k = 0; k < n; k++) map[s + k] = id;
      }
      out[ck] = map;
    }
    return out;
  }

  function serialize() {
    return JSON.stringify({
      v: 3, seed: data.seed, e: packEdits(data.edits), player: data.player,
      slots: data.slots, chests: data.chests, homes: data.homes,
      time: data.time, character: data.character
    });
  }

  function deserialize(raw) {
    const d = JSON.parse(raw);
    const out = blank();
    Object.assign(out, {
      seed: d.seed, player: d.player, slots: d.slots,
      chests: d.chests || {}, homes: d.homes || [],
      time: typeof d.time === "number" ? d.time : 0.32,
      character: d.character || "player"
    });
    // v3 stocke des plages ; les versions antérieures, des blocs isolés
    out.edits = d.e ? unpackEdits(d.e) : (d.edits || {});
    return out;
  }

  // --- Chargement et écriture ---------------------------------------------
  function load(id) {
    worldId = id || localStorage.getItem(CURRENT) || "1";
    try {
      const raw = localStorage.getItem(key(worldId));
      data = raw ? deserialize(raw) : blank();
    } catch (e) {
      console.warn("Sauvegarde illisible, monde neuf.", e);
      data = blank();
    }
    localStorage.setItem(CURRENT, worldId);
    touchList(worldId);
    return data;
  }

  function flush() {
    if (!dirty) return true;
    try {
      localStorage.setItem(key(worldId), serialize());
      dirty = false;
      if (lastError) { lastError = null; notify(); }
      return true;
    } catch (e) {
      // Place épuisée ou stockage refusé : le joueur doit le savoir, sinon il
      // continue à bâtir en croyant que tout est enregistré.
      lastError = e && e.name === "QuotaExceededError"
        ? "Mémoire pleine : la sauvegarde ne passe plus. Exporte ton monde."
        : "La sauvegarde a échoué. Exporte ton monde pour ne rien perdre.";
      notify();
      return false;
    }
  }

  function notify() { for (const f of listeners) f(lastError); }
  function onError(fn) { listeners.push(fn); }

  // Taille occupée, en octets
  function measure() {
    try { return serialize().length; } catch (e) { return -1; }
  }

  // --- Liste des mondes ----------------------------------------------------
  function worlds() {
    try { return JSON.parse(localStorage.getItem(LIST)) || {}; }
    catch (e) { return {}; }
  }

  function touchList(id, name) {
    const all = worlds();
    all[id] = { name: name || (all[id] && all[id].name) || "Monde " + id,
                at: Date.now() };
    try { localStorage.setItem(LIST, JSON.stringify(all)); } catch (e) {}
  }

  function rename(id, name) { touchList(id, name); }

  function createWorld(name) {
    const all = worlds();
    let id = 1;
    while (all[String(id)]) id++;
    touchList(String(id), name);
    return String(id);
  }

  function deleteWorld(id) {
    const all = worlds();
    delete all[id];
    try {
      localStorage.setItem(LIST, JSON.stringify(all));
      localStorage.removeItem(key(id));
    } catch (e) {}
  }

  function switchTo(id) {
    flush();
    localStorage.setItem(CURRENT, id);
  }

  // --- Export et import ----------------------------------------------------
  const exportText = () => serialize();

  function importText(text) {
    try {
      const d = deserialize(text);
      data = d;
      dirty = true;
      return flush() ? { ok: true } : { ok: false, reason: "Écriture impossible" };
    } catch (e) {
      return { ok: false, reason: "Fichier illisible" };
    }
  }

  // --- Accès ---------------------------------------------------------------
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
  function setChest(k, slots) {
    if (!data.chests) data.chests = {};
    data.chests[k] = slots; dirty = true;
  }
  const getChest = k => (data.chests && data.chests[k]) || null;
  function clearChest(k) { if (data.chests) { delete data.chests[k]; dirty = true; } }
  function setCharacter(id) { data.character = id; dirty = true; }
  function setHomes(list) { data.homes = list; dirty = true; }
  function setTime(t) { data.time = t; dirty = true; }
  function setSeed(seed) { data.seed = seed; dirty = true; }

  function reset() {
    data = blank();
    try { localStorage.removeItem(key(worldId)); } catch (e) {}
  }

  setInterval(flush, 3000);
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); });

  return {
    load, flush, measure, onError, reset,
    setEdit, getEdits, setPlayer, setSlots, setChest, getChest, clearChest,
    setCharacter, setHomes, setTime, setSeed,
    worlds, createWorld, deleteWorld, switchTo, rename,
    exportText, importText, packEdits, unpackEdits,
    get error() { return lastError; },
    get worldId() { return worldId; },
    get data() { return data; }
  };
})();
