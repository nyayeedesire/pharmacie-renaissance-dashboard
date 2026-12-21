// Déploiement statique. Seule la liste ci-dessous est publiée.
const fs = require('node:fs');
fs.mkdirSync('public/vendor', { recursive: true });
for (const name of ['index.html', 'src', 'files', 'GUIDE_WEB.md'])
  fs.cpSync(name, 'public/' + name, { recursive: true });
for (const file of ['xlsx.full.min.js', 'LICENSE']) {
  const source = 'vendor/' + file;
  const dependency = 'node_modules/@e965/xlsx/dist/' + file;
  if (fs.existsSync(dependency) && !fs.readFileSync(source).equals(fs.readFileSync(dependency)))
    throw Error('Fichier Excel différent de la version verrouillée • ' + file);
  fs.copyFileSync(source, 'public/' + source);
}
