// Chute des matériaux meubles.
//
// Sable et gravier tombent quand rien ne les soutient. Les déplacements sont
// regroupés et appliqués en un seul lot par image : traiter chaque bloc
// séparément déclencherait un remaillage de chunk à chaque case, et un talus
// qui s'effondre figerait l'affichage.
const Falling = (() => {
  const MOVES_PER_FRAME = 96;   // au-delà, l'effondrement se poursuit à l'image suivante

  let world = null;
  const queue = [];
  const queued = new Set();

  function init(w) { world = w; }

  function falls(id) {
    const v = Blocks.VARIANT_OF[id];
    const base = v ? v.base : id;
    return base === Blocks.B.SAND || base === Blocks.B.GRAVEL;
  }

  const key = (x, y, z) => x + "," + y + "," + z;

  function consider(x, y, z) {
    const k = key(x, y, z);
    if (queued.has(k)) return;
    queued.add(k);
    queue.push([x, y, z]);
  }

  // Après toute modification, examiner la case et sa colonne immédiate :
  // retirer un bloc peut faire chuter ce qui reposait dessus.
  function notify(x, y, z) {
    consider(x, y, z);
    for (let k = 1; k <= 3; k++) consider(x, y + k, z);
  }

  function notifyAll(changes) {
    for (const [x, y, z] of changes) notify(x, y, z);
  }

  // Une case peut-elle accueillir un bloc qui tombe ?
  function empty(id) {
    return id === Blocks.B.AIR || id === Blocks.B.WATER;
  }

  function update() {
    if (!queue.length) return 0;
    const moves = [];
    // État provisoire de l'image en cours : sans lui, un bloc décidé comme
    // tombant serait relu à son ancienne place et la chute s'arrêterait au
    // bout d'une seule case par image.
    const pendingState = new Map();
    const read = (x, y, z) => {
      const v = pendingState.get(key(x, y, z));
      return v === undefined ? world.getBlock(x, y, z) : v;
    };
    const write = (x, y, z, id) => {
      pendingState.set(key(x, y, z), id);
      moves.push([x, y, z, id]);
    };

    let traites = 0;
    while (queue.length && traites < MOVES_PER_FRAME) {
      const [x, y, z] = queue.shift();
      queued.delete(key(x, y, z));
      traites++;
      if (y <= 0) continue;

      const id = read(x, y, z);
      if (!falls(id)) continue;
      if (!empty(read(x, y - 1, z))) continue;

      write(x, y, z, Blocks.B.AIR);
      write(x, y - 1, z, id);
      // Le bloc poursuit sa chute, et ce qui était au-dessus peut suivre
      consider(x, y - 1, z);
      consider(x, y + 1, z);
    }

    if (moves.length) {
      // Les chutes ne passent pas par l'historique : annuler un geste ne doit
      // pas remonter le sable dans les airs.
      world.setBlocks(moves);
    }
    return moves.length / 2;
  }

  const pending = () => queue.length;
  function clear() { queue.length = 0; queued.clear(); }

  return { init, notify, notifyAll, update, falls, pending, clear };
})();
