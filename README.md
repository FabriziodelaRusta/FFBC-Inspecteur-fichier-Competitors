# FFBC — Inspecteur CSV

Application web de vérification de fichiers CSV : affichage du nombre de lignes à côté du nom du fichier, liste des colonnes issues de la première ligne, valeurs uniques avec occurrences (cellules vides comprises), filtrage multiniveaux en cascade et aperçu des 100 premiers enregistrements correspondants.

Le traitement est 100 % côté client dans le navigateur (aucune donnée envoyée sur un serveur).

## Déploiement sur GitHub Pages

Le dépôt inclut les workflows GitHub Actions nécessaires :
- `.github/workflows/deploy.yml` : vérifie TypeScript, construit le bundle Vite et déploie automatiquement sur GitHub Pages lors d'un `push` sur `main` ou `master` (ou manuellement via **Run workflow**).
- `.github/workflows/ci.yml` : exécute la vérification TypeScript et le build sur les Pull Requests.

### Activer l'accès via GitHub Pages

1. Créez un dépôt sur GitHub et poussez ce projet sur la branche `main` (ou `master`).
2. Dans votre dépôt GitHub, ouvrez **Settings → Pages**.
3. Dans **Build and deployment → Source**, sélectionnez **GitHub Actions**.
4. Lancez un push ou déclenchez le workflow **Déployer sur GitHub Pages** depuis l'onglet **Actions** (**Run workflow**).
5. Une fois le workflow terminé, l'application est accessible à l'URL affichée dans le job `deploy` (de la forme `https://<utilisateur>.github.io/<nom-du-depot>/`).

## Développement local

```bash
npm install
npm run dev
```

Vérification TypeScript et build de production :

```bash
npm run lint
npm run build
```
