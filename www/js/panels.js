// Panneaux plein écran : le sac et la fabrication.
const Panels = (() => {

  // Fabrique une case d'inventaire affichant une pile
  function fillSlot(el, stack, selected) {
    el.className = "islot" + (stack ? "" : " vide") + (selected ? " pris" : "");
    if (stack) {
      el.style.backgroundImage = `url(${Blocks.iconFor(stack.id)})`;
      el.innerHTML = `<span class="qty">${stack.n}</span>`;
      el.title = Blocks.NAMES[stack.id];
    } else {
      el.style.backgroundImage = "";
      el.innerHTML = "";
      el.title = "";
    }
  }

  // ---------------------------------------------------------------- Sac ----
  const Bag = (() => {
    let panel, grid, cells = [], picked = -1, open = false, hint;

    function build() {
      panel = document.getElementById("bag");
      grid = document.getElementById("bag-grid");
      hint = document.getElementById("bag-hint");
      UI.tap(document.getElementById("bag-close"), () => toggle(false));
      UI.tap(document.getElementById("bag-sort"), () => { picked = -1; Inventory.sort(); });

      for (let i = 0; i < Inventory.SIZE; i++) {
        if (i === Inventory.HOTBAR) {
          const sep = document.createElement("div");
          sep.className = "bag-sep";
          sep.textContent = "Sac";
          grid.appendChild(sep);
        }
        const el = document.createElement("div");
        el.className = "islot vide";
        UI.tap(el, () => choose(i));
        grid.appendChild(el);
        cells.push(el);
      }
      Inventory.onChange(refresh);
      refresh();
    }

    // Deux temps : on prend une pile, puis on la dépose ailleurs.
    // Plus fiable au doigt qu'un glisser-déposer.
    function choose(i) {
      if (picked === -1) {
        if (Inventory.isEmpty(i)) return;
        picked = i;
      } else if (picked === i) {
        picked = -1;
      } else {
        Inventory.move(picked, i);
        picked = -1;
      }
      refresh();
    }

    function refresh() {
      if (!grid) return;
      const slots = Inventory.all();
      for (let i = 0; i < cells.length; i++)
        fillSlot(cells[i], slots[i], i === picked);
      if (hint) {
        const used = slots.filter(Boolean).length;
        hint.textContent = picked >= 0
          ? "Touche une case pour y déposer la pile."
          : `${used} / ${Inventory.SIZE} emplacements occupés · ` +
            "les 8 premiers forment la barre du bas.";
      }
    }

    function toggle(force) {
      open = force === undefined ? !open : force;
      picked = -1;
      panel.classList.toggle("hidden", !open);
      if (open) refresh();
    }

    return { build, toggle, refresh, get isOpen() { return open; } };
  })();

  // -------------------------------------------------------- Fabrication ----
  const Craft = (() => {
    let panel, list, open = false;

    function build() {
      panel = document.getElementById("craft");
      list = document.getElementById("craft-list");
      UI.tap(document.getElementById("craft-close"), () => toggle(false));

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
        UI.tap(btn, () => {
          if (!Inventory.canCraft(r)) return;
          Inventory.craft(r);
          row.classList.add("crafted");
          setTimeout(() => row.classList.remove("crafted"), 350);
          if (navigator.vibrate) navigator.vibrate(18);
          notify(`+${r.n} ${r.label}`);
        });

        row.append(cost, arrow, out, label, btn);
        row._recipe = r; row._btn = btn; row._stocks = stocks;
        list.appendChild(row);
      }
      Inventory.onChange(refresh);
      refresh();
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
        const r = row._recipe;
        const ok = Inventory.canCraft(r);
        row.classList.toggle("disabled", !ok);
        row._btn.disabled = !ok;
        const place = Inventory.freeSpace(r.out) >= r.n;
        row._btn.textContent = place ? "Fabriquer" : "Sac plein";
        for (const [el, id, need] of row._stocks) {
          const have = Inventory.count(id);
          el.textContent = have + "/" + need;
          el.classList.toggle("short", have < need);
        }
      }
    }

    function toggle(force) {
      open = force === undefined ? !open : force;
      panel.classList.toggle("hidden", !open);
      if (open) refresh();
    }

    return { build, toggle, refresh, get isOpen() { return open; } };
  })();

  function build() { Bag.build(); Craft.build(); }
  const anyOpen = () => Bag.isOpen || Craft.isOpen;

  return { build, Bag, Craft, anyOpen };
})();
