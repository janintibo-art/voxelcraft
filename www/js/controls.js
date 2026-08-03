// Contrôles : joystick + regard tactile + boutons (mobile),
// ZQSD/WASD + souris (desktop).
// Symbole affiché sur le bouton pour la forme active
const FORM_ICONS = {
  full: "■", slab: "▄", slab_top: "▀", plate: "▁",
  panel: "▌", beam: "│", step: "◤"
};

class Controls {
  constructor(canvas, player) {
    this.player = player;
    this.input = { moveX: 0, moveY: 0, jump: false };
    this.breaking = false;   // maintien du bouton casser
    this.placing = false;
    this.onBreak = null;
    this.onPlace = null;
    this.selected = 0;


    this._joystick();
    this._look(canvas);
    this._buttons();
    this._hotbar();
    this._keyboard(canvas);
  }

  // L'emplacement sélectionné dans la barre du bas, et ce qu'il contient
  get selectedSlot() { return this.selected; }
  get selectedStack() { return Inventory.get(this.selected); }
  // Forme appliquée au prochain bloc posé
  get form() { return this._form || "full"; }
  setForm(f) {
    this._form = f;
    const btn = document.getElementById("btn-form");
    if (btn) btn.textContent = FORM_ICONS[f] || "■";
    document.querySelectorAll(".form-row").forEach(el =>
      el.classList.toggle("active", el.dataset.form === f));
    document.getElementById("forms").classList.add("hidden");
  }
  get selectedBlock() {
    const s = Inventory.get(this.selected);
    return s ? s.id : 0;
  }

  select(i) {
    this.selected = Math.max(0, Math.min(Inventory.HOTBAR - 1, i));
    const bar = document.getElementById("hotbar");
    [...bar.children].forEach((s, j) => s.classList.toggle("selected", j === this.selected));
    bar.children[this.selected].scrollIntoView({ block: "nearest", inline: "center" });
    if (navigator.vibrate) navigator.vibrate(8);
    if (this.onSelect) this.onSelect(this.selectedBlock);
  }

  _joystick() {
    const joy = document.getElementById("joystick");
    const stick = document.getElementById("stick");
    const R = 45;
    let id = null, cx = 0, cy = 0;

    joy.addEventListener("touchstart", e => {
      e.preventDefault();
      const t = e.changedTouches[0];
      id = t.identifier;
      const r = joy.getBoundingClientRect();
      cx = r.left + r.width / 2; cy = r.top + r.height / 2;
    }, { passive: false });

    joy.addEventListener("touchmove", e => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier !== id) continue;
        let dx = t.clientX - cx, dy = t.clientY - cy;
        const len = Math.hypot(dx, dy);
        if (len > R) { dx = dx / len * R; dy = dy / len * R; }
        stick.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
        this.input.moveX = dx / R;
        this.input.moveY = -dy / R;
      }
    }, { passive: false });

    const end = e => {
      for (const t of e.changedTouches) {
        if (t.identifier !== id) continue;
        id = null;
        stick.style.transform = "translate(-50%, -50%)";
        this.input.moveX = this.input.moveY = 0;
      }
    };
    joy.addEventListener("touchend", end);
    joy.addEventListener("touchcancel", end);
  }

  _look(canvas) {
    let id = null, lx = 0, ly = 0;
    const SENS = 0.005;

    canvas.addEventListener("touchstart", e => {
      for (const t of e.changedTouches) {
        if (id !== null) continue;
        if (t.clientX < window.innerWidth * 0.38 &&
            t.clientY > window.innerHeight * 0.55) continue;  // zone joystick
        id = t.identifier; lx = t.clientX; ly = t.clientY;
      }
    }, { passive: true });

    canvas.addEventListener("touchmove", e => {
      for (const t of e.changedTouches) {
        if (t.identifier !== id) continue;
        this.player.yaw += (t.clientX - lx) * SENS;
        this.player.pitch -= (t.clientY - ly) * SENS;
        this.player.pitch = Math.max(-1.55, Math.min(1.55, this.player.pitch));
        lx = t.clientX; ly = t.clientY;
      }
    }, { passive: true });

    const end = e => { for (const t of e.changedTouches) if (t.identifier === id) id = null; };
    canvas.addEventListener("touchend", end);
    canvas.addEventListener("touchcancel", end);
  }

  _buttons() {
    const el = id => document.getElementById(id);
    UI.hold(el("btn-jump"),  () => this.input.jump = true, () => this.input.jump = false);
    UI.hold(el("btn-break"), () => this.breaking = true,   () => this.breaking = false);
    UI.hold(el("btn-place"), () => this.placing = true,    () => this.placing = false);
    UI.tap(el("btn-craft"), () => Panels.Craft.toggle());
    UI.tap(el("btn-bag"), () => Panels.Bag.toggle());
    UI.tap(el("btn-form"), () =>
      document.getElementById("forms").classList.toggle("hidden"));
  }

  _hotbar() {
    const bar = document.getElementById("hotbar");
    for (let i = 0; i < Inventory.HOTBAR; i++) {
      const slot = document.createElement("div");
      slot.className = "slot" + (i === 0 ? " selected" : "");
      UI.tap(slot, () => this.select(i));
      bar.appendChild(slot);
    }
    const sync = () => {
      [...bar.children].forEach((el, i) => {
        const stack = Inventory.get(i);
        el.classList.toggle("empty", !stack);
        el.style.backgroundImage = stack ? `url(${Blocks.iconFor(stack.id)})` : "";
        el.innerHTML = stack ? `<span class="qty">${stack.n}</span>` : "";
        el.title = stack ? Blocks.NAMES[stack.id] : "";
      });
    };
    Inventory.onChange(sync);
    sync();
  }

  _keyboard(canvas) {
    const keys = {};
    const sync = () => {
      this.input.moveY = ((keys.KeyW || keys.KeyZ) ? 1 : 0) - (keys.KeyS ? 1 : 0);
      this.input.moveX = (keys.KeyD ? 1 : 0) - ((keys.KeyA || keys.KeyQ) ? 1 : 0);
    };
    window.addEventListener("keydown", e => {
      keys[e.code] = true;
      if (e.code === "Space") this.input.jump = true;
      if (e.code === "KeyE") Panels.Craft.toggle();
      const n = parseInt(e.key);
      if (n >= 1 && n <= 8) this.select(n - 1);
      if (e.code === "KeyI") Panels.Bag.toggle();
      sync();
    });
    window.addEventListener("keyup", e => {
      keys[e.code] = false;
      if (e.code === "Space") this.input.jump = false;
      sync();
    });

    canvas.addEventListener("click", () => {
      if (matchMedia("(pointer: fine)").matches && !Panels.anyOpen())
        canvas.requestPointerLock?.();
    });
    window.addEventListener("mousemove", e => {
      if (document.pointerLockElement !== canvas) return;
      this.player.yaw += e.movementX * 0.0025;
      this.player.pitch -= e.movementY * 0.0025;
      this.player.pitch = Math.max(-1.55, Math.min(1.55, this.player.pitch));
    });
    canvas.addEventListener("mousedown", e => {
      if (document.pointerLockElement !== canvas) return;
      if (e.button === 0) this.breaking = true;
      if (e.button === 2) this.placing = true;
    });
    window.addEventListener("mouseup", e => {
      if (e.button === 0) this.breaking = false;
      if (e.button === 2) this.placing = false;
    });
    canvas.addEventListener("contextmenu", e => e.preventDefault());
    window.addEventListener("wheel", e => {
      this.select(this.selected + (e.deltaY > 0 ? 1 : -1));
    }, { passive: true });
  }
}
