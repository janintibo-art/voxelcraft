// Modèles de construction.
//
// Chaque modèle est engendré par une fonction, pas stocké sous forme de
// données : il s'adapte ainsi au matériau tenu en main. Le résultat entre dans
// le presse-papier, on le tourne et on le colle comme n'importe quelle copie.
const Structures = (() => {
  const B = Blocks.B;
  const V = (m, f, o) => Blocks.variant(m, f, o || 0);

  // Bois et feuillage assortis au matériau choisi, quand il s'y prête
  function woodOf(mat) {
    if (mat === B.PLANK || mat === B.WOOD) return B.WOOD;
    return mat;
  }

  const MODELS = [
    {
      key: "arbre", name: "Arbre", size: "5 × 7 × 5",
      build(mat) {
        const cells = [];
        const bois = woodOf(mat), feuille = B.LEAVES;
        for (let y = 0; y < 5; y++) cells.push([2, y, 2, bois]);
        for (let y = 3; y <= 5; y++) {
          const r = y === 5 ? 1 : 2;
          for (let x = -r; x <= r; x++)
            for (let z = -r; z <= r; z++) {
              if (Math.abs(x) === 2 && Math.abs(z) === 2) continue;
              if (x === 0 && z === 0 && y < 5) continue;
              cells.push([2 + x, y, 2 + z, feuille]);
            }
        }
        cells.push([2, 6, 2, feuille]);
        return cells;
      }
    },
    {
      key: "arche", name: "Arche", size: "5 × 5 × 1",
      build(mat) {
        const cells = [];
        for (let y = 0; y < 3; y++) { cells.push([0, y, 0, mat]); cells.push([4, y, 0, mat]); }
        cells.push([1, 3, 0, V(mat, "step", 1)]);
        cells.push([3, 3, 0, V(mat, "step", 3)]);
        cells.push([2, 3, 0, mat]);
        for (let x = 0; x < 5; x++) cells.push([x, 4, 0, V(mat, "slab")]);
        return cells;
      }
    },
    {
      key: "colonne", name: "Colonne", size: "3 × 6 × 3",
      build(mat) {
        const cells = [];
        for (let x = 0; x < 3; x++)
          for (let z = 0; z < 3; z++) {
            cells.push([x, 0, z, V(mat, "slab")]);
            cells.push([x, 5, z, V(mat, "slab_top")]);
          }
        for (let y = 1; y <= 4; y++) cells.push([1, y, 1, V(mat, "beam", 0)]);
        return cells;
      }
    },
    {
      key: "toit", name: "Toit à deux pentes", size: "7 × 4 × 5",
      build(mat) {
        const cells = [];
        for (let z = 0; z < 5; z++) {
          for (let k = 0; k < 3; k++) {
            cells.push([k, k, z, V(mat, "step", 1)]);
            cells.push([6 - k, k, z, V(mat, "step", 3)]);
          }
          cells.push([3, 3, z, V(mat, "slab")]);
        }
        return cells;
      }
    },
    {
      key: "escalier", name: "Escalier en colimaçon", size: "3 × 12 × 3",
      build(mat) {
        const cells = [];
        // Quatre marches par tour, le pilier central sert d'appui
        const tour = [[2, 1, 1], [1, 1, 2], [0, 1, 1], [1, 1, 0]];
        for (let y = 0; y < 12; y++) {
          const [x, , z] = tour[y % 4];
          cells.push([x, y, z, V(mat, "step", (y % 4))]);
          cells.push([1, y, 1, V(mat, "beam", 0)]);
        }
        return cells;
      }
    },
    {
      key: "muret", name: "Muret à poteaux", size: "9 × 2 × 1",
      build(mat) {
        const cells = [];
        for (let x = 0; x < 9; x++) {
          cells.push([x, 0, 0, V(mat, "slab")]);
          if (x % 4 === 0) { cells.push([x, 1, 0, V(mat, "beam", 0)]); }
          else cells.push([x, 1, 0, V(mat, "beam", 2)]);
        }
        return cells;
      }
    },
    {
      key: "fontaine", name: "Fontaine", size: "5 × 2 × 5",
      build(mat) {
        const cells = [];
        for (let x = 0; x < 5; x++)
          for (let z = 0; z < 5; z++) {
            const bord = x === 0 || x === 4 || z === 0 || z === 4;
            cells.push([x, 0, z, mat]);
            if (bord) cells.push([x, 1, z, V(mat, "slab")]);
            else if (x === 2 && z === 2) cells.push([x, 1, z, V(mat, "beam", 0)]);
            else cells.push([x, 1, z, B.WATER]);
          }
        return cells;
      }
    },
    {
      key: "cabane", name: "Petite cabane", size: "7 × 6 × 7",
      build(mat) {
        const cells = [];
        const w = 7, d = 7, h = 4;
        for (let x = 0; x < w; x++)
          for (let z = 0; z < d; z++) {
            cells.push([x, 0, z, mat]);                         // plancher
            for (let y = 1; y < h; y++) {
              const bord = x === 0 || x === w - 1 || z === 0 || z === d - 1;
              if (!bord) continue;
              // porte au sud, fenêtres sur les côtés
              if (z === d - 1 && x === 3 && y < 3) continue;
              if (y === 2 && (x === 0 || x === w - 1) && (z === 2 || z === 4)) {
                cells.push([x, y, z, B.GLASS]); continue;
              }
              cells.push([x, y, z, mat]);
            }
          }
        // Plafond : sans lui, l'intérieur communique avec les poches que
        // laissent les marches du toit, et la pièce n'est plus close.
        for (let x = 1; x < w - 1; x++)
          for (let z = 1; z < d - 1; z++) cells.push([x, h, z, V(mat, "slab")]);

        // toit à deux pentes
        for (let z = 0; z < d; z++)
          for (let k = 0; k < 3; k++) {
            cells.push([k, h + k, z, V(mat, "step", 1)]);
            cells.push([w - 1 - k, h + k, z, V(mat, "step", 3)]);
          }
        for (let z = 0; z < d; z++) cells.push([3, h + 3, z, V(mat, "slab")]);
        return cells;
      }
    }
  ];

  // Convertit un modèle en presse-papier pour Build
  function toClip(model, mat) {
    const cells = model.build(mat);
    let mx = 0, my = 0, mz = 0;
    for (const [x, y, z] of cells) {
      mx = Math.max(mx, x); my = Math.max(my, y); mz = Math.max(mz, z);
    }
    return { w: mx + 1, h: my + 1, d: mz + 1,
             cells: cells.map(([x, y, z, id]) => [x, y, z, id]) };
  }

  return { MODELS, toClip };
})();
