// Outils de construction : sélection d'une zone, opérations en volume,
// et historique permettant de revenir en arrière.
const Build = (() => {
  const MAX_VOLUME = 40000;    // garde-fou : au-delà, l'opération figerait le jeu
  const MAX_UNDO = 12;

  let world = null;
  let cornerA = null, cornerB = null;
  const history = [];          // piles d'états antérieurs, la dernière en tête

  function init(w) { world = w; }

  // --- Sélection -----------------------------------------------------------
  function setCorner(which, pos) {
    if (!pos) return false;
    const c = { x: pos.x, y: pos.y, z: pos.z };
    if (which === "a") cornerA = c; else cornerB = c;
    return true;
  }

  function clear() { cornerA = cornerB = null; }

  const hasBoth = () => !!(cornerA && cornerB);

  function bounds() {
    if (!hasBoth()) return null;
    return {
      x0: Math.min(cornerA.x, cornerB.x), x1: Math.max(cornerA.x, cornerB.x),
      y0: Math.min(cornerA.y, cornerB.y), y1: Math.max(cornerA.y, cornerB.y),
      z0: Math.min(cornerA.z, cornerB.z), z1: Math.max(cornerA.z, cornerB.z)
    };
  }

  function size() {
    const b = bounds();
    if (!b) return null;
    return {
      w: b.x1 - b.x0 + 1, h: b.y1 - b.y0 + 1, d: b.z1 - b.z0 + 1,
      get volume() { return this.w * this.h * this.d; }
    };
  }

  // --- Opérations ----------------------------------------------------------
  // `mode` décrit quelles cases de la boîte sont concernées :
  //   fill   toutes
  //   hollow uniquement les six faces (une coque)
  //   walls  uniquement les quatre côtés verticaux
  //   floor  uniquement la face inférieure
  function cellsFor(mode, b) {
    const out = [];
    for (let y = b.y0; y <= b.y1; y++)
      for (let z = b.z0; z <= b.z1; z++)
        for (let x = b.x0; x <= b.x1; x++) {
          const onX = x === b.x0 || x === b.x1;
          const onY = y === b.y0 || y === b.y1;
          const onZ = z === b.z0 || z === b.z1;
          let keep;
          switch (mode) {
            case "hollow": keep = onX || onY || onZ; break;
            case "walls":  keep = onX || onZ; break;
            case "floor":  keep = y === b.y0; break;
            default:       keep = true;
          }
          if (keep) out.push([x, y, z]);
        }
    return out;
  }

  // Remplace un matériau par un autre dans la zone, sans toucher au reste.
  // C'est l'opération la plus utile pour retoucher une construction finie :
  // changer la couleur d'un mur sans le redessiner.
  function replace(fromId, toId, allForms = true) {
    if (!hasBoth()) return { ok: false, reason: "Sélectionne deux coins" };
    const b = bounds(), s = size();
    if (s.volume > MAX_VOLUME)
      return { ok: false, reason: "Zone trop grande" };

    const same = id => {
      if (id === fromId) return true;
      if (!allForms) return false;
      // Une dalle de pierre compte comme de la pierre
      const v = Blocks.VARIANT_OF[id];
      return !!v && v.base === fromId;
    };

    const changes = [];
    for (let y = b.y0; y <= b.y1; y++)
      for (let z = b.z0; z <= b.z1; z++)
        for (let x = b.x0; x <= b.x1; x++) {
          const id = world.getBlock(x, y, z);
          if (!same(id)) continue;
          // La forme est conservée : un mur de dalles reste un mur de dalles
          const v = Blocks.VARIANT_OF[id];
          const nid = v && Blocks.canShape(toId)
            ? Blocks.variant(toId, v.form, v.orient) : toId;
          changes.push([x, y, z, nid]);
        }
    const before = world.setBlocks(changes);
    if (before.length) push(before);
    return { ok: true, count: before.length };
  }

  // Miroir du presse-papier selon l'axe est-ouest ou nord-sud
  function mirrorClip(axis) {
    if (!clip) return { ok: false, reason: "Rien en mémoire" };
    const { w, d } = clip;
    clip = {
      w, h: clip.h, d,
      cells: clip.cells.map(([x, y, z, id]) => axis === "x"
        ? [w - 1 - x, y, z, mirrorBlock(id, "x")]
        : [x, y, d - 1 - z, mirrorBlock(id, "z")])
    };
    return { ok: true };
  }

  // Un panneau à l'est devient un panneau à l'ouest, une marche se retourne
  function mirrorBlock(id, axis) {
    const v = Blocks.VARIANT_OF[id];
    if (!v) return id;
    if (v.form !== "panel" && v.form !== "step") return id;
    // orientations : 0 nord, 1 est, 2 sud, 3 ouest
    const swap = axis === "x" ? { 1: 3, 3: 1 } : { 0: 2, 2: 0 };
    const o = swap[v.orient];
    return o === undefined ? id : Blocks.variant(v.base, v.form, o);
  }

  // Applique une opération. `id` vaut 0 pour vider.
  // Renvoie { ok, count, reason }
  function apply(mode, id) {
    if (!hasBoth()) return { ok: false, reason: "Sélectionne deux coins" };
    const b = bounds();
    const s = size();
    if (s.volume > MAX_VOLUME)
      return { ok: false, reason: `Zone trop grande (${s.volume} cases, ${MAX_VOLUME} au plus)` };

    const cells = cellsFor(mode, b);
    const changes = cells.map(([x, y, z]) => [x, y, z, id]);
    const before = world.setBlocks(changes);
    if (before.length) push(before);
    return { ok: true, count: before.length };
  }

  // --- Presse-papier -------------------------------------------------------
  // Une structure copiée est mémorisée en coordonnées relatives à son coin
  // le plus bas, ce qui permet de la recoller n'importe où.
  let clip = null;   // { w, h, d, cells: [[dx,dy,dz,id]] }

  function copy() {
    if (!hasBoth()) return { ok: false, reason: "Sélectionne deux coins" };
    const b = bounds(), s = size();
    if (s.volume > MAX_VOLUME)
      return { ok: false, reason: "Zone trop grande à copier" };
    const cells = [];
    for (let y = b.y0; y <= b.y1; y++)
      for (let z = b.z0; z <= b.z1; z++)
        for (let x = b.x0; x <= b.x1; x++) {
          const id = world.getBlock(x, y, z);
          cells.push([x - b.x0, y - b.y0, z - b.z0, id]);
        }
    clip = { w: s.w, h: s.h, d: s.d, cells };
    return { ok: true, count: cells.length };
  }

  // Rotation d'un quart de tour autour de l'axe vertical
  function rotateClip() {
    if (!clip) return { ok: false, reason: "Rien en mémoire" };
    const { w, d } = clip;
    clip = {
      w: d, h: clip.h, d: w,
      // (x, z) -> (d - 1 - z, x) : quart de tour vers l'est
      cells: clip.cells.map(([x, y, z, id]) =>
        [d - 1 - z, y, x, Blocks.rotateY(id)])
    };
    return { ok: true };
  }

  // Colle au point donné, qui devient le coin le plus bas de la structure.
  // `skipAir` laisse le décor existant visible à travers les vides de la copie.
  function paste(at, skipAir = true) {
    if (!clip) return { ok: false, reason: "Rien en mémoire" };
    const changes = [];
    for (const [dx, dy, dz, id] of clip.cells) {
      if (skipAir && id === Blocks.B.AIR) continue;
      changes.push([at.x + dx, at.y + dy, at.z + dz, id]);
    }
    const before = world.setBlocks(changes);
    if (before.length) push(before);
    return { ok: true, count: before.length };
  }

  const clipSize = () => clip ? { w: clip.w, h: clip.h, d: clip.d } : null;

  // Charge un modèle tout fait dans le presse-papier
  function setClip(c) { clip = c; }

  // --- Historique ----------------------------------------------------------
  function push(before) {
    history.unshift(before);
    if (history.length > MAX_UNDO) history.pop();
  }

  // Une pose ou une casse isolée entre aussi dans l'historique
  function record(x, y, z, oldId) { push([[x, y, z, oldId]]); }

  function undo() {
    if (!history.length) return { ok: false, reason: "Rien à annuler" };
    const before = history.shift();
    // Rejouer l'état antérieur produit à son tour un état antérieur, mais on
    // ne le réempile pas : annuler une annulation n'est pas le but ici.
    world.setBlocks(before.map(([x, y, z, id]) => [x, y, z, id]));
    return { ok: true, count: before.length };
  }

  const depth = () => history.length;

  return {
    init, setCorner, clear, hasBoth, bounds, size, apply, undo, record, depth,
    copy, paste, rotateClip, mirrorClip, clipSize, setClip, replace,
    MAX_VOLUME,
    get cornerA() { return cornerA; },
    get cornerB() { return cornerB; }
  };
})();
