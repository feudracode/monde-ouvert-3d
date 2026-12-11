# Monde Ouvert 3D

Jeu 3D à monde ouvert infini généré procéduralement (three.js, sans build).
Sons et musique générés en direct (Web Audio), sans fichier audio.

**Biomes :** océan, plage, désert, plaine, forêt, jungle, taïga, toundra, montagne, sommets enneigés.
Rendu : ombres dynamiques, soleil/lune/étoiles, nuages, eau animée, fleurs, herbes et buissons.
Terrain par chunks streamés autour du joueur, arbres/cactus/rochers instanciés par biome, cycle jour/nuit.

## Lancer

```
python -m http.server 8000
```
puis ouvrir http://localhost:8000 (les modules ES exigent un serveur HTTP, pas `file://`).

## Contrôles

ZQSD/WASD bouger · Souris regarder · Espace sauter · Shift courir · F voler (Espace/Ctrl monter/descendre) · Clic gauche attaquer · I inventaire · C fabrication · B construction (clic droit poser, gauche casser) · clic sur arbre/rocher récolte · 1-9 manger/fabriquer · M son · Échap pause

## Structure

- `src/noise.js` bruit de Perlin + fBm
- `src/world.js` hauteur, biomes, chunks, props
- `src/props.js` modèles d'arbres/cactus/rochers
- `src/main.js` rendu, joueur, jour/nuit, HUD

## Idées suivantes

Plus de blocs (verre, portes, torches), plus de biomes, rivières, eau animée, grottes, multijoueur.
