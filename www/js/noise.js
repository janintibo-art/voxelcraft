// Bruit de Perlin 2D seedé + octaves (génération procédurale déterministe)
const Noise = (() => {
  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const perm = new Uint8Array(512);

  function init(seed) {
    const rnd = mulberry32(seed);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [p[i], p[j]] = [p[j], p[i]];
    }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  }

  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  const lerp = (a, b, t) => a + t * (b - a);

  function grad(h, x, y) {
    switch (h & 3) {
      case 0: return  x + y;
      case 1: return -x + y;
      case 2: return  x - y;
      default: return -x - y;
    }
  }

  // --- Perlin 3D : creusement des cavités et répartition des filons --------
  function grad3(h, x, y, z) {
    switch (h & 11) {
      case 0: case 8:  return  x + y;
      case 1: case 9:  return -x + y;
      case 2: case 10: return  x - y;
      case 3: case 11: return -x - y;
      case 4: return  x + z;
      case 5: return -x + z;
      case 6: return  x - z;
      case 7: return -x - z;
      default: return 0;
    }
  }

  function noise3(x, y, z) {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
    x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
    const u = fade(x), v = fade(y), w = fade(z);
    const A = perm[X] + Y, AA = perm[A & 255] + Z, AB = perm[(A + 1) & 255] + Z;
    const Bb = perm[(X + 1) & 255] + Y, BA = perm[Bb & 255] + Z, BB = perm[(Bb + 1) & 255] + Z;
    return lerp(
      lerp(lerp(grad3(perm[AA & 255], x, y, z),
                grad3(perm[BA & 255], x - 1, y, z), u),
           lerp(grad3(perm[AB & 255], x, y - 1, z),
                grad3(perm[BB & 255], x - 1, y - 1, z), u), v),
      lerp(lerp(grad3(perm[(AA + 1) & 255], x, y, z - 1),
                grad3(perm[(BA + 1) & 255], x - 1, y, z - 1), u),
           lerp(grad3(perm[(AB + 1) & 255], x, y - 1, z - 1),
                grad3(perm[(BB + 1) & 255], x - 1, y - 1, z - 1), u), v),
      w);
  }

  function fbm3(x, y, z, octaves = 3) {
    let amp = 1, freq = 1, sum = 0, norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += amp * noise3(x * freq, y * freq, z * freq);
      norm += amp;
      amp *= 0.5; freq *= 2;
    }
    return sum / norm;
  }

  // Valeur déterministe en [0,1) pour une position 3D
  function hash3(x, y, z) {
    let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function noise2(x, y) {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255;
    x -= Math.floor(x); y -= Math.floor(y);
    const u = fade(x), v = fade(y);
    const a = perm[X] + Y, b = perm[X + 1] + Y;
    return lerp(
      lerp(grad(perm[a], x, y),     grad(perm[b], x - 1, y),     u),
      lerp(grad(perm[a + 1], x, y - 1), grad(perm[b + 1], x - 1, y - 1), u),
      v
    ); // ~[-1, 1]
  }

  // Somme d'octaves, renvoie ~[-1, 1]
  function fbm(x, y, octaves = 4, lacunarity = 2, gain = 0.5) {
    let amp = 1, freq = 1, sum = 0, norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += amp * noise2(x * freq, y * freq);
      norm += amp;
      amp *= gain; freq *= lacunarity;
    }
    return sum / norm;
  }

  // Hash déterministe 2D -> [0,1) (placement des arbres)
  function hash2(x, y) {
    let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  return { init, noise2, fbm, hash2, noise3, fbm3, hash3 };
})();
