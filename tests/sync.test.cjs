const { test } = require('node:test'),
  a = require('node:assert/strict'),
  fs = require('node:fs');
const R = require('../src/core');
require('../src/storage');
require('../src/sync');
test('T10 • séparation RLS, lecture seule et conflits de version en PostgreSQL local', async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  const db = new PGlite();
  const id = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
  try {
    await db.exec(`create schema auth;create role authenticated;create role anon;
 create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select current_setting('app.test_uid')::uuid$$;
 grant usage on schema auth to authenticated;
 insert into auth.users values ('${id(1)}'),('${id(2)}'),('${id(3)}');`);
    await db.exec(fs.readFileSync('supabase/migrations/001_renaissance.sql', 'utf8'));
    await db.exec(
      `insert into renaissance_members values ('${id(10)}','${id(1)}',true),('${id(20)}','${id(2)}',true),('${id(10)}','${id(3)}',false);set role authenticated;`,
    );
    const user = (i) => db.exec(`set app.test_uid='${id(i)}'`);
    const write = (p, n) =>
      db.query('insert into renaissance_versions(pharmacy,revision,prior,payload) values($1,$2,$3,$4)', [
        id(p),
        n,
        n === 1 ? null : n - 1,
        R.pack(R.emptyDB()),
      ]);
    const read = async () => (await db.query('select revision from renaissance_versions')).rows.length;
    await user(1);
    await write(10, 1);
    a.equal(await read(), 1);
    await a.rejects(write(10, 1));
    await a.rejects(write(10, 3));
    await a.rejects(write(20, 1));
    await a.rejects(db.exec('delete from renaissance_versions'));
    await user(2);
    a.equal(await read(), 0);
    await a.rejects(write(10, 2));
    await write(20, 1);
    await user(3);
    a.equal(await read(), 1);
    await a.rejects(write(10, 2));
    await a.rejects(db.exec('update renaissance_members set can_write=true'));
    await db.exec('reset role; set role anon');
    await a.rejects(read());
  } finally {
    await db.close();
  }
});
test('T10 • reprise après perte de réponse, refus du conflit et absence de double envoi', async () => {
  const d = R.emptyDB(),
    data = R.pack(d);
  let rows = [],
    fail = true,
    calls = 0;
  const api = async (path, body) => {
    if (!body) return rows.slice(-1);
    calls++;
    rows.push(body);
    if (fail) throw Error('Coupure');
  };
  const sync = R.replica(api, 'pharmacy');
  await a.rejects(sync.push(0, data), /Coupure/);
  fail = false;
  a.equal(await sync.push(0, data), 1);
  a.equal(calls, 1);
  d.config.nomOfficine = 'Autre copie';
  await a.rejects(sync.push(0, R.pack(d)), /Conflit/);
  a.equal(await sync.push(1, R.pack(d)), 2);
  a.equal((await sync.pull()).revision, 2);
  a.equal(R.cloudConfig, null);
});
