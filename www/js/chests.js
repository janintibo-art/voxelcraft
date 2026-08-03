// Coffres.
//
// Le contenu d'un coffre non encore visité est tiré au sort de façon
// déterministe à partir de sa position : le monde reste régénérable sans rien
// stocker. Dès qu'un joueur y touche, le contenu réel est écrit dans la
// sauvegarde et fait autorité.
const Chests = (() => {
  const { B } = Blocks;
  const SIZE = 9;         // 3 x 3

  // Table de butin : poids relatif, quantités mini/maxi
  const LOOT = [
    { id: B.COAL,    w: 26, min: 3, max: 9 },
    { id: B.IRON,    w: 20, min: 2, max: 6 },
    { id: B.PLANK,   w: 16, min: 6, max: 16 },
    { id: B.COBBLE,  w: 14, min: 8, max: 20 },
    { id: B.GOLD,    w: 10, min: 1, max: 4 },
    { id: B.GLASS,   w: 8,  min: 2, max: 6 },
    { id: B.BRICK,   w: 7,  min: 3, max: 8 },
    { id: B.DIAMOND, w: 4,  min: 1, max: 2 }
  ];
  const TOTAL_W = LOOT.reduce((t, l) => t + l.w, 0);

  const key = (x, y, z) => x + "," + y + "," + z;

  // Tirage stable : même position, même butin, sans rien mémoriser
  function roll(x, y, z) {
    let seed = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^
                Math.imul(z, 83492791)) >>> 0;
    const rnd = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const slots = new Array(SIZE).fill(null);
    const n = 2 + Math.floor(rnd() * 4);           // 2 à 5 piles
    const used = new Set();
    for (let i = 0; i < n; i++) {
      let r = rnd() * TOTAL_W, pick = LOOT[0];
      for (const l of LOOT) { r -= l.w; if (r <= 0) { pick = l; break; } }
      let s = Math.floor(rnd() * SIZE);
      while (used.has(s)) s = (s + 1) % SIZE;
      used.add(s);
      slots[s] = { id: pick.id, n: pick.min + Math.floor(rnd() * (pick.max - pick.min + 1)) };
    }
    return slots;
  }

  // Contenu courant : la sauvegarde d'abord, le tirage sinon
  function contents(x, y, z) {
    const saved = Save.getChest(key(x, y, z));
    if (saved) return saved.map(s => s ? { id: s[0], n: s[1] } : null);
    return roll(x, y, z);
  }

  function store(x, y, z, slots) {
    Save.setChest(key(x, y, z), slots.map(s => s ? [s.id, s.n] : null));
  }

  // Un coffre cassé rend son contenu au joueur, puis disparaît des sauvegardes
  function spill(x, y, z) {
    const slots = contents(x, y, z);
    let lost = 0;
    for (const s of slots) if (s) lost += Inventory.add(s.id, s.n);
    Save.clearChest(key(x, y, z));
    return lost;
  }

  return { SIZE, LOOT, roll, contents, store, spill, key };
})();
