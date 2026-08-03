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

  // ------------------------------------------------------------- Coffre ----
  const Chest = (() => {
    let panel, gridC, gridP, cells = [], pcells = [], open = false;
    let pos = null, slots = null, hint;

    function build() {
      panel = document.getElementById("chest");
      gridC = document.getElementById("chest-grid");
      gridP = document.getElementById("chest-inv");
      hint = document.getElementById("chest-hint");
      UI.tap(document.getElementById("chest-close"), () => close());
      UI.tap(document.getElementById("chest-takeall"), takeAll);

      for (let i = 0; i < Chests.SIZE; i++) {
        const el = document.createElement("div");
        el.className = "islot vide";
        UI.tap(el, () => fromChest(i));
        gridC.appendChild(el);
        cells.push(el);
      }
      for (let i = 0; i < Inventory.SIZE; i++) {
        const el = document.createElement("div");
        el.className = "islot vide";
        UI.tap(el, () => toChest(i));
        gridP.appendChild(el);
        pcells.push(el);
      }
      Inventory.onChange(() => { if (open) refresh(); });
    }

    // Une touche déplace la pile entière d'un côté à l'autre
    function fromChest(i) {
      const s = slots[i];
      if (!s) return;
      const left = Inventory.add(s.id, s.n);
      if (left >= s.n) { say("Inventaire plein"); return; }
      s.n = left;
      if (s.n <= 0) slots[i] = null;
      persist();
    }

    function toChest(i) {
      const s = Inventory.get(i);
      if (!s) return;
      let n = s.n;
      for (let k = 0; k < Chests.SIZE && n > 0; k++) {
        const c = slots[k];
        if (c && c.id === s.id && c.n < Inventory.STACK) {
          const put = Math.min(Inventory.STACK - c.n, n);
          c.n += put; n -= put;
        }
      }
      for (let k = 0; k < Chests.SIZE && n > 0; k++) {
        if (!slots[k]) { slots[k] = { id: s.id, n }; n = 0; }
      }
      if (n === s.n) { say("Coffre plein"); return; }
      Inventory.takeFrom(i, s.n - n);
      persist();
    }

    function takeAll() {
      let plein = false;
      for (let i = 0; i < Chests.SIZE; i++) {
        const s = slots[i];
        if (!s) continue;
        const left = Inventory.add(s.id, s.n);
        s.n = left;
        if (s.n <= 0) slots[i] = null; else plein = true;
      }
      if (plein) say("Inventaire plein");
      persist();
    }

    function persist() {
      if (pos) Chests.store(pos.x, pos.y, pos.z, slots);
      refresh();
    }

    function say(msg) {
      if (!hint) return;
      hint.textContent = msg;
      clearTimeout(say._t);
      say._t = setTimeout(refreshHint, 1400);
    }

    function refreshHint() {
      if (!hint) return;
      const n = slots ? slots.filter(Boolean).length : 0;
      hint.textContent = n
        ? "Touche une pile pour la prendre, ou une des tiennes pour la ranger."
        : "Coffre vide.";
    }

    function refresh() {
      for (let i = 0; i < cells.length; i++) fillSlot(cells[i], slots[i], false);
      const inv = Inventory.all();
      for (let i = 0; i < pcells.length; i++) fillSlot(pcells[i], inv[i], false);
      refreshHint();
    }

    function show(x, y, z) {
      pos = { x, y, z };
      slots = Chests.contents(x, y, z);
      Chests.store(x, y, z, slots);      // le coffre devient « visité »
      open = true;
      panel.classList.remove("hidden");
      refresh();
    }

    function close() {
      open = false;
      pos = null;
      panel.classList.add("hidden");
    }

    return { build, show, close, get isOpen() { return open; } };
  })();

  // ------------------------------------------------------------- Formes ----
  function buildForms(controls) {
    const list = document.getElementById("forms-list");
    if (!list) return;
    const entries = [{ key: "full", label: "Bloc plein" }]
      .concat(Blocks.FORMS.map(f => ({ key: f.key, label: f.label })));
    for (const e of entries) {
      const row = document.createElement("button");
      row.className = "form-row" + (e.key === "full" ? " active" : "");
      row.dataset.form = e.key;
      row.innerHTML = `<span class="form-icon">${FORM_ICONS[e.key] || "■"}</span>` +
                      `<span>${e.label}</span>`;
      UI.tap(row, () => controls.setForm(e.key));
      list.appendChild(row);
    }
    UI.tap(document.getElementById("forms-close"),
           () => document.getElementById("forms").classList.add("hidden"));
  }

  // -------------------------------------------------------------- Zone ----
  const Zone = (() => {
    let panel, info, open = false, ctx = null;

    function build(context) {
      ctx = context;
      panel = document.getElementById("zone");
      info = document.getElementById("zone-info");
      UI.tap(document.getElementById("zone-close"), () => toggle(false));
      UI.tap(document.getElementById("zone-a"), () => ctx.pickCorner("a"));
      UI.tap(document.getElementById("zone-b"), () => ctx.pickCorner("b"));
      UI.tap(document.getElementById("zone-none"), () => { Build.clear(); ctx.refreshZone(); });
      UI.tap(document.getElementById("zone-undo"), () => ctx.undo());
      for (const [id, mode] of [["zone-fill", "fill"], ["zone-hollow", "hollow"],
                                ["zone-walls", "walls"], ["zone-floor", "floor"]])
        UI.tap(document.getElementById(id), () => ctx.applyZone(mode, false));
      UI.tap(document.getElementById("zone-clear"), () => ctx.applyZone("fill", true));
      UI.tap(document.getElementById("zone-copy"), () => ctx.copy());
      UI.tap(document.getElementById("zone-paste"), () => ctx.paste());
      UI.tap(document.getElementById("zone-rotate"), () => ctx.rotateClip());
      UI.tap(document.getElementById("zone-mirror"), () => ctx.mirrorClip());
      UI.tap(document.getElementById("zone-replace"), () => ctx.replaceIn());
      refresh();
    }

    function refresh() {
      if (!info) return;
      const s = Build.size();
      if (!s) {
        info.textContent = Build.cornerA || Build.cornerB
          ? "Un seul coin posé" : "Aucune sélection";
        return;
      }
      const trop = s.volume > Build.MAX_VOLUME;
      info.textContent = `${s.w} × ${s.h} × ${s.d} — ${s.volume} cases` +
                         (trop ? " (trop grande)" : "");
      info.classList.toggle("warn", trop);
      refreshClip();
    }

    function refreshClip() {
      const el = document.getElementById("zone-clip");
      if (!el) return;
      const c = Build.clipSize();
      el.textContent = c
        ? `En mémoire : ${c.w} × ${c.h} × ${c.d}. Coller place le coin bas au bloc visé.`
        : "⛏ premier coin, ▣ second coin.";
    }

    function toggle(force) {
      open = force === undefined ? !open : force;
      panel.classList.toggle("hidden", !open);
      if (open) refresh();
    }

    return { build, refresh, refreshClip, toggle, get isOpen() { return open; } };
  })();

  // ------------------------------------------------------------ Teintes ----
  const Tints = (() => {
    let panel, ctx = null;

    function build(context) {
      ctx = context;
      panel = document.getElementById("tints");
      const grid = document.getElementById("tints-grid");
      UI.tap(document.getElementById("tints-close"), () => toggle(false));
      Blocks.TINTS.forEach(([nom, hex], i) => {
        const el = document.createElement("button");
        el.className = "tint";
        el.style.background = hex;
        el.title = nom;
        UI.tap(el, () => ctx.applyTint(i));
        grid.appendChild(el);
      });
    }

    function toggle(force) {
      panel.classList.toggle("hidden",
        force === undefined ? !panel.classList.contains("hidden") : !force);
    }

    return { build, toggle };
  })();

  // ----------------------------------------------------------- Palette ----
  const Palette = (() => {
    let panel, grid, ctx = null;

    function build(context) {
      ctx = context;
      panel = document.getElementById("palette");
      grid = document.getElementById("palette-grid");
      UI.tap(document.getElementById("palette-close"), () => toggle(false));
      for (const id of PLACEABLE) {
        const el = document.createElement("div");
        el.className = "islot";
        el.style.backgroundImage = `url(${Blocks.iconFor(id)})`;
        el.title = Blocks.NAMES[id] || "";
        UI.tap(el, () => { ctx.pickBlock(id); toggle(false); });
        grid.appendChild(el);
      }
    }

    function toggle(force) {
      panel.classList.toggle("hidden",
        force === undefined ? !panel.classList.contains("hidden") : !force);
    }

    const isOpen = () => panel && !panel.classList.contains("hidden");
    return { build, toggle, get isOpen() { return isOpen(); } };
  })();

  // Blocs que le joueur peut poser, dans l'ordre de la palette
  const PLACEABLE = [
    Blocks.B.GRASS, Blocks.B.DIRT, Blocks.B.STONE, Blocks.B.COBBLE, Blocks.B.SAND,
    Blocks.B.GRAVEL, Blocks.B.WOOD, Blocks.B.PLANK, Blocks.B.LEAVES, Blocks.B.BRICK,
    Blocks.B.GLASS, Blocks.B.COAL, Blocks.B.IRON, Blocks.B.GOLD, Blocks.B.DIAMOND,
    Blocks.B.TORCH, Blocks.B.CHEST
  ].concat(Blocks.CONCRETE);

  function build() { Bag.build(); Craft.build(); Chest.build(); }
  const anyOpen = () => Bag.isOpen || Craft.isOpen || Chest.isOpen || Palette.isOpen;

  return { build, buildForms, Bag, Craft, Chest, Zone, Palette, Tints, PLACEABLE, anyOpen };
})();
