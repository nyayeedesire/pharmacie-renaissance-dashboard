const { test } = require('node:test'),
  a = require('node:assert/strict');
const R = require('../src/core.js');
require('../src/storage.js');
const { emptyDB: db, pack, decode, createStore } = R;
test('T10 • restauration atomique v1 et v2, onglets et quota', () => {
  const d = db(),
    A = 'Caisse Espèces';
  d.ventes.push({
    id: 1,
    date: '2026-12-01',
    encaissements: { Espèces: 9000 },
    assurances: {},
    comptes: { Espèces: A },
    logiciel: null,
    tva: 0,
  });
  const data = new Map(),
    io = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
  const s = createStore(io),
    s2 = createStore(io);
  s.save(d);
  const bytes = data.get(R.KEY);
  for (const invalid of [
    '{}',
    '{',
    '{"data":{}}',
    '[]',
    JSON.stringify({ ...d, stocks: null }),
    JSON.stringify({ ...d, ventes: [{}] }),
  ])
    a.throws(() => s.save(decode(invalid).db));
  a.equal(data.get(R.KEY), bytes);
  a.throws(() => s2.save(db()));
  const backup = pack(d);
  a.deepEqual(decode(backup).db, d);
  const old = R.legacy();
  old.ventes = [{ id: 6, date: '2026-12-01', especes: 9000, tva: 0 }];
  const migrate = () => decode(JSON.stringify(old), () => A).db;
  a.equal(migrate().ventes[0].encaissements['Espèces'], 9000);
  a.equal(migrate().ventes.length, 1);
  io.setItem = () => {
    throw Error('quota');
  };
  a.throws(() => s.save(db()));
  a.equal(data.get(R.KEY), bytes);
});
test('T10 • dates, références, doublons et montants invalides', () => {
  const d = db(),
    v = {
      id: 1,
      date: '2026-01-01',
      encaissements: { Espèces: 12 },
      assurances: {},
      comptes: { Espèces: 'Caisse Espèces' },
      tva: 0,
      logiciel: null,
    };
  for (const patch of [
    { date: '2026-02-30' },
    { comptes: {} },
    { encaissements: { Espèces: 1.2 } },
    { tva: -1 },
    { id: null },
  ]) {
    d.ventes = [{ ...v, ...patch }];
    a.throws(() => R.check(d));
  }
  d.ventes = [v, v];
  a.throws(() => R.check(d));
});
