# Pharmacie Renaissance • tableau de bord de gestion

[Ouvrir le site](https://pharmacie-renaissance-dashboard.vercel.app/) · [Guide web, sauvegarde et retour arrière](GUIDE_WEB.md) · [Synchronisation facultative](supabase/README.md)

L’application est en français, avec des montants en FCFA par défaut. Les 16 rubriques regroupent les saisies de gestion, les comptes, les échéances et les bilans. La version web fonctionne par défaut dans le navigateur. Une copie v1 détectée est préservée et doit être rapprochée avant la première utilisation de la v2.

## Démarrage

Avec Node.js 24 et Chrome, exécuter les commandes suivantes depuis la racine du dépôt.

~~~sh
npm ci --ignore-scripts
npm run verify
~~~

Pour afficher le site, ouvrir public/index.html ou servir le dossier public avec un serveur HTTP local. Par exemple, avec Python, exécuter la commande suivante et ouvrir http://127.0.0.1:8123/.

~~~sh
python -m http.server 8123 --bind 127.0.0.1 --directory public
~~~

Le site statique à la racine fonctionne également sur GitHub Pages. Le dossier vendor contient la bibliothèque de lecture Excel et sa licence. La construction vérifie sa correspondance avec la dépendance verrouillée lorsqu’elle est installée. Vercel publie uniquement le dossier public préparé par scripts/build.cjs. Ne jamais placer de fichiers privés dans le dépôt.

## Architecture et contrôles

- index.html conserve le style, les sections et les formulaires. Les modules sous src gèrent les calculs, le stockage, les imports, l’historique, les rapports et la synchronisation désactivée.
- npm test utilise les scénarios T01 à T12 et une base PostgreSQL de test en mémoire. Les règles d’accès par officine sont dans supabase/migrations.
- npm run test:ui utilise des profils Chrome temporaires sur un serveur local, sur ordinateur et à 360 et 390 pixels. Le PDF à jeu de données fictif est créé sous test-results. La variable BROWSER_CHANNEL permet d’utiliser msedge.
- Les archives v2 stockent un instantané. Les justificatifs et les sauvegardes doivent aussi être conservés séparément. Vérifier les hypothèses financières avec le comptable de l’officine.

## Documents Excel d’origine

Le modèle vierge, le classeur de démonstration, le PDF d’exemple et le module VBA restent disponibles dans files. GUIDE_UTILISATION.md et DOCUMENTATION_DES_CALCULS.md décrivent le classeur. Le fichier data.json contient des agrégats distincts et ne doit jamais servir à restaurer les saisies du site.
