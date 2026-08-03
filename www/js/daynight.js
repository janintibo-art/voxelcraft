// Cycle jour/nuit.
//
// L'éclairage des blocs est cuit dans le maillage : le faire varier par chunk
// obligerait à tout reconstruire à chaque instant. On agit donc sur la lumière
// globale de la scène et sur les teintes du ciel. Les zones éclairées aux
// torches conservent leur avance sur les autres, le contraste est préservé.
const DayNight = (() => {
  const PERIOD = 900;          // durée d'un cycle complet, en secondes
  const DAWN = 0.22, DAY = 0.30, DUSK = 0.72, NIGHT = 0.80;

  let t = 0.32;                // 0 = minuit, 0.5 = midi
  let running = true;
  let scene = null, light = null, skyMat = null, cloudMat = null;
  let baseSky = null;

  // Teintes traversées au fil de la journée
  const NIGHT_TINT = new BABYLON.Color3(0.16, 0.20, 0.36);
  const DAWN_TINT  = new BABYLON.Color3(0.95, 0.62, 0.42);
  const DAY_TINT   = new BABYLON.Color3(1, 1, 1);

  const NIGHT_LIGHT = 0.34;    // en deçà, on ne voit plus rien du tout
  const DAY_LIGHT = 1;

  function init(_scene, _light, _skyMat, _cloudMat, skyColor) {
    scene = _scene; light = _light; skyMat = _skyMat; cloudMat = _cloudMat;
    baseSky = skyColor.clone();
    apply();
  }

  const lerp = (a, b, k) => a + (b - a) * k;
  const smooth = k => k * k * (3 - 2 * k);

  function mix(c1, c2, k) {
    return new BABYLON.Color3(lerp(c1.r, c2.r, k), lerp(c1.g, c2.g, k),
                              lerp(c1.b, c2.b, k));
  }

  // Teinte et intensité pour l'heure courante
  function sample(time) {
    let tint, level;
    if (time < DAWN) { tint = NIGHT_TINT; level = NIGHT_LIGHT; }
    else if (time < DAY) {                       // lever du soleil
      const k = smooth((time - DAWN) / (DAY - DAWN));
      tint = k < 0.5 ? mix(NIGHT_TINT, DAWN_TINT, k * 2)
                     : mix(DAWN_TINT, DAY_TINT, (k - 0.5) * 2);
      level = lerp(NIGHT_LIGHT, DAY_LIGHT, k);
    }
    else if (time < DUSK) { tint = DAY_TINT; level = DAY_LIGHT; }
    else if (time < NIGHT) {                     // coucher
      const k = smooth((time - DUSK) / (NIGHT - DUSK));
      tint = k < 0.5 ? mix(DAY_TINT, DAWN_TINT, k * 2)
                     : mix(DAWN_TINT, NIGHT_TINT, (k - 0.5) * 2);
      level = lerp(DAY_LIGHT, NIGHT_LIGHT, k);
    }
    else { tint = NIGHT_TINT; level = NIGHT_LIGHT; }
    return { tint, level };
  }

  function apply() {
    if (!scene) return;
    const { tint, level } = sample(t);
    light.intensity = level;

    const sky = new BABYLON.Color3(baseSky.r * tint.r, baseSky.g * tint.g,
                                   baseSky.b * tint.b);
    scene.clearColor = new BABYLON.Color4(sky.r, sky.g, sky.b, 1);
    scene.fogColor = sky;
    if (skyMat) skyMat.emissiveColor = tint.clone();
    if (cloudMat) cloudMat.emissiveColor =
      new BABYLON.Color3(tint.r * 0.95, tint.g * 0.95, tint.b);
  }

  function update(dt) {
    if (!running) return;
    t = (t + dt / PERIOD) % 1;
    apply();
  }

  function setTime(v) { t = ((v % 1) + 1) % 1; apply(); }
  function setRunning(on) { running = on; }

  // Heure lisible : 0 = minuit, 0,5 = midi
  function clock() {
    const h = Math.floor(t * 24), m = Math.floor((t * 24 - h) * 60);
    return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0");
  }

  const isNight = () => t < DAWN || t >= NIGHT;

  return { init, update, setTime, setRunning, clock, isNight, sample,
           get time() { return t; }, get running() { return running; } };
})();
