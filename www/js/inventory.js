// Inventaire (blocId -> quantité) et fabrication.
const Inventory = (() => {
  const { B } = Blocks;
  let items = {};
  const listeners = [];

  function set(obj) { items = Object.assign({}, obj); notify(); }
  function count(id) { return items[id] | 0; }
  function add(id, n = 1) { items[id] = count(id) + n; notify(); }
  function take(id, n = 1) {
    if (count(id) < n) return false;
    items[id] -= n;
    if (items[id] <= 0) delete items[id];
    notify();
    return true;
  }
  function all() { return items; }
  function onChange(fn) { listeners.push(fn); }
  function notify() { for (const f of listeners) f(items); Save.setInventory(items); }

  // Recettes : coût (blocId -> quantité) => résultat
  const RECIPES = [
    { out: B.PLANK,  n: 4, cost: { [B.WOOD]: 1 },   label: "Planches" },
    { out: B.GLASS,  n: 1, cost: { [B.SAND]: 2 },   label: "Verre" },
    { out: B.BRICK,  n: 1, cost: { [B.DIRT]: 4 },   label: "Briques" },
    { out: B.STONE,  n: 1, cost: { [B.COBBLE]: 4 }, label: "Pierre lisse" },
    { out: B.COBBLE, n: 4, cost: { [B.STONE]: 1 },  label: "Pierre taillée" },
    { out: B.WOOD,   n: 1, cost: { [B.PLANK]: 4 },  label: "Rondin" }
  ];

  function canCraft(r) {
    return Object.entries(r.cost).every(([id, n]) => count(+id) >= n);
  }

  function craft(r) {
    if (!canCraft(r)) return false;
    for (const [id, n] of Object.entries(r.cost)) take(+id, n);
    add(r.out, r.n);
    return true;
  }

  return { set, count, add, take, all, onChange, RECIPES, canCraft, craft };
})();

// Panneau de fabrication : liste des recettes, grisées si les ressources manquent.
const CraftUI = (() => {
  let panel, list, open = false;

  function build() {
    panel = document.getElementById("craft");
    list = document.getElementById("craft-list");
    tap(document.getElementById("craft-close"), toggle);

    for (const r of Inventory.RECIPES) {
      const row = document.createElement("div");
      row.className = "recipe";

      const cost = document.createElement("div");
      cost.className = "recipe-cost";
      const stocks = [];
      for (const [id, n] of Object.entries(r.cost)) {
        const ing = document.createElement("div");
        ing.className = "ing";
        ing.style.backgroundImage = `url(${Blocks.iconFor(+id)})`;
        ing.innerHTML = `<span>${n}</span><em class="stock"></em>`;
        stocks.push([ing.querySelector(".stock"), +id, n]);
        cost.appendChild(ing);
      }

      const arrow = document.createElement("div");
      arrow.className = "recipe-arrow";
      arrow.textContent = "→";

      const out = document.createElement("div");
      out.className = "ing out";
      out.style.backgroundImage = `url(${Blocks.iconFor(r.out)})`;
      out.innerHTML = `<span>${r.n}</span>`;

      const label = document.createElement("div");
      label.className = "recipe-label";
      label.textContent = r.label;

      const btn = document.createElement("button");
      btn.className = "recipe-btn";
      btn.textContent = "Fabriquer";
      tap(btn, () => {
        if (!Inventory.canCraft(r)) return;
        Inventory.craft(r);
        row.classList.add("crafted");
        setTimeout(() => row.classList.remove("crafted"), 350);
        if (navigator.vibrate) navigator.vibrate(18);
        notify(`+${r.n} ${r.label}`);
        refresh();
      });

      row.append(cost, arrow, out, label, btn);
      row._recipe = r; row._btn = btn; row._stocks = stocks;
      list.appendChild(row);
    }
    refresh();
    Inventory.onChange(refresh);
  }

  // Un seul point d'entrée pour le toucher : sur mobile, `click` peut être
  // retardé ou avalé, `touchstart` répond tout de suite.
  function tap(el, fn) {
    el.addEventListener("touchstart", e => { e.preventDefault(); fn(); }, { passive: false });
    el.addEventListener("click", e => { if (e.detail !== 0) fn(); });
  }

  function notify(msg) {
    const t = document.getElementById("craft-toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(notify._t);
    notify._t = setTimeout(() => t.classList.remove("show"), 1200);
  }

  function refresh() {
    if (!list) return;
    for (const row of list.children) {
      const ok = Inventory.canCraft(row._recipe);
      row.classList.toggle("disabled", !ok);
      row._btn.disabled = !ok;
      for (const [el, id, need] of row._stocks) {
        const have = Inventory.count(id);
        el.textContent = have + "/" + need;
        el.classList.toggle("short", have < need);
      }
    }
  }

  function toggle() {
    open = !open;
    panel.classList.toggle("hidden", !open);
    if (open) refresh();
  }

  return { build, toggle, refresh, get isOpen() { return open; } };
})();
