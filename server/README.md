# Serveur multijoueur CIVORA

Serveur WebSocket (Node.js 22.13 ou plus) avec base SQLite intégrée. Il gère :

- les comptes (pseudo unique, mot de passe haché avec scrypt, jeton de session 30 jours ; un seul jeton actif par compte, renouvelé à chaque connexion/reprise) ;
- la synchronisation des joueurs (position, trajet, véhicule, look) ;
- le chat local (16 cases autour), global (`/g`), privé (`/mp pseudo`), avec limites anti-spam (chat, messages privés, signalements) et filtre d'insultes ;
- la sauvegarde du personnage côté serveur (look, position, voiture), périodiquement, à la déconnexion et lors d'un arrêt propre du serveur ;
- les signalements de joueurs (table `reports`).

Le client n'est jamais cru sur parole : looks vérifiés, coordonnées strictement limitées à la carte (0 inclus, 192 exclu), vitesse maximale contrôlée (anti-téléportation), textes nettoyés, 40 messages/s maximum par connexion, 8 messages privés par 10 secondes et 3 signalements par heure et par connexion ; ping/pong WebSocket pour détecter les connexions mortes. Ces limites sont locales à chaque connexion et ne constituent pas une protection anti-abus globale. Les déplacements sont contrôlés par rapport à la dernière position acceptée ; le client ne peut pas augmenter lui-même son plafond en déclarant être dans une voiture. Les anciens jetons du compte sont invalidés lors d'une connexion réussie ; les sessions expirées sont nettoyées au démarrage.

**Important avant production :** ce serveur est un premier socle, pas une version auditée pour une ouverture publique. Il reste à tester le déploiement, les sauvegardes/restaurations SQLite en environnement hébergé, les limites anti-abus et les déplacements sur la vraie carte, la propriété des véhicules et les limites anti-abus globales. La limite de débit actuelle est par connexion et ne remplace pas une protection globale contre les inscriptions ou tentatives répétées.

## Lancer en local

    cd server
    npm install
    npm start            # port 8790 (variable PORT pour le changer)
    npm test             # tests unitaires des validations et limites de débit

Puis ouvrir `3d.html?server=ws://localhost:8790`.

## Mettre en ligne

GitHub Pages ne peut héberger que les fichiers du jeu, pas un serveur toujours allumé. Il faut un hébergeur Node.js
qui fournit une adresse `wss://` (obligatoire car la page est en https). Une fois en ligne, mettre l'adresse dans
`js3d/config.js` (`SERVER_URL`).

Variables : `PORT` (port d'écoute), `DATA_DIR` (dossier de la base SQLite ; doit être sur un disque persistant).

Pour comparer les hébergements gratuits et suivre la procédure Oracle Cloud Always Free, voir [docs/HEBERGEMENT-GRATUIT.md](../docs/HEBERGEMENT-GRATUIT.md).
