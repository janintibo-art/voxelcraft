// Contrôles : joystick + regard tactile + boutons (mobile),
// ZQSD/WASD + souris (desktop).
class Controls {
  constructor(canvas, player) {
    this.player = player;
    this.input = { moveX: 0, moveY: 0, jump: false };
    this.breaking = false;   // maintien du bouton casser
    this.placing = false;
    this.onBreak = null;
    this.onPlace = null;
    this.selected = 0;

    this.hotbarBlocks = [
      Blocks.B.GRASS, Blocks.B.DIRT, Blocks.B.STONE, Blocks.B.COBBLE, Blocks.B.SAND,
      Blocks.B.WOOD, Blocks.B.PLANK, Blocks.B.LEAVES, Blocks.B.BRICK, Blocks.B.GLASS
    ];

    this._joystick();
    this._look(canvas);
    this._buttons();
    this._hotbar();
    this._keyboard(canvas);
  }

  get selectedBlock() { return this.hotbarBlocks[this.selected]; }

  select(i) {
    this.selected = Math.max(0, Math.min(this.hotbarBlocks.length - 1, i));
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
    const hold = (elId, on, off) => {
      const el = document.getElementById(elId);
      el.addEventListener("touchstart", e => { e.preventDefault(); on(); }, { passive: false });
      el.addEventListener("touchend", e => { e.preventDefault(); off && off(); }, { passive: false });
      el.addEventListener("touchcancel", () => off && off());
      el.addEventListener("mousedown", on);
      el.addEventListener("mouseup", () => off && off());
      el.addEventListener("mouseleave", () => off && off());
    };
    hold("btn-jump",  () => this.input.jump = true, () => this.input.jump = false);
    hold("btn-break", () => this.breaking = true,   () => this.breaking = false);
    hold("btn-place", () => this.placing = true,    () => this.placing = false);
    const craftBtn = document.getElementById("btn-craft");
    craftBtn.addEventListener("touchstart", e => { e.preventDefault(); CraftUI.toggle(); },
                              { passive: false });
    craftBtn.addEventListener("click", e => { if (e.detail !== 0) CraftUI.toggle(); });
  }

  _hotbar() {
    const bar = document.getElementById("hotbar");
    this.hotbarBlocks.forEach((b, i) => {
      const slot = document.createElement("div");
      slot.className = "slot" + (i === 0 ? " selected" : "");
      slot.style.backgroundImage = `url(${Blocks.iconFor(b)})`;
      slot.innerHTML = `<span class="qty">0</span>`;
      slot.title = Blocks.NAMES[b];
      const pick = e => { e.preventDefault(); this.select(i); };
      slot.addEventListener("touchstart", pick, { passive: false });
      slot.addEventListener("mousedown", pick);
      bar.appendChild(slot);
    });
    const sync = () => {
      [...bar.children].forEach((s, i) => {
        const n = Inventory.count(this.hotbarBlocks[i]);
        s.querySelector(".qty").textContent = n;
        s.classList.toggle("empty", n === 0);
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
      if (e.code === "KeyE") CraftUI.toggle();
      const n = parseInt(e.key);
      if (n >= 1 && n <= 9) this.select(n - 1);
      if (e.key === "0") this.select(9);
      sync();
    });
    window.addEventListener("keyup", e => {
      keys[e.code] = false;
      if (e.code === "Space") this.input.jump = false;
      sync();
    });

    canvas.addEventListener("click", () => {
      if (matchMedia("(pointer: fine)").matches && !CraftUI.isOpen)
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
