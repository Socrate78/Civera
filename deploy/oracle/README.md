# Déploiement Oracle Cloud (Docker Compose + Caddy)

Cette configuration est prévue pour une VM Ubuntu ARM64 ou AMD64 avec Docker Engine et le plugin Docker Compose.

## Pré-requis

- Un nom de domaine contrôlé par toi, avec un enregistrement DNS A pointant vers l'IP publique de la VM.
- Les règles réseau Oracle et le pare-feu Ubuntu autorisent TCP 80 et 443.
- Docker Engine et Docker Compose sont installés.
- Les ressources Oracle choisies sont bien étiquetées Always Free.

## Installation

Depuis la racine du dépôt :

1. Copier `deploy/oracle/.env.example` vers `deploy/oracle/.env`.
2. Modifier `CIVORA_DOMAIN` avec ton vrai domaine.
3. Créer le dossier de données : `mkdir -p deploy/oracle/data`.
4. Lancer : `docker compose --env-file deploy/oracle/.env -f deploy/oracle/compose.yaml up -d --build`.
5. Contrôler : `docker compose --env-file deploy/oracle/.env -f deploy/oracle/compose.yaml ps`.
6. Tester : `curl https://TON-DOMAINE/health`.

Caddy obtient et renouvelle automatiquement le certificat TLS. Le reverse proxy prend en charge les connexions WebSocket ; le client doit donc se connecter en `wss://TON-DOMAINE`.

## Persistance et sauvegardes

La base SQLite est stockée sur le disque hôte dans `deploy/oracle/data`, monté dans le conteneur sur `/var/data`. Elle survit à la reconstruction et au remplacement du conteneur tant que le dossier hôte n'est pas supprimé.

Faire des sauvegardes régulières hors de la VM et tester leur restauration. Ne pas considérer le volume local comme une sauvegarde indépendante.

## Mise à jour

Depuis la racine du dépôt :

```sh
git pull
docker compose --env-file deploy/oracle/.env -f deploy/oracle/compose.yaml up -d --build
```

Ne pas lancer ce déploiement avant d'avoir confirmé les quotas Always Free, les règles réseau et le DNS. La création du compte Oracle et de la VM reste une action à effectuer dans le compte du propriétaire.
