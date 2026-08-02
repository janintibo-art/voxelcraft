// Contrôles hybrides :
// - Mobile : joystick virtuel (gauche) + glisser pour regarder (droite)
//   + boutons saut / casser / poser + hotbar.
// - Desktop : ZQSD/WASD + souris (pointer lock) + clic gauche/droit.
class Controls {
  constructor(canvas, player) {
    this.player = player;
    this.input = { moveX: 0, moveY: 0, jump: false };
    this.onBreak = null;   // callbacks branchés par main.js
    this.onPlace = null;
    this.selected = 0;

    this.hotbarBlocks = [
      Blocks.B.GRASS, Blocks.B.DIRT, Blocks.B.STONE, Blocks.B.SAND,
      Blocks.B.WOOD, Blocks.B.PLANK, Blocks.B.LEAVES
    ];

    this._setupJoystick();
    this._setupLook(canvas);
    this._setupButtons();
    this._setupHotbar();
    this._setupKeyboard(canvas);
  }

  get selectedBlock() { return this.hotbarBlocks[this.selected]; }

  _setupJoystick() {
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
        this.input.moveX = 0; this.input.moveY = 0;
      }
    };
    joy.addEventListener("touchend", end);
    joy.addEventListener("touchcancel", end);
  }

  _setupLook(canvas) {
    let id = null, lx = 0, ly = 0;
    const SENS = 0.0045;

    canvas.addEventListener("touchstart", e => {
      for (const t of e.changedTouches) {
        if (id !== null) continue;
        if (t.clientX < window.innerWidth * 0.35) continue; // zone joystick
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

  _setupButtons() {
    const hold = (elId, on, off) => {
      const el = document.getElementById(elId);
      el.addEventListener("touchstart", e => { e.preventDefault(); on(); }, { passive: false });
      el.addEventListener("touchend", e => { e.preventDefault(); off && off(); }, { passive: false });
      el.addEventListener("mousedown", on);
      el.addEventListener("mouseup", () => off && off());
    };
    hold("btn-jump", () => this.input.jump = true, () => this.input.jump = false);
    hold("btn-break", () => this.onBreak && this.onBreak());
    hold("btn-place", () => this.onPlace && this.onPlace());
  }

  _setupHotbar() {
    const bar = document.getElementById("hotbar");
    this.hotbarBlocks.forEach((b, i) => {
      const slot = document.createElement("div");
      slot.className = "slot" + (i === 0 ? " selected" : "");
      slot.style.backgroundImage = `url(${Blocks.tileDataURL(Blocks.FACES[b][1])})`;
      slot.addEventListener("pointerdown", () => {
        this.selected = i;
        bar.querySelectorAll(".slot").forEach((s, j) =>
          s.classList.toggle("selected", j === i));
      });
      bar.appendChild(slot);
    });
  }

  _setupKeyboard(canvas) {
    const keys = {};
    window.addEventListener("keydown", e => {
      keys[e.code] = true;
      if (e.code === "Space") this.input.jump = true;
      const n = parseInt(e.key);
      if (n >= 1 && n <= this.hotbarBlocks.length) {
        this.selected = n - 1;
        document.querySelectorAll(".slot").forEach((s, j) =>
          s.classList.toggle("selected", j === n - 1));
      }
      this._syncKeys(keys);
    });
    window.addEventListener("keyup", e => {
      keys[e.code] = false;
      if (e.code === "Space") this.input.jump = false;
      this._syncKeys(keys);
    });

    // Souris (desktop) : pointer lock + clics
    canvas.addEventListener("click", () => {
      if (matchMedia("(pointer: fine)").matches) canvas.requestPointerLock?.();
    });
    window.addEventListener("mousemove", e => {
      if (document.pointerLockElement !== canvas) return;
      this.player.yaw += e.movementX * 0.0025;
      this.player.pitch -= e.movementY * 0.0025;
      this.player.pitch = Math.max(-1.55, Math.min(1.55, this.player.pitch));
    });
    canvas.addEventListener("mousedown", e => {
      if (document.pointerLockElement !== canvas) return;
      if (e.button === 0) this.onBreak && this.onBreak();
      if (e.button === 2) this.onPlace && this.onPlace();
    });
    canvas.addEventListener("contextmenu", e => e.preventDefault());
  }

  _syncKeys(k) {
    const f = (k.KeyW || k.KeyZ) ? 1 : 0, b = k.KeyS ? 1 : 0;
    const l = (k.KeyA || k.KeyQ) ? 1 : 0, r = k.KeyD ? 1 : 0;
    this.input.moveY = f - b;
    this.input.moveX = r - l;
  }
}
