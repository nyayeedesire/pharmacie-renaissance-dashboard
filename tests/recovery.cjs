const { run } = require('./fixture.cjs'),
  a = require('node:assert/strict');
const R = require('../src/core');
require('../src/storage');
run(async (setup) => {
  const p = await setup(390);
  p.on('dialog', (d) => d.accept('Rectification'));
  const prior = R.legacy();
  prior.ventes.push({ id: 12, date: '2026-12-01', especes: 20000, tva: 0 });
  prior.budgets[12] = { ca: 150000 };
  const raw = JSON.stringify(prior);
  await p.evaluate((raw) => localStorage.setItem(R.OLD, raw), raw);
  await p.reload();
  a.ok(await p.locator('#recovery').isVisible());
  await p.click('[data-act=migrate]');
  await p.selectOption('#answer', 'Caisse Espèces');
  await p.click('#acceptDialog');
  await p.fill('#answer', '2026-12');
  await p.click('#acceptDialog');
  await p.check('#restoreAgree');
  await p.click('#acceptDialog');
  await p.locator('#dialog').waitFor({ state: 'hidden' });
  await p.reload();
  a.equal(await p.evaluate(() => localStorage.getItem(R.OLD)), raw);
  a.equal(await p.evaluate(() => DB.ventes.length), 1);
  await p.click('[data-ppane="pp-modes"]');
  await p.click('#tblParamModes [data-act=editRef][data-key="Espèces"]');
  await p.selectOption('#pm_compte', 'Banque Principale');
  await p.fill('#pm_nom', 'Comptant');
  await p.click('#form-param-mode button[type=submit]');
  await p.waitForFunction(() => DB.modesPaiement[0].label === 'Comptant');
  a.equal(await p.inputValue('#saleAccount0'), 'Banque Principale');
  await p.fill('#v_date', '2026-12-02');
  await p.fill('#sale0', '5000');
  await p.click('#pane-vente button[type=submit]');
  await p.waitForFunction(() => DB.ventes.length === 2);
  await p.click('#tblParamModes [data-act=toggle][data-key="Espèces"]');
  await p.waitForFunction(() => DB.modesPaiement[0].active === false);
  await p.reload();
  a.deepEqual(
    await p.evaluate(() => [
      S.accounts['Caisse Espèces'].balance,
      S.accounts['Banque Principale'].balance,
    ]),
    [20000, 5000],
  );
  a.equal(await p.locator('[data-mode="Espèces"]').count(), 0);
  await p.click('[data-ppane="pp-modes"]');
  await p.click('#tblParamModes [data-act=toggle][data-key="Espèces"]');
  await p.waitForFunction(() => DB.modesPaiement[0].active === true);
  await p.click('[data-pane=pane-achat]');
  await p.fill('#a_date', '2026-12-02');
  await p.fill('#a_ech', '2026-12-28');
  await p.selectOption('#a_fourn', 'TEDIS');
  a.equal(await p.inputValue('#a_ech'), '2026-12-28');
  await p.click('#a_auto');
  a.equal(await p.inputValue('#a_ech'), '2027-01-01');
  console.log(
    'V1 intacte, rapprochement, compte conservé, renommage, désactivation, réactivation et échéance manuelle',
  );
  const second = await setup(390, p.context());
  const bytes = await p.evaluate(() => localStorage.getItem(R.KEY));
  await p.evaluate(async () => {
    await commit((d) => (d.config.tresoSeuil = 2));
  });
  const outcome = await second.evaluate(async () => {
    try {
      await commit((d) => (d.config.tresoSeuil = 3));
      return false;
    } catch (e) {
      return e.message;
    }
  });
  a.match(outcome, /onglet/);
  await second.close();
  await p.evaluate(() => localStorage.setItem(R.KEY, '{'));
  await p.reload();
  a.ok(await p.locator('#recovery').isVisible());
  await p.click('#pane-vente button[type=submit]');
  a.equal(await p.evaluate(() => localStorage.getItem(R.KEY)), '{');
  await p.setInputFiles('#inpImportJson', {
    name: 'copie.json',
    mimeType: 'application/json',
    buffer: Buffer.from(bytes),
  });
  await p.check('#restoreAgree');
  await p.click('#acceptDialog');
  await p.locator('#dialog').waitFor({ state: 'hidden' });
  a.equal(await p.evaluate(() => DB.ventes.length), 2);
  console.log('Écriture concurrente bloquée, stockage corrompu protégé et restauration réussie');
});
