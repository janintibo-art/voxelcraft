// Sons.
//
// Tout est synthétisé à la volée : aucun fichier à embarquer, et le timbre
// s'adapte au matériau. Le contexte audio n'est créé qu'au premier geste du
// joueur, les navigateurs refusant de démarrer le son autrement.
const Sound = (() => {
  let ctx = null, master = null, enabled = true;

  function ensure() {
    if (ctx || !enabled) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { enabled = false; return null; }
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.35;
      master.connect(ctx.destination);
    } catch (e) { enabled = false; }
    return ctx;
  }

  function resume() {
    const c = ensure();
    if (c && c.state === "suspended") c.resume();
  }

  // Bruit blanc court, filtré : la base des sons de matière
  function noise(dur, freq, q, gain, type = "bandpass") {
    const c = ensure();
    if (!c) return;
    const n = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, n, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(gain, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start();
  }

  function tone(freq, dur, gain, type = "sine", slide = 0) {
    const c = ensure();
    if (!c) return;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, c.currentTime);
    if (slide) o.frequency.exponentialRampToValueAtTime(
      Math.max(30, freq + slide), c.currentTime + dur);
    g.gain.setValueAtTime(gain, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    o.connect(g); g.connect(master);
    o.start(); o.stop(c.currentTime + dur);
  }

  // Timbre par famille de matériau : la pierre claque, la terre étouffe,
  // le bois résonne, le verre tinte.
  function familyOf(id) {
    const B = Blocks.B;
    const v = Blocks.VARIANT_OF[id];
    const base = v ? v.base : id;
    if (Blocks.isGlassy(base)) return "verre";
    switch (base) {
      case B.GRASS: case B.LEAVES: return "herbe";
      case B.DIRT: case B.SAND: case B.GRAVEL: return "terre";
      case B.WOOD: case B.PLANK: return "bois";
      case B.CHEST: case B.TORCH: return "bois";
      default: return "pierre";
    }
  }

  const TIMBRE = {
    pierre: { f: 720, q: 1.2, d: 0.16 },
    terre:  { f: 300, q: 0.8, d: 0.13 },
    bois:   { f: 480, q: 2.5, d: 0.15 },
    herbe:  { f: 1500, q: 0.7, d: 0.10 },
    verre:  { f: 2600, q: 6, d: 0.22 }
  };

  function breakBlock(id) {
    const t = TIMBRE[familyOf(id)];
    noise(t.d, t.f, t.q, 0.5);
    if (familyOf(id) === "verre") tone(3100, 0.18, 0.12, "triangle", -900);
  }

  function placeBlock(id) {
    const t = TIMBRE[familyOf(id)];
    noise(t.d * 0.6, t.f * 0.8, t.q, 0.32);
  }

  function step(id) {
    const t = TIMBRE[familyOf(id)];
    noise(0.055, t.f * 0.7 * (0.9 + Math.random() * 0.2), 1, 0.14);
  }

  const jump = () => noise(0.09, 400, 1, 0.16);
  const land = () => { noise(0.13, 220, 1, 0.28); };
  const craft = () => { tone(520, 0.09, 0.14, "square"); 
                        setTimeout(() => tone(780, 0.12, 0.12, "square"), 80); };
  const pick = () => tone(900, 0.05, 0.08, "sine");
  const open = () => { tone(300, 0.12, 0.12, "sine", 180); };
  const fail = () => tone(180, 0.15, 0.13, "sawtooth", -60);

  function setEnabled(on) {
    enabled = on;
    if (master) master.gain.value = on ? 0.35 : 0;
    if (on) resume();
  }
  const isEnabled = () => enabled;

  return { resume, breakBlock, placeBlock, step, jump, land, craft, pick,
           open, fail, setEnabled, isEnabled, familyOf };
})();
