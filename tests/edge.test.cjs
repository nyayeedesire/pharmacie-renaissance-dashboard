const { test } = require('node:test'),
  a = require('node:assert/strict');
const R = require('../src/core');
require('../src/storage');
require('../src/stats');
const date = '2026-12-01',
  p = R.period('2026-12');
const sale = () => ({
  id: 1,
  date,
  tva: 0,
  logiciel: null,
  encaissements: { Espèces: 100 },
  comptes: { Espèces: 'Caisse Espèces' },
  assurances: { INAM: 1000 },
});
const bord = (id) => ({
  id,
  org: 'INAM',
  num: 'IN' + id,
  ech: date,
  date,
  delai: 0,
  montant: 400,
  rejet: 0,
  ajust: 0,
});
test('T10 • conversion de plusieurs bordereaux, charges, anciennes archives et mois', () => {
  const d = R.legacy(),
    v = sale();
  delete v.comptes;
  d.ventes = [v];
  d.assurBords = [bord(1), bord(2)];
  d.archives.push({ date, periode: 'Décembre 2026', ca: 1100, rn: null });
  d.charges.push({
    id: 4,
    cat: 'Charges courantes',
    sub: 'Eau',
    date,
    lib: 'Eau',
    periode: 12,
    paye: 51,
    montant: 120,
    compte: 'Caisse Espèces',
    mode: 'Espèces',
  });
  d.budgets[12] = { ca: 100000 };
  d.tresoReel['Caisse Espèces'] = 49;
  const bytes = JSON.stringify(d);
  a.throws(() => R.decode(bytes));
  const next = R.decode(bytes, (name, list, type) =>
    type === 'month' ? '2026-12' : name.startsWith('Compte') ? list[0] : list[1],
  ).db;
  a.equal(next.archives.length, 1);
  a.equal(next.archives[0].legacy, true);
  a.equal(JSON.stringify(d), bytes);
  const s = R.stats(next, p);
  a.equal(s.cash, 49);
  a.equal(s.unbilled.INAM, 200);
  a.equal(s.credit, 1000);
  a.equal(s.budget.ca, 100000);
  a.equal(s.expenses[0].rest, 69);
  a.equal(s.alerts[6].status, 'OK');
  a.deepEqual(R.decode(R.pack(next)).db, next);
});
test('T05 • une vente ne peut être affectée deux fois', () => {
  const d = R.emptyDB();
  d.ventes = [sale()];
  d.assurBords = [1, 2, 3].map((i) => ({ ...bord(i), liens: { 1: 400 }, externe: false }));
  a.throws(() => R.check(d));
  d.assurBords.pop();
  R.check(d);
});
test('T04 • règlement du solde initial de façon indépendante', () => {
  const d = R.emptyDB();
  d.fournisseursMeta[0].init = 90000;
  d.reglFourn.push({
    id: 2,
    date,
    fourn: 'UBIPHARM',
    piece: 'init:UBIPHARM',
    montant: 25000,
    mode: 'Espèces',
    compte: 'Caisse Espèces',
  });
  a.equal(R.stats(R.check(d), p).debt, 65000);
});
test('T02 • période comptable, paiement et échéance distincts', () => {
  const d = R.emptyDB();
  d.charges = [
    {
      id: 1,
      date,
      periode: '2027-01',
      cat: 'Charges de personnel',
      sub: 'Primes',
      lib: 'Prime',
      montant: 10000,
      ech: '2027-02-01',
    },
  ];
  d.reglCharges = [
    { id: 1, piece: 1, date: '2027-02-01', montant: 3000, mode: 'Espèces', compte: 'Caisse Espèces' },
  ];
  const s = (k) => R.stats(R.check(d), R.period(k));
  a.equal(s('2026-12').chgExpl, 0);
  a.equal(s('2027-01').chgExpl, 10000);
  a.equal(s('2027-01').cash, 0);
  a.equal(s('2027-02').cash, -3000);
});
test('T07 • reprise, dernier franc et échéancier de janvier', () => {
  const p = {
    id: 1,
    ref: 'P',
    dateDebut: '2026-12-05',
    montant: 300001,
    capitalRepris: 100000,
    taux: 0,
    duree: 3,
    mensualite: 100000,
    echeanceJour: 5,
  };
  const s = R.loanState(p, [], '2027-01-10');
  a.equal(s.next, '2027-02-05');
  a.equal(s.due, 0);
  a.equal(s.forecast, 100000);
  a.equal(s.schedule.at(-1).total, 100001);
});
test('T08 • alertes, montants manquants, rapprochements et déficit', () => {
  const d = R.emptyDB();
  const alerts = () => R.stats(d, p, '2026-12-20').alerts;
  a.ok(alerts().every((x) => x.status === 'Non vérifiable'));
  d.ventes = [sale()];
  a.equal(alerts()[6].status, 'Non vérifiable');
  d.tresoReel[p.key] = { 'Caisse Espèces': 99 };
  a.equal(alerts()[6].status, 'ALERTE');
  d.ventes[0].logiciel = 1099;
  a.equal(alerts()[5].status, 'VIGILANCE');
  a.equal(alerts()[9].status, 'ALERTE');
  d.tresoReel[p.key]['Caisse Espèces'] = 100;
  a.equal(alerts()[6].status, 'OK');
});
test('T12 • verrouillage des reports, stock, budget et import', () => {
  const d = R.emptyDB();
  d.ventes = [sale()];
  d.stocks[p.key] = { init: 1, final: 2, frais: 0, ajust: 0, deprec: 0, cmvDirect: 500 };
  R.closeMonth(d, p.key, 'test');
  for (const fn of [
    (x) => (x.ventes[0].date = '2026-11-02'),
    (x) => (x.budgets[p.key] = { ca: 150000 }),
    (x) => (x.stocks[p.key].init = 12),
    (x) => x.ventes.push({ ...sale(), id: 2 }),
    (x) => (x.comptesList[0].init = 20),
  ]) {
    const c = structuredClone(d);
    fn(c);
    a.throws(() => R.protect(d, c));
  }
});
