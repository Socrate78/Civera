# CIVORA — LIVE ANOTHER LIFE

Jeu social RP en pixel art isométrique, jouable dans le navigateur (iPhone, Android, PC).
Version en ligne : https://socrate78.github.io/Civera/

## Jouer
- **Mobile** : touche le sol pour marcher, touche un personnage pour lui parler, touche la fontaine pour faire un vœu, touche l'ascenseur pour voir les lieux.
- **PC** : clic sur le sol, flèches / ZQSD / WASD (case par case), Espace pour parler au personnage le plus proche, Entrée pour écrire dans le chat. En décoration : R pour pivoter, Échap pour annuler.
- **Voiture** : touche ta voiture pour monter, puis touche une rue pour rouler ; « Descendre » pour sortir.
- **Chat** : texte normal, ou `/me`, `/do`, `/ooc` pour le RP. Le bouton 🙂 ouvre les actions RP.

## Ce qui fonctionne (testé sur PC, iPhone portrait et paysage simulés)
- Avatar du joueur à partir de la planche pixel art 4 directions de Sofian, orientation automatique, marche procédurale, émotes.
- Lobby « Civora Hotel » : tapis rouge, fontaine animée, ascenseur, réception, café, salons, ville de nuit.
- Déplacement avec recherche de chemin (A*) et collisions contre les murs, meubles et personnages.
- Déplacement façon Habbo, case par case ; on s'assoit sur les canapés, chaises et lits.
- Immobilier : studio gratuit, puis appartement, loft, maison et villa à acheter (autant qu'on veut), chacun décorable : sol, murs, meubles à placer, pivoter, déplacer et ranger.
- Armurerie Le Calibre : permis de port d'arme, armes et gilet, arme visible en main, rangée d'office en zone sécurisée.
- Centre-ville en plein air : rues, carrefour, parc, immeubles dont on peut passer la porte (hôtel, armurerie, agence, résidence, concession).
- Véhicules : 6 modèles en 7 couleurs à la concession ; on monte, on conduit sur les routes, on descend, la voiture reste garée.
- 7 PNJ, dont un agent de police et deux qui se promènent ; 4 quêtes ; XP, niveaux, monnaie C$ et diamants.
- Boutique de tenues (monnaie du jeu), inventaire, changement de tenue, pseudo.
- Interface : profil, monnaies, menu latéral, chat avec bulles, dock, panneaux qui ne masquent pas la pièce.
- Sauvegarde locale sur l'appareil (la progression des versions précédentes est conservée).

## Ce qui n'existe pas encore
Pas de serveur : pas de vrais autres joueurs, pas de compte, pas de synchronisation entre appareils. Les PNJ sont des PNJ, pas de faux joueurs. Les meubles et murs sont dessinés en code en attendant le pixel art final. Les animations de marche dessinées, l'éditeur par couches (coiffure, barbe, teint…) et les autres lieux sont à venir.

## Documentation
- [Feuille de route](docs/ROADMAP.md)
- [Architecture et choix technique](docs/ARCHITECTURE.md)
- [Ajouter des avatars, animations et meubles](docs/ASSETS.md)

## Développer en local
Les modules ES ne fonctionnent pas en ouvrant le fichier directement : lancer un petit serveur, par exemple `python3 -m http.server`, puis ouvrir http://localhost:8000.
