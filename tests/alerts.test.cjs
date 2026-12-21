const { test } = require('node:test'),
  a = require('node:assert/strict');
const R = require('../src/core');
require('../src/stats');
const date = '2026-12-03',
  month = R.period('2026-12'),
  clock = '2026-12-21';
function sample() {
  const d = R.emptyDB();
  d.ventes = [
    {
      id: 1,
      date,
      encaissements: { Espèces: 5000000 },
      assurances: {},
      comptes: { Espèces: 'Caisse Espèces' },
      tva: 0,
      logiciel: 5000000,
    },
  ];
  d.achats = [{ id: 2, num: 'F', fourn: 'TEDIS', date, ech: '2027-01-01', montant: 50 }];
  d.assurBords = [
    {
      id: 3,
      num: 'B',
      org: 'INAM',
      date,
      ech: '2027-01-01',
      montant: 80,
      externe: true,
      liens: {},
      rejet: 0,
      ajust: 0,
    },
  ];
  d.charges = [
    { id: 4, date, cat: 'Charges courantes', sub: 'Eau', periode: '2026-12', montant: 100, lib: 'Test' },
  ];
  d.prets = [
    {
      id: 5,
      dateDebut: '2026-12-02',
      taux: 0,
      echeanceJour: 2,
      duree: 2,
      montant: 500000,
      capitalRepris: 0,
    },
  ];
  d.tresoReel[month.key] = Object.fromEntries(
    d.comptesList.map((x) => [x.nom, x.nom === 'Caisse Espèces' ? 5000000 : 0]),
  );
  d.stocks[month.key] = { cmvDirect: 100000 };
  return d;
}
test('Les 12 contrôles • données absentes, ensemble cohérent et anomalie isolée', () => {
  const get = (d) => R.stats(d, month, clock).alerts;
  a.ok(get(R.emptyDB()).every((x) => x.status === 'Non vérifiable'));
  a.ok(get(sample()).every((x) => x.status === 'OK'));
  const cases = [
    (d) => d.achats.push({ ...d.achats[0], id: 20 }),
    (d) => (d.achats[0].ech = date),
    (d) => (d.assurBords[0].ech = date),
    (d) => (d.ventes[0].date = '2026-12-24'),
    (d) => (d.comptesList[0].init = -6000000),
    (d) => (d.ventes[0].logiciel = 1),
    (d) => (d.tresoReel[month.key]['Caisse Espèces'] = 2),
    (d) => delete d.stocks[month.key],
    (d) => (d.charges[0].sub = ''),
    (d) => (d.tresoReel[month.key]['Compte TMoney'] = 5),
    (d) => (d.config.tresoSeuil = 7000000),
    (d) => (d.prets[0].dateDebut = '2026-11-02'),
  ];
  for (const [i, fn] of cases.entries()) {
    const d = sample();
    fn(d);
    const x = get(d)[i];
    a.ok(['ALERTE', 'VIGILANCE'].includes(x.status), x.name);
    a.ok(x.info);
  }
});
test('17 indicateurs calculables ou inconnus, janvier comparé à décembre et stock pondéré', () => {
  const d = sample();
  d.stocks[month.key] = { cmvDirect: 100000, init: 500000, final: 700000 };
  const s = R.stats(d, month, clock),
    prev = R.stats(d, R.previous(month), clock);
  const all = R.indicators(s, prev, 75);
  a.equal(all.length, 17);
  for (const [, v] of all) a.ok(v === null || Number.isFinite(v));
  a.equal(all[0][1], null);
  a.equal(all[8][1], (100000 * 365) / 31 / 600000);
  a.equal(all[10][1], null);
});
