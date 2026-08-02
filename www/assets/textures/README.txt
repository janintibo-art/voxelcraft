Textures fournies (assemblées automatiquement par tools/build_atlas.py).

00_grass_top      08_leaves       16_gold_ore
01_grass_side     09_water        17_diamond_ore
02_dirt           10_planks       18_bedrock
03_stone          11_bricks       19_snow
04_cobblestone    12_glass
05_sand           13_gravel       Emplacements 20 a 23 (etabli, fourneau)
06_log_side       14_coal_ore     encore generes par le code : deposer
07_log_top        15_iron_ore     20_crafting_top.png, etc. pour les remplacer.

Format : PNG carre, pixel art lisible a 32x32, sans transparence.
Reassembler apres ajout : python3 tools/build_atlas.py
