const { test } = require('node:test'),
  a = require('node:assert/strict');
const R = require('../src/core.js');
require('../src/storage.js');
require('../src/stats.js');
const { emptyDB: db, check, stats, period, addDays, schedule, simulate } = R;
const dt = '2026-12-01',
  dec = period('2026-12'),
  A = 'Caisse Espèces',
  B = 'Banque Principale';
const sale = (date, v, tva = 0) => ({
  id: crypto.randomUUID(),
  date,
  encaissements: { Espèces: v },
  comptes: { Espèces: A },
  assurances: {},
  tva,
  logiciel: null,
});
const stock = (d, v) =>
  (d.stocks['2026-12'] = { cmvDirect: v, init: null, final: null, frais: 0, deprec: 0, ajust: 0 });
const view = (d, p = dec) => stats(check(d), p, '2026-12-31');
const payment = (id, piece, montant, other) => ({
  id,
  piece,
  date: dt,
  mode: 'Espèces',
  compte: A,
  montant,
  ...other,
});
const invoice = (id, fourn, mt) => ({
  id,
  fourn,
  date: dt,
  ech: dt,
  num: 'F-001',
  montant: mt,
  ttc: mt,
  ht: mt,
  remise: 0,
  frais: 0,
  delai: 0,
});
test('T01 • années, trimestres, plage et comparaison janvier', () => {
  const d = db();
  d.ventes.push(sale('2025-12-15', 10000), sale('2026-12-18', 25000));
  for (const [y, n] of [
    ['2025', 10000],
    ['2026', 25000],
  ])
    for (const key of [y, y + '-12', y + '-Q4']) a.equal(view(d, period(key)).ca, n);
  a.equal(view(d, period('2025-12-15', '2026-12-18')).ca, 35000);
  a.equal(view(d, R.previous(period('2027-01'))).ca, 25000);
  a.throws(() => period('2025-02-29', dt));
});
test('T02 • soldes à date et isolation des stocks et objectifs', () => {
  const d = db();
  d.ventes.push(sale('2026-10-15', 20000), sale(dt, 30000));
  d.budgets['2026-12'] = { ca: 150000 };
  stock(d, 70000);
  a.equal(view(d, period('2026-10')).cash, 20000);
  a.equal(view(d).cash, 50000);
  const x = view(d, period('2025-12'));
  a.equal(x.cmv, null);
  a.equal(x.budget.ca, undefined);
  a.equal(view(d, period('2026')).marge, null);
});
test('T03 • HT, coût direct prioritaire, absence, zéro, jours distincts et perte', () => {
  const d = db();
  d.ventes.push(sale(dt, 110000, 0.1));
  a.equal(view(d).cmv, null);
  stock(d, 70000);
  a.equal(view(d).ca, 100000);
  a.equal(view(d).marge, 30000);
  d.ventes = [sale(dt, 20000), sale(dt, 30000)];
  a.equal(view(d).daily, 50000);
  a.equal(view(d).rn, -20000);
  stock(d, 0);
  a.equal(view(d).rn, 50000);
  Object.assign(d.stocks['2026-12'], {
    cmvDirect: null,
    init: 25000,
    final: 20000,
    frais: 600,
    ajust: -200,
  });
  a.equal(view(d).cmv, 5400);
});
test('T04 • un paiement lié au bon fournisseur et au bon exercice', () => {
  const d = db(),
    fourn = 'TEDIS';
  d.achats = [invoice(1, fourn, 100000), invoice(2, 'CPA', 80000)];
  d.reglFourn = [payment(1, 1, 40000, { fourn })];
  a.deepEqual(
    view(d).bills.map((x) => x.rest),
    [60000, 80000],
  );
  a.equal(view(d).debt, 140000);
  a.equal(view(d).cash, -40000);
  a.equal(view(d, period('2027-01')).debt, 140000);
  for (const bad of [2, 999]) {
    d.reglFourn[0].piece = bad;
    a.throws(() => check(d));
  }
  d.achats = [invoice(1, fourn, 20000)];
  d.reglFourn = [payment(1, 1, 5000, { fourn }), payment(2, 1, 10000, { fourn })];
  a.equal(view(d).debt, 5000);
  d.achats.push(invoice(3, fourn, 10000));
  a.throws(() => check(d));
  Object.assign(d.achats[1], { date: '2025-12-01', ech: '2025-12-01' });
  check(d);
});
test('T05 • assurances, balance âgée, ajustement et jours calendaires', () => {
  const d = db();
  d.assurBords = ['INAM', 'SUNU'].map((org, i) => ({
    id: i + 1,
    org,
    date: dt,
    ech: dt,
    montant: 50000 + 20000 * i,
    num: 'B-01',
    delai: 0,
    rejet: 0,
    ajust: 0,
    liens: {},
    externe: true,
  }));
  d.reglAssur = [payment(1, 1, 20000, { org: 'INAM' })];
  a.deepEqual(
    view(d).claims.map((x) => x.rest),
    [30000, 70000],
  );
  a.equal(view(d).lateAss, 100000);
  a.equal(R.sum(view(d).aging), 100000);
  Object.assign(d.assurBords[0], { rejet: 5000, ajust: 1000 });
  a.equal(view(d).credit, 96000);
  a.deepEqual(
    [0, 15, 30, 45, 60, 90].map((n) => addDays(dt, n)),
    [dt, '2026-12-16', '2026-12-31', '2027-01-15', '2027-01-30', '2027-03-01'],
  );
});
test('T06 • le compte d’origine est figé', () => {
  const d = db();
  d.ventes = [sale(dt, 20000)];
  d.modesPaiement[0].compte = B;
  d.ventes.push({ ...sale(dt, 5000), comptes: { Espèces: B } });
  Object.assign(d.comptesList[0], { label: 'Tiroir', active: false });
  a.equal(view(d).accounts[A].balance, 20000);
  a.equal(view(d).accounts[B].balance, 5000);
});
test('T07 • mensualités entières et remboursements partiels', () => {
  const d = db(),
    p = {
      id: 1,
      ref: 'PR1',
      banque: 'Test',
      montant: 10000000,
      taux: 8.5,
      duree: 36,
      dateDebut: '2026-11-01',
      echeanceJour: 25,
      capitalRepris: 0,
      creditTreso: false,
      compteCredit: A,
      mensualite: 315675,
    };
  d.prets.push(p);
  const t = schedule(p);
  a.deepEqual([t[0].capital, t[0].interets, t[0].total], [244842, 70833, 315675]);
  a.equal(
    R.sum(t, (x) => x.capital),
    p.montant,
  );
  const pay = {
    id: 1,
    pretId: 1,
    date: dt,
    periode: '2026-12',
    capital: 244842,
    interets: 70833,
    frais: 1000,
    assurance: 237,
    mode: 'Espèces',
    compte: A,
  };
  d.remboursementsPrets.push(pay);
  a.equal(view(d).loans[0].balance, 9755158);
  a.equal(view(d).chgFin, 72070);
  Object.assign(p, { montant: 300000, taux: 0, duree: 3, mensualite: 100000 });
  Object.assign(pay, { capital: 1000, interets: 0, frais: 0, assurance: 0 });
  a.equal(view(d).loans[0].status, 'Partielle');
  a.equal(view(d).loans[0].due, 99000);
  a.equal(view(d, period('2026-11')).loans[0].due, 0);
  pay.capital = 400000;
  a.throws(() => check(d));
});
test('T08 • charges et direction des flux', () => {
  const d = db();
  d.charges = [
    {
      id: 1,
      date: dt,
      periode: '2026-12',
      cat: 'Charges de personnel',
      sub: 'Salaires',
      lib: 'Paie',
      montant: 10000,
      ech: dt,
    },
  ];
  d.reglCharges = [payment(1, 1, 15000, {})];
  a.throws(() => check(d));
  d.reglCharges = [];
  d.tresoMvts = [
    { id: 1, date: dt, type: 'Autres recettes', montant: 100000, inCompte: '', outCompte: '' },
  ];
  a.throws(() => check(d));
  d.tresoMvts[0].inCompte = A;
  d.tresoMvts.push({
    id: 2,
    date: dt,
    type: 'Transfert interne',
    montant: 10000,
    inCompte: B,
    outCompte: A,
  });
  a.equal(view(d).cash, 100000);
  a.equal(view(d).enc, 100000);
  d.tresoMvts.push({
    id: 3,
    date: dt,
    type: 'Autres sorties',
    montant: 100000,
    inCompte: '',
    outCompte: A,
  });
  a.equal(view(d).cash, 0);
  a.equal(view(d).alerts[10].status, 'ALERTE');
});
test('T11 • simulateur neutre et six leviers sans écriture', () => {
  const d = db();
  d.ventes.push(sale(dt, 50000));
  stock(d, 70000);
  d.tresoMvts.push({
    id: 1,
    date: dt,
    type: 'Autres recettes',
    montant: 5000,
    inCompte: A,
    outCompte: '',
  });
  const s = view(d);
  a.equal(s.rn, -15000);
  a.equal(simulate(s, {}).rn, s.rn);
  a.equal(simulate(s, {}).cash, s.cash);
  Object.assign(s, { achats: 10000, assur: 15000, chgExpl: 1000, debt: 30000, credit: 10000 });
  const saved = JSON.stringify(s);
  for (const k of ['CA', 'Marge', 'Chg', 'Ach', 'DSO', 'Det'])
    a.notDeepEqual(simulate(s, { [k]: 1 }), simulate(s, {}), k);
  a.equal(JSON.stringify(s), saved);
});
test('T12 • clôture, correction et réouverture motivée', () => {
  const d = db();
  stock(d, 0);
  d.ventes.push(sale(dt, 10000));
  R.closeMonth(d, '2026-12', 'test');
  const orig = structuredClone(d);
  a.throws(() => R.closeMonth(d, '2026-12', 'test'));
  a.throws(() => R.reopen(d, '2026-12', '', 'test'));
  d.ventes.push(sale(dt, 500));
  a.throws(() => R.protect(orig, d));
  R.reopen(orig, '2026-12', 'Rectification', 'test');
  orig.ventes.push(sale(dt, 500));
  R.closeMonth(orig, '2026-12', 'test');
  a.equal(orig.archives.length, 2);
  a.equal(orig.archives[0].snapshot.ca, 10000);
  a.equal(orig.archives[1].snapshot.ca, 10500);
});
