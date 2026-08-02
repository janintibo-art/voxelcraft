#!/usr/bin/env python3
"""Assemble www/assets/textures/NN_nom.png en un atlas 8x8 de tuiles 32x32.

Le préfixe numérique du nom de fichier donne la position dans l'atlas
(00 = coin haut-gauche, 63 = coin bas-droit). Les emplacements sans fichier
restent transparents : le jeu y laisse alors sa texture générée par code.

Usage : python3 tools/build_atlas.py
Sortie : www/assets/atlas.png (256x256, RGBA)
"""
import os
import re
import sys

GRID = 8      # 8 x 8 emplacements
TILE = 32     # pixels par tuile dans l'atlas final

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "www", "assets", "textures")
OUT = os.path.join(ROOT, "www", "assets", "atlas.png")

# Nom attendu pour chaque index (informatif : seul le préfixe compte)
SLOTS = [
    "grass_top", "grass_side", "dirt", "stone",
    "cobblestone", "sand", "log_side", "log_top",
    "leaves", "water", "planks", "bricks",
    "glass", "gravel", "coal_ore", "iron_ore",
    "gold_ore", "diamond_ore", "bedrock", "snow",
    "crafting_top", "crafting_side", "furnace_front", "furnace_side",
]


def main():
    try:
        from PIL import Image
    except ImportError:
        print("Pillow absent : pip install pillow")
        return 0

    if not os.path.isdir(SRC):
        print("Aucun dossier %s : le jeu garde ses textures générées par code." % SRC)
        return 0

    atlas = Image.new("RGBA", (GRID * TILE, GRID * TILE), (0, 0, 0, 0))
    placed = []

    for name in sorted(os.listdir(SRC)):
        m = re.match(r"^(\d{1,2})[_\-]", name)
        if not m or not name.lower().endswith((".png", ".jpg", ".jpeg", ".webp")):
            continue
        idx = int(m.group(1))
        if idx >= GRID * GRID:
            print("  ! %s : index %d hors grille, ignoré" % (name, idx))
            continue

        img = Image.open(os.path.join(SRC, name)).convert("RGBA")
        if img.width != img.height:
            side = min(img.width, img.height)   # recadrage centré si non carré
            left = (img.width - side) // 2
            top = (img.height - side) // 2
            img = img.crop((left, top, left + side, top + side))

        # BOX moyenne chaque bloc de pixels : conserve les aplats du pixel art
        img = img.resize((TILE, TILE), Image.BOX if img.width > TILE else Image.NEAREST)

        # Tuiles opaques : on force alpha=255 pour ne pas laisser transparaître
        # la texture procédurale en dessous (le verre gère sa transparence
        # via le matériau, pas via la texture).
        r, g, b, _ = img.split()
        img = Image.merge("RGBA", (r, g, b, Image.new("L", img.size, 255)))

        atlas.paste(img, ((idx % GRID) * TILE, (idx // GRID) * TILE))
        label = SLOTS[idx] if idx < len(SLOTS) else "?"
        placed.append("%02d %s" % (idx, label))

    if not placed:
        print("Aucune texture trouvée dans %s : rendu procédural conservé." % SRC)
        return 0

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    atlas.save(OUT)
    print("atlas.png écrit (%dx%d) — %d tuiles :" % (atlas.width, atlas.height, len(placed)))
    for p in placed:
        print("   ", p)
    manquantes = [s for i, s in enumerate(SLOTS)
                  if not any(p.startswith("%02d " % i) for p in placed)]
    if manquantes:
        print("Générées par code (aucune image fournie) :", ", ".join(manquantes))
    return 0


if __name__ == "__main__":
    sys.exit(main())
