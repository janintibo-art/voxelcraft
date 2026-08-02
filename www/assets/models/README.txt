Personnages jouables (.glb glTF 2.0, textures embarquees).

player.glb          personnage cubique de base (15 Ko)
pirate_champi.glb   \
baron_cactus.glb     |  modeles Meshy prepares par tools/build_characters.py
cyborg_frigo.glb     |  7 animations chacun : Walk, Run, Idle, Jump, Fall,
punk_nuage.glb      /                          Mine, Swim

Pour ajouter un personnage Meshy :
  1. placer le dossier exporte dans characters_src/<Nom>/
     (il doit contenir *_Character_output.glb et *_Animations.glb)
  2. python3 tools/build_characters.py characters_src www/assets/models
  3. ajouter une entree dans ROSTER, en haut de www/js/character.js

Le script fusionne les animations livrees, synthetise celles qui manquent,
neutralise le deplacement de la racine et allege la texture.
