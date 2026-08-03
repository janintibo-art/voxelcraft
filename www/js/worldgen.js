// Génération procédurale PURE : blockAt(x,y,z) est déterministe et sans état.
// Un chunk voisin non chargé peut donc être interrogé, ce dont le mesher a
// besoin pour masquer les faces en bordure.
const WorldGen = (() => {
  const { B } = Blocks;
  const SEA = 20;          // niveau de la mer
  const MAX_H = 64;
  const BEDROCK = 2;       // épaisseur de la roche indestructible

  const hCache = new Map();

  function init(seed) {
    Noise.init(seed);
    hCache.clear();
  }

  // Clé entière : concaténer des chaînes pour indexer un cache appelé des
  // dizaines de milliers de fois par chunk coûte plus que le calcul évité.
  const colKey = (x, z) => (x + 32768) * 65536 + (z + 32768);

  function heightAt(x, z) {
    const k = colKey(x, z);
    let h = hCache.get(k);
    if (h !== undefined) return h;
    const n = Noise.fbm(x / 90, z / 90, 4);
    const d = Noise.fbm(x / 22 + 100, z / 22 + 100, 2);
    h = Math.floor(24 + n * 14 + d * 3);
    if (h < 4) h = 4;
    if (h > MAX_H - 10) h = MAX_H - 10;
    if (hCache.size > 60000) hCache.clear();
    hCache.set(k, h);
    return h;
  }

  function treeAt(x, z) {
    if (Noise.hash2(x, z) >= 0.012) return false;
    return heightAt(x, z) > SEA + 1;
  }

  // --- Sous-sol ------------------------------------------------------------

  // Cavités : deux champs de bruit dont on ne creuse que l'intersection des
  // zones proches de zéro. Cela donne des galeries allongées plutôt que des
  // bulles, et elles se rejoignent naturellement en réseau.
  function isCave(x, y, z, h) {
    if (y <= BEDROCK + 1 || y > MAX_H - 6) return false;
    const a = Noise.fbm3(x / 34, y / 20, z / 34, 2);
    const b = Noise.fbm3(x / 34 + 50, y / 20 + 50, z / 34 + 50, 2);
    // Le seuil se resserre près de la surface : moins de trous béants
    const depth = Math.min(1, ((h === undefined ? heightAt(x, z) : h) - y) / 12);
    const t = 0.055 * depth;
    return (a * a + b * b) < t * t * 4;
  }

  // Filons : poches compactes, chaque minerai à sa profondeur de prédilection
  // Seuils calibrés sur la distribution réelle du bruit : environ 1,5 % de
  // charbon, 0,4 % de fer, 0,08 % d'or et 0,04 % de diamant sous terre.
  const ORES = [
    { id: B.COAL,    scale: 11, thr: 0.576, min: 6, max: 52 },
    { id: B.IRON,    scale: 9,  thr: 0.645, min: 4, max: 38 },
    { id: B.GOLD,    scale: 7,  thr: 0.723, min: 3, max: 22 },
    { id: B.DIAMOND, scale: 6,  thr: 0.766, min: 3, max: 14 }
  ];

  function oreAt(x, y, z) {
    for (let i = ORES.length - 1; i >= 0; i--) {   // le plus rare d'abord
      const o = ORES[i];
      if (y < o.min || y > o.max) continue;
      const v = Noise.noise3((x + i * 90) / o.scale,
                             (y + i * 90) / o.scale,
                             (z + i * 90) / o.scale);
      if (v > o.thr) return o.id;
    }
    return 0;
  }

  // Poches de gravier dans la pierre
  function gravelAt(x, y, z) {
    if (y > 40) return false;
    return Noise.noise3(x / 13 + 300, y / 13 + 300, z / 13 + 300) > 0.55;
  }

  // --- Coffres -------------------------------------------------------------
  // Un coffre repose au sol d'une cavité, sous un plafond dégagé. La position
  // est déterminée par un tirage stable : le même monde donne les mêmes coffres.
  function chestAt(x, y, z) {
    if (y <= BEDROCK + 1 || y > 46) return false;
    if (Noise.hash3(x, y, z) >= 0.0012) return false;
    if (!isCave(x, y, z)) return false;          // dans le vide
    if (isCave(x, y - 1, z)) return false;       // posé sur du solide
    if (!isCave(x, y + 1, z)) return false;      // avec de la place au-dessus
    return true;
  }

  function blockAt(x, y, z) {
    if (y < 0) return B.BEDROCK;
    if (y >= MAX_H) return B.AIR;
    if (y <= BEDROCK) return B.BEDROCK;

    const h = heightAt(x, z);

    if (y <= h) {
      // Creusement des cavités (jamais la surface immergée, pour ne pas vider
      // les océans par en dessous)
      if (isCave(x, y, z, h) && !(h <= SEA && y >= h - 2)) {
        if (chestAt(x, y, z)) return B.CHEST;
        return B.AIR;
      }
      if (y === h) return h <= SEA + 1 ? B.SAND : B.GRASS;
      if (y >= h - 3) return h <= SEA + 1 ? B.SAND : B.DIRT;
      const ore = oreAt(x, y, z);
      if (ore) return ore;
      if (gravelAt(x, y, z)) return B.GRAVEL;
      return B.STONE;
    }

    if (y <= SEA) return B.WATER;

    // Arbres
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        const tx = x + dx, tz = z + dz;
        if (!treeAt(tx, tz)) continue;
        const th = heightAt(tx, tz);
        if (dx === 0 && dz === 0 && y > th && y <= th + 4) return B.WOOD;
        const ly = y - (th + 3);
        if (ly >= 0 && ly <= 2) {
          const r = ly === 2 ? 1 : 2;
          if (Math.abs(dx) <= r && Math.abs(dz) <= r) {
            if (dx === 0 && dz === 0 && ly < 2) continue;
            if (Math.abs(dx) === 2 && Math.abs(dz) === 2 &&
                Noise.hash2(tx * 7 + dx, tz * 7 + dz) < 0.5) continue;
            return B.LEAVES;
          }
        }
      }
    }

    return B.AIR;
  }

  return { init, blockAt, heightAt, isCave, oreAt, chestAt, SEA, MAX_H, BEDROCK };
})();
