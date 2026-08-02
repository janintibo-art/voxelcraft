// Types de blocs + atlas de textures pixel-art généré par code (aucun asset).
const Blocks = (() => {
  const B = {
    AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, SAND: 4, WOOD: 5,
    LEAVES: 6, WATER: 7, PLANK: 8, COBBLE: 9, BRICK: 10, GLASS: 11
  };

  const NAMES = {
    [B.GRASS]: "Herbe", [B.DIRT]: "Terre", [B.STONE]: "Pierre", [B.SAND]: "Sable",
    [B.WOOD]: "Bois", [B.LEAVES]: "Feuilles", [B.WATER]: "Eau", [B.PLANK]: "Planches",
    [B.COBBLE]: "Pierre taillée", [B.BRICK]: "Briques", [B.GLASS]: "Verre"
  };

  // Emplacements dans l'atlas 8x8. L'index EST le préfixe du nom de fichier
  // dans www/assets/textures/ (ex. 04_cobblestone.png -> tuile 4).
  const T = {
    GRASS_TOP: 0, GRASS_SIDE: 1, DIRT: 2, STONE: 3,
    COBBLE: 4, SAND: 5, WOOD_SIDE: 6, WOOD_TOP: 7,
    LEAVES: 8, WATER: 9, PLANK: 10, BRICK: 11,
    GLASS: 12, GRAVEL: 13, COAL: 14, IRON: 15,
    GOLD: 16, DIAMOND: 17, BEDROCK: 18, SNOW: 19,
    CRAFT_TOP: 20, CRAFT_SIDE: 21, FURNACE_FRONT: 22, FURNACE_SIDE: 23
  };

  // Pour chaque bloc : [tuile dessus, tuile côté, tuile dessous]
  const FACES = {
    [B.GRASS]:  [T.GRASS_TOP, T.GRASS_SIDE, T.DIRT],
    [B.DIRT]:   [T.DIRT, T.DIRT, T.DIRT],
    [B.STONE]:  [T.STONE, T.STONE, T.STONE],
    [B.SAND]:   [T.SAND, T.SAND, T.SAND],
    [B.WOOD]:   [T.WOOD_TOP, T.WOOD_SIDE, T.WOOD_TOP],
    [B.LEAVES]: [T.LEAVES, T.LEAVES, T.LEAVES],
    [B.WATER]:  [T.WATER, T.WATER, T.WATER],
    [B.PLANK]:  [T.PLANK, T.PLANK, T.PLANK],
    [B.COBBLE]: [T.COBBLE, T.COBBLE, T.COBBLE],
    [B.BRICK]:  [T.BRICK, T.BRICK, T.BRICK],
    [B.GLASS]:  [T.GLASS, T.GLASS, T.GLASS]
  };

  const isSolid  = id => id !== B.AIR && id !== B.WATER;          // bloque le joueur
  const isOpaque = id => id !== B.AIR && id !== B.WATER && id !== B.GLASS;
  const isLiquid = id => id === B.WATER;

  // Ce que donne un bloc quand on le casse
  const DROPS = { [B.GRASS]: B.DIRT, [B.STONE]: B.COBBLE };
  const dropOf = id => DROPS[id] ?? id;

  const ATLAS = 8;      // grille 8x8
  const TILE = 16;      // taille des tuiles dessinées par code
  const OUT = 32;       // taille des tuiles dans l'atlas final (images fournies)

  function uvRect(tile) {
    const col = tile % ATLAS, row = Math.floor(tile / ATLAS);
    const s = 1 / ATLAS, e = 0.0015;
    return {
      u0: col * s + e,       v0: 1 - (row + 1) * s + e,
      u1: (col + 1) * s - e, v1: 1 - row * s - e
    };
  }

  // --- Dessin des textures --------------------------------------------------
  const rngFor = seed => { let s = (seed * 2654435761) >>> 0;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };

  const painters = {
    [T.GRASS_TOP]: (p, r) => {
      const pal = ["#5da72f", "#569c2a", "#67b436", "#4e8f25", "#72bf40"];
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++)
        p(x, y, pal[(r() * pal.length) | 0]);
    },
    [T.DIRT]: (p, r) => {
      const pal = ["#79553a", "#6f4c33", "#835d40", "#5f4029", "#8b6647"];
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++)
        p(x, y, pal[(r() * pal.length) | 0]);
      for (let i = 0; i < 6; i++) {              // gros grains
        const gx = (r() * 15) | 0, gy = (r() * 15) | 0, c = r() < 0.5 ? "#553921" : "#95704b";
        p(gx, gy, c); p(gx + 1, gy, c); p(gx, gy + 1, c);
      }
    },
    [T.GRASS_SIDE]: (p, r) => {
      painters[T.DIRT](p, r);
      const pal = ["#5da72f", "#569c2a", "#67b436", "#4e8f25"];
      for (let x = 0; x < 16; x++) {
        const h = 3 + ((r() * 3) | 0);
        for (let y = 0; y < h; y++) p(x, y, pal[(r() * pal.length) | 0]);
        if (r() < 0.5) p(x, h, "#4e8f25");
      }
      for (let x = 0; x < 16; x++) p(x, 0, "#4c8f24");
    },
    [T.STONE]: (p, r) => {
      const pal = ["#8a8a8a", "#7e7e7e", "#949494", "#737373", "#9d9d9d"];
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++)
        p(x, y, pal[(r() * pal.length) | 0]);
      for (let i = 0; i < 3; i++) {              // veines sombres
        let vx = (r() * 16) | 0, vy = (r() * 16) | 0;
        for (let k = 0; k < 7; k++) {
          p(vx & 15, vy & 15, "#666666");
          vx += (r() * 3 | 0) - 1; vy += 1;
        }
      }
    },
    [T.COBBLE]: (p, r) => {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) p(x, y, "#5d5d5d");
      // galets sur une grille irrégulière
      const cells = [[0,0,7,5],[8,0,7,5],[0,6,4,4],[5,6,10,4],[0,11,9,4],[10,11,5,4]];
      for (const [cx, cy, cw, ch] of cells) {
        const base = ["#8d8d8d", "#828282", "#979797"][(r() * 3) | 0];
        for (let y = cy; y < cy + ch && y < 16; y++)
          for (let x = cx; x < cx + cw && x < 16; x++) {
            const edge = (x === cx || y === cy || x === cx + cw - 1 || y === cy + ch - 1);
            p(x, y, edge ? "#6e6e6e" : (r() < 0.25 ? "#767676" : base));
          }
      }
    },
    [T.SAND]: (p, r) => {
      const pal = ["#ded1a0", "#d6c894", "#e7dcaf", "#cbbd88"];
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++)
        p(x, y, pal[(r() * pal.length) | 0]);
      for (let i = 0; i < 14; i++) p((r() * 16) | 0, (r() * 16) | 0, "#bdae7a");
    },
    [T.WOOD_SIDE]: (p, r) => {
      for (let x = 0; x < 16; x++) {
        const tone = ["#6b4f2a", "#5e4423", "#775931", "#664a27"][(r() * 4) | 0];
        for (let y = 0; y < 16; y++) p(x, y, r() < 0.15 ? "#4e3719" : tone);
      }
      for (let x of [3, 9, 13]) for (let y = 0; y < 16; y++)
        if (r() < 0.8) p(x, y, "#4a3418");
      for (let x = 0; x < 16; x++) { p(x, 0, "#57401f"); p(x, 15, "#57401f"); }
    },
    [T.WOOD_TOP]: (p, r) => {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const d = Math.hypot(x - 7.5, y - 7.5);
        const ring = Math.floor(d / 1.8) % 2;
        p(x, y, ring ? (r() < 0.3 ? "#96784e" : "#a8895c") : (r() < 0.3 ? "#8a6c44" : "#93764c"));
      }
      for (let y = 6; y <= 9; y++) for (let x = 6; x <= 9; x++) p(x, y, "#7d6039");
    },
    [T.LEAVES]: (p, r) => {
      const pal = ["#3a7d29", "#347123", "#438c2f", "#2c6420", "#4b9836"];
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++)
        p(x, y, pal[(r() * pal.length) | 0]);
      for (let i = 0; i < 18; i++) {            // trous / ombres
        const hx = (r() * 16) | 0, hy = (r() * 16) | 0;
        p(hx, hy, "#22521a"); if (r() < 0.5) p(hx + 1, hy, "#22521a");
      }
    },
    [T.WATER]: (p, r) => {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const w = Math.sin((x + y * 0.6) * 0.8) + Math.sin(y * 1.3);
        p(x, y, w > 0.9 ? "#4f86e8" : w > 0 ? "#3f72d6" : "#3463c4");
      }
    },
    [T.PLANK]: (p, r) => {
      for (let y = 0; y < 16; y++) {
        const band = Math.floor(y / 4);
        const tone = ["#b18a52", "#a87f49", "#bb9459", "#ad8550"][band];
        for (let x = 0; x < 16; x++) p(x, y, r() < 0.18 ? "#9a7440" : tone);
      }
      for (let y of [3, 7, 11, 15]) for (let x = 0; x < 16; x++) p(x, y, "#7d5d33");
      for (const [bx, by] of [[5, 0], [11, 4], [2, 8], [9, 12]])
        for (let y = by; y < by + 3; y++) p(bx, y, "#8e6b3a");
    },
    [T.BRICK]: (p, r) => {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) p(x, y, "#c9c0b4");
      for (let row = 0; row < 4; row++) {
        const off = row % 2 ? 4 : 0;
        for (let b = -1; b < 3; b++) {
          const bx = off + b * 8, by = row * 4;
          for (let y = by; y < by + 3; y++)
            for (let x = bx; x < bx + 7; x++)
              if (x >= 0 && x < 16) p(x, y, r() < 0.2 ? "#8e4034" : "#9c4a3a");
        }
      }
    },
    [T.GLASS]: (p, r) => {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) p(x, y, "#a9cfe8");
      for (let x = 0; x < 16; x++) { p(x, 0, "#e6f4ff"); p(x, 15, "#dfeeff"); }
      for (let y = 0; y < 16; y++) { p(0, y, "#e6f4ff"); p(15, y, "#dfeeff"); }
      for (let k = 0; k < 9; k++) { p(3 + k, 12 - k, "#f2fbff"); p(4 + k, 12 - k, "#d6ebfa"); }
    }
  };

  let atlasCanvas = null;

  // L'atlas final fait ATLAS*OUT pixels. On peint d'abord les textures
  // générées par code (agrandies au plus proche voisin), puis on superpose
  // www/assets/atlas.png s'il a été chargé : chaque tuile fournie recouvre
  // la tuile procédurale, les emplacements laissés transparents la conservent.
  function buildAtlasCanvas() {
    if (atlasCanvas) return atlasCanvas;

    const small = document.createElement("canvas");
    small.width = small.height = ATLAS * TILE;
    const sctx = small.getContext("2d");
    sctx.fillStyle = "#808080";
    sctx.fillRect(0, 0, small.width, small.height);
    for (const [tile, paint] of Object.entries(painters)) {
      const t = +tile, ox = (t % ATLAS) * TILE, oy = Math.floor(t / ATLAS) * TILE;
      const put = (x, y, col) => {
        if (x < 0 || x >= TILE || y < 0 || y >= TILE) return;
        sctx.fillStyle = col; sctx.fillRect(ox + x, oy + y, 1, 1);
      };
      paint(put, rngFor(t + 1));
    }

    const c = document.createElement("canvas");
    c.width = c.height = ATLAS * OUT;
    const ctx = c.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(small, 0, 0, c.width, c.height);

    const img = window.__atlasImage;
    if (img && img.width) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, 0, 0, c.width, c.height);
    }

    atlasCanvas = c;
    return c;
  }

  const tilePixels = () => ATLAS * OUT;

  // Texture Babylon. IMPORTANT : update(true) => inversion verticale,
  // cohérente avec uvRect (sinon les UV tombent sur les cases vides).
  function createAtlasTexture(scene) {
    const size = tilePixels();
    const tex = new BABYLON.DynamicTexture("atlas", { width: size, height: size },
      scene, false, BABYLON.Texture.NEAREST_SAMPLINGMODE);
    tex.getContext().drawImage(buildAtlasCanvas(), 0, 0);
    tex.update(true);
    tex.wrapU = tex.wrapV = BABYLON.Texture.CLAMP_ADDRESSMODE;
    return tex;
  }

  // Icône d'un bloc pour l'interface (data URL, agrandie x3)
  const iconCache = {};
  function iconFor(blockId) {
    if (iconCache[blockId]) return iconCache[blockId];
    const tile = FACES[blockId][1];
    const src = buildAtlasCanvas();
    const c = document.createElement("canvas");
    c.width = c.height = 48;
    const ctx = c.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    const col = tile % ATLAS, row = Math.floor(tile / ATLAS);
    ctx.drawImage(src, col * OUT, row * OUT, OUT, OUT, 0, 0, 48, 48);
    return (iconCache[blockId] = c.toDataURL());
  }

  // Couleur moyenne d'un bloc, prélevée dans l'atlas (particules de casse)
  const avgCache = {};
  function averageColor(blockId) {
    if (avgCache[blockId]) return avgCache[blockId];
    const tile = FACES[blockId] ? FACES[blockId][1] : 0;
    const src = buildAtlasCanvas();
    const c = document.createElement("canvas");
    c.width = c.height = 1;
    const ctx = c.getContext("2d");
    const col = tile % ATLAS, row = Math.floor(tile / ATLAS);
    ctx.drawImage(src, col * OUT, row * OUT, OUT, OUT, 0, 0, 1, 1);
    const p = ctx.getImageData(0, 0, 1, 1).data;
    return (avgCache[blockId] = { r: p[0] / 255, g: p[1] / 255, b: p[2] / 255 });
  }

  // Rectangle UV des 6 faces d'un cube, pour le bloc tenu en main
  function boxFaceUV(blockId) {
    const t = FACES[blockId];
    const side = uvRect(t[1]), top = uvRect(t[0]), bot = uvRect(t[2]);
    const v4 = r => new BABYLON.Vector4(r.u0, r.v0, r.u1, r.v1);
    // ordre Babylon : arrière, avant, droite, gauche, dessus, dessous
    return [v4(side), v4(side), v4(side), v4(side), v4(top), v4(bot)];
  }

  return { B, T, NAMES, FACES, isSolid, isOpaque, isLiquid, dropOf,
           uvRect, createAtlasTexture, iconFor, averageColor, boxFaceUV };
})();
