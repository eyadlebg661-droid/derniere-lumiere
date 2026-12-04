# La dernière lumière — version en ligne

Jeu 3D + serveur de comptes et de parties multijoueur.

## Lancer chez toi
1. Installe Node.js 18 ou plus : https://nodejs.org
2. Dans ce dossier : `npm install` puis `node server.js`
3. Ouvre http://localhost:3000, crée un compte, puis clique sur « Générer un code » et donne-le à tes amis.

## Mettre en ligne (pour que n'importe qui crée un compte)
Utilise un hébergeur Node avec HTTPS (Render, Railway, Fly.io...) :
- Type de service : « Web Service » Node ; commande de démarrage : `node server.js`
- Le port est lu dans la variable `PORT` (déjà géré).
- **Important :** les comptes sont dans `users.json`. Sur un hébergeur gratuit le disque est effacé à chaque redémarrage : ajoute un disque persistant et indique son chemin avec la variable `USERS_FILE` (ex. `/data/users.json`), sinon les comptes seront perdus.
- HTTPS est nécessaire : sans lui, le navigateur bloque la connexion WebSocket sécurisée.

## Sécurité (ce qui est fait / pas fait)
- Mots de passe stockés hachés (scrypt avec sel), jamais en clair.
- Limite de tentatives par IP, limite de messages par joueur, pseudos restreints.
- Pas de récupération de mot de passe ni d'e-mail, et les sessions sont perdues au redémarrage du serveur (il suffit de se reconnecter).
- Pour un gros public, ajoute un anti-spam (captcha) et une vraie base de données.
