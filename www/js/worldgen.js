// Génération procédurale PURE : blockAt(x,y,z) est déterministe.
// Avantage : un chunk voisin non chargé peut quand même être interrogé
// (indispensable pour le culling des faces en bordure de chunk).
const WorldGen = (() => {
  const { B } = Blocks;
  const SEA = 20;         // niveau de la mer
  const MAX_H = 64;

  const hCache = new Map(); // cache des hauteurs (colonne x,z)

  function init(seed) {
    Noise.init(seed);
    hCache.clear();
  }

  function heightAt(x, z) {
    const k = x + "," + z;
    let h = hCache.get(k);
    if (h !== undefined) return h;
    const n = Noise.fbm(x / 90, z / 90, 4);          // relief large
    const d = Noise.fbm(x / 22 + 100, z / 22 + 100, 2); // détail
    h = Math.floor(24 + n * 14 + d * 3);
    if (h < 2) h = 2; if (h > MAX_H - 10) h = MAX_H - 10;
    if (hCache.size > 60000) hCache.clear();
    hCache.set(k, h);
    return h;
  }

  // Un arbre pousse-t-il en (x,z) ?
  function treeAt(x, z) {
    if (Noise.hash2(x, z) >= 0.012) return false;
    const h = heightAt(x, z);
    return h > SEA + 1; // pas d'arbre dans l'eau / sur le sable
  }

  function blockAt(x, y, z) {
    if (y < 0) return B.STONE;
    if (y >= MAX_H) return B.AIR;

    const h = heightAt(x, z);

    // Terrain
    if (y <= h) {
      if (y === h) return h <= SEA + 1 ? B.SAND : B.GRASS;
      if (y >= h - 3) return h <= SEA + 1 ? B.SAND : B.DIRT;
      return B.STONE;
    }

    // Eau
    if (y <= SEA) return B.WATER;

    // Arbres (tronc + feuillage), vérifiés dans un voisinage de 2 blocs
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        const tx = x + dx, tz = z + dz;
        if (!treeAt(tx, tz)) continue;
        const th = heightAt(tx, tz);
        // Tronc (uniquement sur la colonne de l'arbre)
        if (dx === 0 && dz === 0 && y > th && y <= th + 4) return B.WOOD;
        // Feuillage : couches th+3..th+5
        const ly = y - (th + 3);
        if (ly >= 0 && ly <= 2) {
          const r = ly === 2 ? 1 : 2;                 // couronne plus étroite en haut
          if (Math.abs(dx) <= r && Math.abs(dz) <= r) {
            if (dx === 0 && dz === 0 && ly < 2) continue; // tronc à la place
            // coins arrondis
            if (Math.abs(dx) === 2 && Math.abs(dz) === 2 && Noise.hash2(tx * 7 + dx, tz * 7 + dz) < 0.5) continue;
            return B.LEAVES;
          }
        }
      }
    }

    return B.AIR;
  }

  return { init, blockAt, heightAt, SEA, MAX_H };
})();
