// Types de blocs + atlas de textures pixel-art généré par code (aucun asset).
const Blocks = (() => {
  const B = {
    AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, SAND: 4, WOOD: 5,
    LEAVES: 6, WATER: 7, PLANK: 8, COBBLE: 9, BRICK: 10, GLASS: 11,
    // Blocs de forme : demi-hauteur, marches orientées, poteau, coffre
    SLAB_STONE: 12, SLAB_WOOD: 13,
    STAIRS_STONE_N: 14, STAIRS_STONE_E: 15, STAIRS_STONE_S: 16, STAIRS_STONE_W: 17,
    STAIRS_WOOD_N: 18, STAIRS_WOOD_E: 19, STAIRS_WOOD_S: 20, STAIRS_WOOD_W: 21,
    FENCE: 22, CHEST: 23,
    // Souterrain
    COAL: 24, IRON: 25, GOLD: 26, DIAMOND: 27, GRAVEL: 28, BEDROCK: 29,
    TORCH: 30
  };

  // Familles d'escaliers, dans l'ordre nord, est, sud, ouest
  const STAIR_SETS = {
    stone: [B.STAIRS_STONE_N, B.STAIRS_STONE_E, B.STAIRS_STONE_S, B.STAIRS_STONE_W],
    wood:  [B.STAIRS_WOOD_N, B.STAIRS_WOOD_E, B.STAIRS_WOOD_S, B.STAIRS_WOOD_W]
  };

  const NAMES = {
    [B.GRASS]: "Herbe", [B.DIRT]: "Terre", [B.STONE]: "Pierre", [B.SAND]: "Sable",
    [B.WOOD]: "Bois", [B.LEAVES]: "Feuilles", [B.WATER]: "Eau", [B.PLANK]: "Planches",
    [B.COBBLE]: "Pierre taillée", [B.BRICK]: "Briques", [B.GLASS]: "Verre",
    [B.SLAB_STONE]: "Dalle de pierre", [B.SLAB_WOOD]: "Dalle de bois",
    [B.FENCE]: "Poteau", [B.CHEST]: "Coffre",
    [B.COAL]: "Charbon", [B.IRON]: "Fer", [B.GOLD]: "Or", [B.DIAMOND]: "Diamant",
    [B.GRAVEL]: "Gravier", [B.BEDROCK]: "Socle", [B.TORCH]: "Torche"
  };
  for (const [mat, ids] of Object.entries(STAIR_SETS))
    for (const id of ids)
      NAMES[id] = mat === "stone" ? "Escalier de pierre" : "Escalier de bois";

  // Emplacements dans l'atlas 8x8. L'index EST le préfixe du nom de fichier
  // dans www/assets/textures/ (ex. 04_cobblestone.png -> tuile 4).
  const T = {
    GRASS_TOP: 0, GRASS_SIDE: 1, DIRT: 2, STONE: 3,
    COBBLE: 4, SAND: 5, WOOD_SIDE: 6, WOOD_TOP: 7,
    LEAVES: 8, WATER: 9, PLANK: 10, BRICK: 11,
    GLASS: 12, GRAVEL: 13, COAL: 14, IRON: 15,
    GOLD: 16, DIAMOND: 17, BEDROCK: 18, SNOW: 19,
    CHEST_TOP: 20, CHEST_SIDE: 21, CHEST_FRONT: 22, TORCH: 23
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
    [B.GLASS]:  [T.GLASS, T.GLASS, T.GLASS],
    [B.SLAB_STONE]: [T.STONE, T.STONE, T.STONE],
    [B.SLAB_WOOD]:  [T.PLANK, T.PLANK, T.PLANK],
    [B.FENCE]:  [T.PLANK, T.PLANK, T.PLANK],
    [B.CHEST]:  [T.CHEST_TOP, T.CHEST_SIDE, T.CHEST_TOP],
    [B.COAL]:    [T.COAL, T.COAL, T.COAL],
    [B.IRON]:    [T.IRON, T.IRON, T.IRON],
    [B.GOLD]:    [T.GOLD, T.GOLD, T.GOLD],
    [B.DIAMOND]: [T.DIAMOND, T.DIAMOND, T.DIAMOND],
    [B.GRAVEL]:  [T.GRAVEL, T.GRAVEL, T.GRAVEL],
    [B.TORCH]:   [T.TORCH, T.TORCH, T.TORCH],
    [B.BEDROCK]: [T.BEDROCK, T.BEDROCK, T.BEDROCK]
  };
  for (const id of STAIR_SETS.stone) FACES[id] = [T.STONE, T.STONE, T.STONE];
  for (const id of STAIR_SETS.wood)  FACES[id] = [T.PLANK, T.PLANK, T.PLANK];

  const isSolid  = id => id !== B.AIR && id !== B.WATER && id !== B.TORCH;          // bloque le joueur
  // « Opaque » sert au masquage des faces voisines : une dalle ou un poteau
  // laisse voir derrière lui, il ne doit donc jamais masquer.
  const isOpaque = id => id !== B.AIR && id !== B.WATER && id !== B.GLASS &&
                         !SHAPES[id];
  const isLiquid = id => id === B.WATER;

  // Ce que donne un bloc quand on le casse
  const DROPS = { [B.GRASS]: B.DIRT, [B.STONE]: B.COBBLE };
  // Un escalier cassé revient toujours sous sa forme de référence : sans cela
  // l'inventaire se remplirait de quatre piles pour un même objet.
  for (const ids of Object.values(STAIR_SETS))
    for (const id of ids) DROPS[id] = ids[0];
  const dropOf = id => DROPS[id] ?? id;

  // Intensité émise par un bloc, sur l'échelle 0-15 de la propagation
  const LIGHT = { [B.TORCH]: 14 };
  const lightOf = id => LIGHT[id] || 0;

  // Le socle du monde ne se casse pas : sans lui on tomberait hors du monde
  const canBreak = id => id !== B.BEDROCK;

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
    [T.CHEST_TOP]: (p, r) => {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++)
        p(x, y, r() < 0.2 ? "#7a5424" : "#8b6129");
      for (let x = 0; x < 16; x++) { p(x, 0, "#5d3f19"); p(x, 15, "#5d3f19"); }
      for (let y = 0; y < 16; y++) { p(0, y, "#5d3f19"); p(15, y, "#5d3f19"); }
      for (let x = 2; x < 14; x++) p(x, 7, "#4a3213");
      for (let x = 6; x <= 9; x++) { p(x, 6, "#d8b24a"); p(x, 8, "#d8b24a"); }
    },
    [T.CHEST_SIDE]: (p, r) => {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++)
        p(x, y, r() < 0.2 ? "#7a5424" : "#8b6129");
      for (let x = 0; x < 16; x++) { p(x, 0, "#5d3f19"); p(x, 4, "#4a3213"); p(x, 15, "#5d3f19"); }
      for (let y = 0; y < 16; y++) { p(0, y, "#5d3f19"); p(15, y, "#5d3f19"); }
      for (let y = 5; y < 9; y++) for (let x = 6; x <= 9; x++)
        p(x, y, (x === 6 || x === 9 || y === 5 || y === 8) ? "#a8862f" : "#d8b24a");
      p(7, 7, "#3a2810"); p(8, 7, "#3a2810");
    },
    [T.CHEST_FRONT]: (p, r) => {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++)
        p(x, y, r() < 0.2 ? "#7a5424" : "#8b6129");
      for (let x = 0; x < 16; x++) { p(x, 0, "#5d3f19"); p(x, 15, "#5d3f19"); }
    },
    [T.TORCH]: (p, r) => {
      // La tuile entière est plaquée sur le bâtonnet : elle doit donc être
      // pleine, la flamme occupant le haut et le manche le reste.
      for (let y = 5; y < 16; y++) for (let x = 0; x < 16; x++)
        p(x, y, r() < 0.28 ? "#7d5a2c" : "#8b6633");
      for (let y = 5; y < 16; y++) { p(0, y, "#5c3f1c"); p(15, y, "#66471f"); }
      for (let y = 8; y < 16; y += 4) for (let x = 1; x < 15; x++) p(x, y, "#6b4a24");
      for (let y = 0; y < 5; y++) for (let x = 0; x < 16; x++)
        p(x, y, y < 2 ? "#fff3b0" : y < 4 ? "#ffd24a" : "#ff9c2a");
      for (let x = 0; x < 16; x += 5) { p(x, 1, "#ffd24a"); p(x + 2, 3, "#ffe58a"); }
      for (let x = 0; x < 16; x++) p(x, 5, "#e07a1e");
    },
    [T.GLASS]: (p, r) => {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) p(x, y, "#a9cfe8");
      for (let x = 0; x < 16; x++) { p(x, 0, "#e6f4ff"); p(x, 15, "#dfeeff"); }
      for (let y = 0; y < 16; y++) { p(0, y, "#e6f4ff"); p(15, y, "#dfeeff"); }
      for (let k = 0; k < 9; k++) { p(3 + k, 12 - k, "#f2fbff"); p(4 + k, 12 - k, "#d6ebfa"); }
    }
  };

  // Un peintre par teinte : aplat franc, grain discret, coins à peine
  // assombris pour que les arêtes restent lisibles une fois assemblées.
  function addTintPainters() {
    for (let i = 0; i < TINTS.length; i++) {
      const hex = TINTS[i][1];
      const rgb = [1, 3, 5].map(k => parseInt(hex.slice(k, k + 2), 16));
      const shade = f => "#" + rgb.map(v =>
        Math.max(0, Math.min(255, Math.round(v * f))).toString(16).padStart(2, "0")).join("");
      const base = shade(1), clair = shade(1.06), sombre = shade(0.93);
    painters[24 + i] = (p, r) => {
        for (let y = 0; y < 16; y++)
          for (let x = 0; x < 16; x++) {
            const n = r();
            p(x, y, n < 0.12 ? sombre : n > 0.9 ? clair : base);
          }
        for (let k = 0; k < 16; k++) { p(k, 15, sombre); p(15, k, sombre); }
      };
    }
  }


  let atlasCanvas = null;

  // L'atlas final fait ATLAS*OUT pixels. On peint d'abord les textures
  // générées par code (agrandies au plus proche voisin), puis on superpose
  // www/assets/atlas.png s'il a été chargé : chaque tuile fournie recouvre
  // la tuile procédurale, les emplacements laissés transparents la conservent.
  function buildAtlasCanvas() {
    if (atlasCanvas) return atlasCanvas;
    addTintPainters();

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

  // --- Formes ---------------------------------------------------------------
  // Un bloc est décrit par une liste de boîtes exprimées en fraction de bloc.
  // Absent de cette table = cube plein, cas de très loin le plus fréquent.
  const FULL = [[0, 0, 0, 1, 1, 1]];
  const SHAPES = {
    [B.SLAB_STONE]: [[0, 0, 0, 1, 0.5, 1]],
    [B.SLAB_WOOD]:  [[0, 0, 0, 1, 0.5, 1]],
    [B.FENCE]:      [[0.375, 0, 0.375, 0.625, 1, 0.625]],
    [B.CHEST]:      [[0.0625, 0, 0.0625, 0.9375, 0.875, 0.9375]],
    [B.TORCH]:      [[0.4375, 0, 0.4375, 0.5625, 0.625, 0.5625]]
  };
  // Marches : socle bas plein + marche haute contre la face indiquée
  const STAIR_TOP = {
    N: [0, 0.5, 0, 1, 1, 0.5],   // partie haute côté -Z
    E: [0.5, 0.5, 0, 1, 1, 1],   // côté +X
    S: [0, 0.5, 0.5, 1, 1, 1],   // côté +Z
    W: [0, 0.5, 0, 0.5, 1, 1]    // côté -X
  };
  for (const [mat, ids] of Object.entries(STAIR_SETS))
    ["N", "E", "S", "W"].forEach((dir, i) => {
      SHAPES[ids[i]] = [[0, 0, 0, 1, 0.5, 1], STAIR_TOP[dir]];
    });

  // --- Variantes de forme --------------------------------------------------
  // Plutôt que d'obliger à fabriquer séparément dalles, panneaux et poutres,
  // chaque matériau existe sous plusieurs formes que le joueur choisit au
  // moment de poser. Les identifiants sont attribués ici, à la suite des blocs
  // ordinaires : un octet par bloc suffit largement.
  const FORMS = [
    { key: "slab",     label: "Dalle",       orients: 1 },
    { key: "slab_top", label: "Dalle haute", orients: 1 },
    { key: "plate",    label: "Plaque",      orients: 1 },
    { key: "panel",    label: "Panneau",     orients: 4 },
    { key: "beam",     label: "Poutre",      orients: 3 },
    { key: "step",     label: "Marche",      orients: 4 }
  ];

  const FORM_SHAPES = {
    slab:     [[[0, 0, 0, 1, 0.5, 1]]],
    slab_top: [[[0, 0.5, 0, 1, 1, 1]]],
    plate:    [[[0, 0, 0, 1, 0.125, 1]]],
    panel: [
      [[0, 0, 0, 1, 1, 0.25]],        // 0 : contre la face nord (-Z)
      [[0.75, 0, 0, 1, 1, 1]],        // 1 : est  (+X)
      [[0, 0, 0.75, 1, 1, 1]],        // 2 : sud  (+Z)
      [[0, 0, 0, 0.25, 1, 1]]         // 3 : ouest (-X)
    ],
    beam: [
      [[0.375, 0, 0.375, 0.625, 1, 0.625]],       // 0 : verticale
      [[0, 0.375, 0.375, 1, 0.625, 0.625]],       // 1 : horizontale est-ouest
      [[0.375, 0.375, 0, 0.625, 0.625, 1]]        // 2 : horizontale nord-sud
    ],
    step: [
      [[0, 0, 0, 1, 0.5, 1], [0, 0.5, 0, 1, 1, 0.5]],
      [[0, 0, 0, 1, 0.5, 1], [0.5, 0.5, 0, 1, 1, 1]],
      [[0, 0, 0, 1, 0.5, 1], [0, 0.5, 0.5, 1, 1, 1]],
      [[0, 0, 0, 1, 0.5, 1], [0, 0.5, 0, 0.5, 1, 1]]
    ]
  };

  // Matériaux déclinables en formes
  const SHAPED = [B.STONE, B.COBBLE, B.PLANK, B.BRICK, B.GLASS, B.DIRT, B.SAND];

  let nextId = 32;

  // --- Béton teinté ---------------------------------------------------------
  // Seize couleurs franches, la matière qui manquait le plus pour bâtir :
  // tous les autres matériaux sont minéraux ou boisés.
  const TINTS = [
    ["blanc",      "#e4e6e4"], ["gris clair", "#a2a7a8"],
    ["gris",       "#5d6366"], ["noir",       "#232629"],
    ["rouge",      "#a63530"], ["orange",     "#d1701f"],
    ["jaune",      "#e2b93a"], ["vert clair", "#7fae2e"],
    ["vert",       "#4a7b2c"], ["cyan",       "#2b8b95"],
    ["bleu clair", "#4a8fd4"], ["bleu",       "#31479a"],
    ["violet",     "#7a3ba8"], ["magenta",    "#b8449f"],
    ["rose",       "#dc8ba8"], ["marron",     "#79532f"]
  ];

  const CONCRETE = [];       // identifiants des seize blocs pleins
  for (let i = 0; i < TINTS.length; i++) {
    const id = nextId++;
    const tile = 24 + i;     // emplacements libres de l'atlas
    CONCRETE.push(id);
    B["CONCRETE_" + i] = id;
    T["CONCRETE_" + i] = tile;
    FACES[id] = [tile, tile, tile];
    NAMES[id] = "Béton " + TINTS[i][0];
    SHAPED.push(id);
  }

  const concreteIndex = id => CONCRETE.indexOf(id);
  const isConcrete = id => CONCRETE.includes(id) ||
    (VARIANT_OF[id] && CONCRETE.includes(VARIANT_OF[id].base));

  // Change la teinte d'un béton en conservant sa forme
  function recolor(id, tint) {
    const v = VARIANT_OF[id];
    const base = v ? v.base : id;
    const i = CONCRETE.indexOf(base);
    if (i < 0) return id;
    const nb = CONCRETE[tint % CONCRETE.length];
    return v ? variant(nb, v.form, v.orient) : nb;
  }


  const VARIANTS = {};       // base -> { forme -> id | [ids] }
  const VARIANT_OF = {};     // id -> { base, form, orient }

  for (const base of SHAPED) {
    VARIANTS[base] = {};
    for (const f of FORMS) {
      const ids = [];
      for (let o = 0; o < f.orients; o++) {
        const id = nextId++;
        ids.push(id);
        SHAPES[id] = FORM_SHAPES[f.key][o];
        FACES[id] = FACES[base];
        NAMES[id] = f.label + " · " + NAMES[base];
        DROPS[id] = base;
        VARIANT_OF[id] = { base, form: f.key, orient: o };
      }
      VARIANTS[base][f.key] = f.orients === 1 ? ids[0] : ids;
    }
  }

  const canShape = base => !!VARIANTS[base];

  // Identifiant à poser pour un matériau, une forme et une orientation
  function variant(base, form, orient = 0) {
    const v = VARIANTS[base];
    if (!v || form === "full" || !v[form]) return base;
    const got = v[form];
    return Array.isArray(got) ? got[orient % got.length] : got;
  }

  // Le verre gardé translucide quelle que soit sa forme
  const isGlassy = id => id === B.GLASS ||
                         (VARIANT_OF[id] && VARIANT_OF[id].base === B.GLASS);

  // Rotation d'un quart de tour vers l'est. Un panneau plaqué au nord doit se
  // retrouver à l'est, une poutre couchée doit changer d'axe : sans cela, une
  // structure collée en pivotant garderait des murs orientés de travers.
  function rotateY(id) {
    const v = VARIANT_OF[id];
    if (v) {
      if (v.form === "panel" || v.form === "step")
        return variant(v.base, v.form, (v.orient + 1) % 4);
      if (v.form === "beam")
        return v.orient === 0 ? id : variant(v.base, "beam", v.orient === 1 ? 2 : 1);
      return id;
    }
    for (const ids of Object.values(STAIR_SETS)) {
      const i = ids.indexOf(id);
      if (i >= 0) return ids[(i + 1) % 4];
    }
    return id;
  }

  const shapeOf = id => SHAPES[id] || FULL;
  const isFullCube = id => !SHAPES[id];

  // Escalier orienté d'après le regard du joueur : la marche monte vers lui
  function stairsFor(material, yaw) {
    const set = STAIR_SETS[material];
    if (!set) return null;
    // yaw 0 regarde +Z ; on quantifie en quatre directions
    const q = ((Math.round(yaw / (Math.PI / 2)) % 4) + 4) % 4;
    return set[[2, 1, 0, 3][q]];   // +Z -> partie haute au sud, etc.
  }

  const STAIRS_OF = { [B.STONE]: "stone", [B.COBBLE]: "stone", [B.PLANK]: "wood" };

  // Famille d'un escalier déjà posé ou tenu en main, toutes orientations
  function stairFamily(id) {
    for (const [mat, ids] of Object.entries(STAIR_SETS))
      if (ids.includes(id)) return mat;
    return null;
  }

  return { B, T, NAMES, FACES, isSolid, isOpaque, isLiquid, dropOf, canBreak, lightOf,
           uvRect, createAtlasTexture, iconFor, averageColor, boxFaceUV,
           SHAPES, FULL, shapeOf, isFullCube, stairsFor, stairFamily, STAIR_SETS, STAIRS_OF,
           FORMS, VARIANTS, VARIANT_OF, variant, canShape, isGlassy, rotateY,
           CONCRETE, TINTS, isConcrete, concreteIndex, recolor };
})();
