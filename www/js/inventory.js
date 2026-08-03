// Inventaire à emplacements.
//
// 32 emplacements : les 8 premiers forment la barre d'action (ce que le joueur
// tient), les 24 suivants le sac. Chaque emplacement contient une pile d'un
// seul type de bloc, plafonnée à 64. La place devient donc une ressource :
// ramasser peut échouer quand tout est plein.
const Inventory = (() => {
  const { B } = Blocks;

  const HOTBAR = 8;
  const BAG = 24;
  const SIZE = HOTBAR + BAG;
  const STACK = 64;

  let slots = new Array(SIZE).fill(null);   // { id, n } ou null
  const listeners = [];
  let creative = false;      // en construction, les piles ne s'épuisent pas

  function setCreative(on) { creative = on; notify(); }
  const isCreative = () => creative;

  const isEmpty = i => !slots[i];
  const get = i => slots[i];
  const all = () => slots;

  function notify() {
    for (const f of listeners) f(slots);
    Save.setSlots(serialize());
  }
  function onChange(fn) { listeners.push(fn); }

  function serialize() {
    return slots.map(s => s ? [s.id, s.n] : null);
  }

  function load(data) {
    slots = new Array(SIZE).fill(null);
    if (Array.isArray(data)) {
      data.slice(0, SIZE).forEach((s, i) => {
        if (Array.isArray(s) && s[0] && s[1] > 0)
          slots[i] = { id: s[0], n: Math.min(STACK, s[1]) };
      });
    } else if (data && typeof data === "object") {
      // Ancienne sauvegarde : un simple compteur par type de bloc
      for (const [id, n] of Object.entries(data)) addSilent(+id, n | 0);
    }
    notify();
  }

  function count(id) {
    let t = 0;
    for (const s of slots) if (s && s.id === id) t += s.n;
    return t;
  }

  function freeSpace(id) {
    if (creative) return STACK;
    let t = 0;
    for (const s of slots) {
      if (!s) t += STACK;
      else if (s.id === id) t += STACK - s.n;
    }
    return t;
  }

  // Ajoute n blocs : complète d'abord les piles entamées, puis occupe les
  // emplacements vides. Renvoie ce qui n'a pas pu être rangé.
  function addSilent(id, n = 1) {
    if (!id || n <= 0) return 0;
    for (let i = 0; i < SIZE && n > 0; i++) {
      const s = slots[i];
      if (s && s.id === id && s.n < STACK) {
        const put = Math.min(STACK - s.n, n);
        s.n += put; n -= put;
      }
    }
    for (let i = 0; i < SIZE && n > 0; i++) {
      if (!slots[i]) {
        const put = Math.min(STACK, n);
        slots[i] = { id, n: put }; n -= put;
      }
    }
    return n;
  }

  function add(id, n = 1) {
    if (creative) return 0;            // rien à ramasser en construction
    const left = addSilent(id, n);
    notify();
    return left;
  }

  // Retire n blocs quel que soit l'emplacement (utilisé par la fabrication)
  function removeTotal(id, n = 1) {
    if (creative) return true;
    if (count(id) < n) return false;
    for (let i = SIZE - 1; i >= 0 && n > 0; i--) {
      const s = slots[i];
      if (!s || s.id !== id) continue;
      const take = Math.min(s.n, n);
      s.n -= take; n -= take;
      if (s.n <= 0) slots[i] = null;
    }
    notify();
    return true;
  }

  // Retire depuis un emplacement précis (utilisé pour poser un bloc)
  function takeFrom(i, n = 1) {
    const s = slots[i];
    if (!s) return false;
    if (creative) return true;         // stock inépuisable
    if (s.n < n) return false;
    s.n -= n;
    if (s.n <= 0) slots[i] = null;
    notify();
    return true;
  }

  // Déplacement d'un emplacement à l'autre : fusion si même type, échange sinon
  function move(a, b) {
    if (a === b || a < 0 || b < 0 || a >= SIZE || b >= SIZE) return;
    const sa = slots[a], sb = slots[b];
    if (!sa) return;
    if (sb && sb.id === sa.id) {
      const put = Math.min(STACK - sb.n, sa.n);
      sb.n += put; sa.n -= put;
      if (sa.n <= 0) slots[a] = null;
    } else {
      slots[a] = sb; slots[b] = sa;
    }
    notify();
  }

  // Impose un bloc dans un emplacement, sans le prendre nulle part
  function setSlot(i, id, n) {
    if (i < 0 || i >= SIZE) return;
    slots[i] = id ? { id, n: n === undefined ? STACK : n } : null;
    notify();
  }

  // Range : regroupe les piles du même type, puis tasse vers le début du sac
  function sort() {
    const totals = {};
    for (const s of slots) if (s) totals[s.id] = (totals[s.id] || 0) + s.n;
    slots = new Array(SIZE).fill(null);
    const ids = Object.keys(totals).map(Number).sort((x, y) => x - y);
    for (const id of ids) addSilent(id, totals[id]);
    notify();
  }

  // --- Fabrication --------------------------------------------------------
  const RECIPES = [
    { out: B.PLANK,  n: 4, cost: { [B.WOOD]: 1 },   label: "Planches" },
    { out: B.GLASS,  n: 1, cost: { [B.SAND]: 2 },   label: "Verre" },
    { out: B.BRICK,  n: 1, cost: { [B.DIRT]: 4 },   label: "Briques" },
    { out: B.STONE,  n: 1, cost: { [B.COBBLE]: 4 }, label: "Pierre lisse" },
    { out: B.COBBLE, n: 4, cost: { [B.STONE]: 1 },  label: "Pierre taillée" },
    { out: B.WOOD,   n: 1, cost: { [B.PLANK]: 4 },  label: "Rondin" },
    { out: B.CHEST,  n: 1, cost: { [B.PLANK]: 8 },  label: "Coffre" },
    { out: B.TORCH,  n: 4, cost: { [B.COAL]: 1, [B.PLANK]: 1 }, label: "Torches" },
    { out: B.CONCRETE_0, n: 4, cost: { [B.SAND]: 3, [B.GRAVEL]: 1 }, label: "Béton" }
  ];

  function canCraft(r) {
    if (!Object.entries(r.cost).every(([id, n]) => count(+id) >= n)) return false;
    // Il faut aussi de la place pour le résultat
    return freeSpace(r.out) >= r.n;
  }

  function craft(r) {
    if (!canCraft(r)) return false;
    for (const [id, n] of Object.entries(r.cost)) removeTotal(+id, n);
    add(r.out, r.n);
    return true;
  }

  return {
    HOTBAR, BAG, SIZE, STACK,
    load, serialize, all, get, isEmpty, count, freeSpace,
    add, removeTotal, takeFrom, move, sort, onChange, setSlot,
    setCreative, isCreative,
    RECIPES, canCraft, craft
  };
})();
