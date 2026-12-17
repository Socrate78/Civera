# Feuille de route CIVORA

Vision : un monde social RP persistant, accessible comme Habbo (on ouvre un lien et on est dans une pièce avec d'autres joueurs), avec la profondeur de vie d'un serveur RP (métiers, économie, immobilier, justice). Identité 100 % originale.

Chaque phase n'est cochée que lorsqu'elle est testée sur PC et iPhone.

## Phase 1 — Architecture et direction artistique
- [x] Choix technique documenté (docs/ARCHITECTURE.md).
- [x] Code découpé en modules (scènes, avatar, pièces, mobilier, navigation, état, interface).
- [x] Manifeste central des ressources + pipeline documenté (docs/ASSETS.md).
- [x] Design system de l'interface (couleurs, typo, composants) — `css/civora.css`.
- [ ] Logo final, palette officielle et icônes originales (les icônes actuelles sont des emojis provisoires).

## Phase 2 — Prototype visuel isométrique
- [x] Avatar du joueur à partir de la planche 4 directions de Sofian.
- [x] Lobby « Civora Hotel » : marbre, tapis rouge, fontaine animée, ascenseur, réception, café, salons, baies sur la ville de nuit, halos lumineux.
- [ ] Remplacer le mobilier et les murs dessinés en code par du pixel art (même emprise, même ancrage).
- [ ] Planches propres pour chaque PNJ (aujourd'hui : recolorations de l'avatar de Sofian).

## Monde ouvert (décembre 2026)
- [x] Ville « Civora Beach » d'un seul tenant (120 × 130 cases, 6 quartiers : Centre, Petite Havane, Port, Brickell, Les Palmiers, Parc du Lac) inspirée de Miami : Ocean Drive, plage, océan animé, palmiers, Art déco pastel, parc.
- [x] Bâtiments à visiter sans chargement : la façade s'efface quand on passe la porte (hôtel, armurerie, concession, logements).
- [x] Logements = parcelles de la ville (studio offert, appartement, loft, maison, villa) ; porte verrouillée tant qu'on n'est pas propriétaire.
- [x] Trafic automobile autonome ; voitures du joueur garées dans la ville.
- [x] Minimap façon GTA (points d'intérêt, direction, vie/armure), carte plein écran, itinéraire GPS.
- [x] Chat façon Habbo (bulles empilées qui remontent).
- [x] Création de personnage obligatoire : pseudo (format vérifié), devise, identité RP (prénom, nom, date de naissance), teint, cheveux, haut, bas, aperçu animé ; carte d'identité dans le profil.
- [x] Caméra rapprochée, zoom (pincement, molette, boutons), rendu Retina.
- [ ] Quartiers suivants reliés à celui-ci.
- [ ] Corps féminin et autres coupes (planches à fournir, voir docs/ASSETS.md).

## Phase 3 — Déplacement et animations
- [x] Toucher/cliquer le sol, chemin A* qui contourne les meubles.
- [x] Clavier (flèches, ZQSD, WASD), collisions avec murs et meubles.
- [x] Orientation automatique (face, dos, profils).
- [x] Marche et respiration procédurales, émotes (saluer, danser, sauter…).
- [x] Marche animée 8 images par direction, images calées sur la distance parcourue (pieds plantés au sol), balancement du buste, ombre de contact.
- [ ] Marche dessinée à la main pour la qualité AAA (nécessite les planches).
- [x] Déplacement case par case façon Habbo (2,3 cases/s), case survolée, clavier pas à pas, recalcul du chemin si quelqu'un bloque.
- [x] S'asseoir sur canapés, chaises, fauteuils et lits (posture provisoire, en attendant des frames dédiées).
- [ ] Joystick virtuel optionnel sur mobile.

## Phase 4 — Multijoueur réel
- [ ] Comptes joueurs et connexion.
- [ ] Serveur Colyseus : présence, déplacements, orientation, émotes synchronisés.
- [ ] Chat en ligne avec bulles, modération et limites de débit.
- [ ] Sauvegarde serveur ; reconnexion automatique.

## Phase 5 — Chat et interactions RP
- [x] Bulles au-dessus des personnages, fil de discussion, commandes /me, /do, /ooc (local).
- [ ] Messages privés, chat de groupe / métier / faction.
- [ ] Menu contextuel sur un autre joueur (saluer, serrer la main, donner, échanger, montrer sa carte d'identité…).
- [ ] Identité RP : prénom, nom, date de naissance fictive, profession, réputation, permis.

## Phase 6 — Inventaire et personnalisation
- [x] Tenues achetables en monnaie du jeu, équipables, aperçu 4 directions.
- [ ] Éditeur par couches : teint, coiffure, couleur de cheveux, barbe, hauts, bas, chaussures, accessoires, bijoux, chapeaux, sacs.

## Phase 7 — Monde et bâtiments
- [x] Plusieurs lieux reliés (ascenseur du lobby, portes de sortie) : lobby, armurerie, logements.
- [ ] Café, club.
- [x] Premier quartier extérieur « Centre-ville » : routes, carrefour, passages piétons, parc, lampadaires, immeubles avec portes (hôtel, armurerie, agence immobilière, résidence, concession), ligne d'horizon de nuit.
- [ ] Autres quartiers reliés par les bords de carte : quartier riche, quartier populaire, zone industrielle, plage ; banque, commissariat, hôpital, garage, club.

## Phase 8 — Immobilier et mobilier
- [x] Studio gratuit pour chaque joueur ; appartement, loft, maison et villa à acheter (plusieurs possibles).
- [x] Placer, déplacer, faire pivoter (4 orientations), ranger les meubles ; choix du sol et des murs.
- [x] Catalogue : meubles gratuits, payants en C$ et premium en diamants (cosmétique).
- [ ] Verrouiller, inviter (nécessite le multijoueur).

## Phase 9 — Métiers et économie
- [x] Premier job de démonstration : coursier (réception).
- [ ] Métiers avec missions, tenues, progression et salaire (serveur, réceptionniste, livreur, taxi, police, médecin…).
- [ ] Entreprises créées par les joueurs ; économie validée côté serveur.

## Phase 10 — Combat et justice (encadrés par le RP)
- [x] Armurerie : permis de port d'arme, armes de mêlée, de poing, longues, gilet ; arme visible en main ; zones sécurisées (arme rangée automatiquement).
- [ ] Combat, santé, police, amendes, prison, enquêtes (validés par le serveur).

## Phase 11 — Véhicules
- [x] Concession Civora Motors : 6 véhicules (scooter, citadine, berline, SUV, coupé, taxi), 7 couleurs.
- [x] Monter, conduire (toucher une rue ou flèches), descendre ; véhicule garé et sauvegardé ; « Faire venir » depuis le garage.
- [ ] Animations d'entrée et de sortie, trajets entre quartiers, location, personnalisation, circulation de PNJ.

## Phase 12 — Boutique et monétisation
- [ ] Monnaie gratuite (C$) et premium (diamants), uniquement cosmétique : jamais de pay-to-win.

## Phase 13 — Optimisation mobile et PC
- [ ] PWA installable, tests sur vieux iPhone/Android, budget mémoire des textures.

## Phase 14 — Tests, sécurité, lancement
- [ ] Tests de charge, anti-triche, outils d'administration, signalements, bannissements.
- [ ] Publication App Store / Play Store.
