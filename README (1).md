# La dernière lumière — version en ligne

Jeu 3D + serveur de comptes, de parties multijoueur, de voix et de bruitages personnalisés.

## Lancer chez toi
1. Installe Node.js (version LTS) : https://nodejs.org
2. Dans ce dossier : `npm install` puis `node server.js`
3. Ouvre http://localhost:3000

## Mettre en ligne
Sur un hébergeur Node avec HTTPS (Render, Railway, Fly.io…) : commande de démarrage `node server.js`. Pour garder les comptes, il faut un disque persistant et la variable `USERS_FILE` (voir plus bas).

## Voix et bruitages personnalisés (facultatif)
- **Voix :** dossier `voix/`, un fichier par phrase, nommé `001.mp3`, `002.mp3`… (liste dans `fiche_audio_voix.csv`). Un fichier manquant = voix de synthèse du navigateur.
- **Bruitages :** dossier `sons/`, noms listés dans `liste_bruitages.md` (`step.mp3`, `shoot.mp3`…). Un fichier manquant = bruitage synthétique.
- Formats : mp3, ogg, wav, m4a. Après avoir ajouté un fichier sur GitHub, Render redéploie tout seul.

## Variables d’environnement (facultatives)
- `USERS_FILE` : chemin du fichier des comptes (ex. `/opt/render/project/src/storage/users.json`).
- `ADMIN_HASH` : empreinte SHA-256 du code administrateur (par défaut, celle fournie avec le jeu).

## Sécurité
Mots de passe hachés (scrypt), limites de tentatives et de messages, pseudos restreints. Pas de récupération de mot de passe, sessions perdues au redémarrage du serveur.
