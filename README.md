# CIVORA — LIVE ANOTHER LIFE

Jeu social RP en pixel art isométrique, jouable dans le navigateur (iPhone, Android, PC).
Version en ligne : https://socrate78.github.io/Civera/

## Jouer
- **Mobile** : touche le sol pour marcher, touche un personnage pour lui parler, touche la fontaine pour faire un vœu, touche l'ascenseur pour voir les lieux.
- **PC** : clic sur le sol, flèches / ZQSD / WASD (case par case), Espace pour parler au personnage le plus proche, Entrée pour écrire dans le chat. En décoration : R pour pivoter, Échap pour annuler.
- **Voiture** : touche ta voiture pour monter, puis touche une rue pour rouler ; « Descendre » pour sortir.
- **Chat** : texte normal, ou `/me`, `/do`, `/ooc` pour le RP. Le bouton 🙂 ouvre les actions RP.

## Ce qui fonctionne (testé sur PC et iPhone simulé)
- **Monde ouvert Civora Beach** façon Miami, d'un seul tenant (120 × 130 cases, 6 quartiers) : Centre, Petite Havane, Port, Brickell, Les Palmiers, Parc du Lac, Ocean Drive et plage sur toute la côte, trafic.
- **Bâtiments sans chargement** : on passe la porte, la façade s'efface (hôtel, armurerie, concession, logements).
- **Création de personnage obligatoire** : pseudo, devise, identité RP (prénom, nom, date de naissance), teint, cheveux, haut, bas, aperçu animé.
- **Marche animée** (8 images par direction), pieds au sol, déplacement case par case façon Habbo, s'asseoir.
- **Chat façon Habbo**, commandes /me /do /ooc, émotes.
- **Minimap façon GTA**, carte plein écran, itinéraire GPS, vie et armure.
- **Immobilier** : studio offert, appartement, loft, maison, villa à acheter dans la ville ; décoration complète.
- **Véhicules** : 6 modèles, 7 couleurs, conduite, garage, trafic autonome.
- **Armurerie** : permis, armes, arme visible en main, zones sécurisées.
- Zoom (pincement, molette, boutons), rendu net sur Retina, sauvegarde locale.

## Ce qui n'existe pas encore
Pas de serveur : pas de vrais autres joueurs ni de compte. Personnage féminin et autres coupes : en attente de planches dessinées (voir docs/ASSETS.md). Meubles et bâtiments dessinés en code en attendant le pixel art final. 

## Documentation
- [Feuille de route](docs/ROADMAP.md)
- [Architecture et choix technique](docs/ARCHITECTURE.md)
- [Ajouter des avatars, animations et meubles](docs/ASSETS.md)

## Développer en local
Les modules ES ne fonctionnent pas en ouvrant le fichier directement : lancer un petit serveur, par exemple `python3 -m http.server`, puis ouvrir http://localhost:8000.
