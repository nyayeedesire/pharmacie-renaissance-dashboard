const { test } = require('node:test'),
  a = require('node:assert/strict'),
  X = require('@e965/xlsx');
const R = require('../src/core');
require('../src/storage');
require('../src/import');
test('T09 • import du modèle, exemple complet et réimport', () => {
  for (const [name, nb, total] of [
    ['MODELE_VIERGE', 0, 0],
    ['PILOTAGE_FINANCIER', 168, 155399000],
  ]) {
    const d = R.emptyDB();
    const wb = X.readFile('files/PHARMACIE_RENAISSANCE_' + name + '.xlsx', { sheets: 1 });
    const rows = R.sheet(X, wb);
    const r = R.preview(d, rows);
    a.equal(r.errors.length, 0, r.errors.slice(0, 2).join(' '));
    a.equal(r.sales.length, nb);
    a.equal(r.total, total);
    d.ventes = r.sales;
    R.check(d);
    a.equal(R.preview(d, rows).sales.length, 0);
  }
});
test('T09 • carte sans espèces, contrôles, saisie identique et dates', () => {
  const d = R.emptyDB();
  d.modesPaiement.push({ ...d.modesPaiement[0], nom: 'Carte cadeau' });
  const rows = [
    ['Date', 'Carte bancaire', 'Carte cadeau', 'CA Total TTC'],
    ['01/12/2026', '5 000', '1 000,00', 6000],
    ['31/02/2026', 2, 3],
    ['2026-12-03', 10, 1, 1],
  ];
  const r = R.preview(d, rows);
  a.equal(r.total, 6000);
  a.equal(r.errors.length, 2);
  const other = [
    ['Date', 'TMoney'],
    ['2026-11-03', 10000],
  ];
  d.ventes = R.preview(d, other).sales;
  a.equal(R.preview(d, other).total, 0);
  a.equal(R.preview(d, other).duplicates.length, 1);
});
