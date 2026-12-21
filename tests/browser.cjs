const { run } = require('./fixture.cjs'),
  a = require('node:assert/strict'),
  fs = require('node:fs');
const R = require('../src/core');
require('../src/storage');
require('../src/stats');
const out = 'test-results/';
fs.mkdirSync(out, { recursive: true });
const view = (p, fn) => p.evaluate(fn);
const date = '2026-12-01';
async function suite(p, w) {
  const warnings = [];
  p.on('dialog', async (d) => {
    warnings.push(d.message());
    await d.accept(d.message().includes('ROUVRIR') ? 'ROUVRIR' : 'Régularisation du test');
  });
  const choose = async (id, v) => {
    await p.locator('#' + id).selectOption(String(v));
  };
  const button = (s) => p.locator(s).first().click();
  const read = () =>
    p.evaluate(() => JSON.parse(localStorage.getItem('pharmacie_renaissance_db_v2')).data);
  const text = async (s) => (await p.locator(s).first().textContent()).replace(/\s/g, '');
  a.equal(await p.locator('form').count(), 18);
  a.equal(await p.locator('#tblAnalyseRatios tbody tr').count(), 17);
  a.equal(await p.locator('#tblAlertesFull tbody tr').count(), 12);
  if (w < 960) {
    await button('#openDrawer');
    await p.keyboard.press('Escape');
    await button('#moreControls');
    for (const sel of ['#btnExportJson', 'label:has(#inpImportJson)'])
      a.ok(await p.locator(sel).isVisible());
    await button('#moreControls');
  }
  for (const [link, pane] of [
    ['moyen', 'pp-modes'],
    ['ajouter une assurance', 'pp-assur'],
  ]) {
    await button('#pane-vente a:has-text("' + link + '")');
    a.ok(await p.locator('#' + pane).isVisible());
  }
  const sent = new Set();
  async function send(id, fields = {}, reject = false) {
    const result = await p.evaluate(
      async ({ id, fields }) => {
        const f = document.getElementById(id),
          pane = f.closest('.entry-pane');
        document.querySelector('[data-pane="' + pane.id + '"],[data-ppane="' + pane.id + '"]').click();
        for (const [id, val] of Object.entries(fields)) {
          const e = document.getElementById(id);
          if (!e) throw Error('Champ absent ' + id);
          if (e.type === 'checkbox') e.checked = val;
          else e.value = String(val);
          if (e.type !== 'checkbox' && e.value !== String(val)) throw Error(id + ' refuse ' + val);
          e.dispatchEvent(new Event('input', { bubbles: true }));
          e.dispatchEvent(new Event('change', { bubbles: true }));
        }
        if (!f.checkValidity())
          return [...f.querySelectorAll(':invalid')]
            .map((x) => x.id + ' ' + x.validationMessage)
            .join(', ');
        const b = f.querySelector('button[type=submit]');
        b.click();
        for (let i = 0; b.disabled && i < 100; i++) await new Promise((ok) => setTimeout(ok, 10));
        if (b.disabled) return 'soumission suspendue';
        const warn = document.getElementById('warning');
        return warn.hidden ? '' : warn.textContent;
      },
      { id, fields },
    );
    if (reject) a.ok(result, id + ' devrait être refusé');
    else {
      a.equal(result, '', id + ' • ' + result);
      sent.add(id);
    }
  }
  await send('form-param-assur', { pa_nom: 'Assurance test', pa_delai: 0 });
  await send('form-param-fourn', { pf_nom: 'Fournisseur test', pf_delai: 45, pf_init: 50000 });
  await send('form-param-compte', { pc_nom: 'Compte test', pc_init: 0 });
  await send('form-param-mode', { pm_nom: 'Carte cadeau', pm_compte: 'Compte test', pm_direct: true });
  await send('form-param-subcat', { ps_cat: 'Charges de personnel', ps_nom: 'Prime test' });
  await send('form-param-general', { pg_tva: 10, pg_seuil: 1501 });
  await p.reload();
  a.equal(await p.locator('#v_tva').inputValue(), '10');
  a.equal(await p.locator('[data-mode="Carte cadeau"]').count(), 1);
  a.equal(await p.locator('[data-org="Assurance test"]').count(), 1);
  await send('pane-vente', { v_date: '2025-12-15', sale0: 10000, v_tva: 0 });
  a.equal(await p.locator('#yearSelect').inputValue(), '2025');
  await send('pane-vente', { v_date: '2026-12-18', sale0: 25000, v_tva: 0 });
  a.ok((await text('#heroKpis .kpi-val')).startsWith('25000'));
  await choose('filterMode', 'quarter');
  await choose('quarterSelect', 4);
  for (const m of ['quarter', 'year']) {
    await choose('filterMode', m);
    for (const y of [2025, 2026]) {
      await choose('yearSelect', y);
      a.ok((await text('#heroKpis .kpi-val')).startsWith(y === 2025 ? '10000' : '25000'));
    }
  }
  await choose('filterMode', 'custom');
  await p.locator('#fltStart').fill('2025-12-15');
  await p.locator('#fltEnd').fill('2026-12-19');
  a.ok((await text('#heroKpis .kpi-val')).startsWith('35000'));
  await choose('filterMode', 'month');
  await send('pane-achat', {
    a_date: date,
    a_fourn: 'Fournisseur test',
    a_num: 'F-001',
    a_ht: 100000,
    a_ttc: 100000,
  });
  a.equal((await read()).achats[0].ech, '2027-01-15');
  await send('pane-achat', {
    a_date: date,
    a_fourn: 'TEDIS',
    a_num: 'F-001',
    a_ht: 80000,
    a_ttc: 80000,
  });
  await send('pane-regl-f', { rf_date: date, rf_fourn: 'Fournisseur test', rf_montant: 40000 });
  a.equal(await p.evaluate(() => S.debt), 190000);
  await send('form-assur-init', { ai0: 500 });
  await send('form-assur-bord', {
    ab_date: date,
    ab_org: 'Assurance test',
    ab_num: 'B-01',
    ab_montant: 50000,
    ab_ext: true,
  });
  a.equal((await read()).assurBords[0].ech, date);
  await send('form-assur-regl', { ra_date: date, ra_org: 'Assurance test', ra_montant: 20000 });
  await send(
    'pane-charge',
    { c_date: date, c_sub: 'Prime test', c_montant: 10000, c_paye: 15000, c_lib: 'Prime' },
    true,
  );
  a.equal((await read()).charges.length, 0);
  await send('pane-charge', { c_paye: 3000 });
  await button('[data-act=pay]');
  await p.fill('#payDate', date);
  await p.fill('#payValue', '2000');
  await button('#acceptDialog');
  await p.locator('#dialog').waitFor({ state: 'hidden' });
  a.equal(await p.evaluate(() => S.expenses[0].rest), 5000);
  await send('form-new-pret', {
    pr_debut: '2026-11-01',
    pr_banque: 'Banque test',
    pr_objet: 'Travaux',
    pr_montant: 10000000,
  });
  a.equal((await read()).prets[0].mensualite, 315675);
  await send('form-remb-pret', {
    rp_date: date,
    rp_capital: 244842,
    rp_interets: 70833,
    rp_frais: 501,
    rp_assurance: 109,
  });
  a.equal(await p.evaluate(() => S.loans[0].balance), 9755158);
  await button('[data-act=schedule]');
  a.equal(await p.locator('#amortContent tbody tr').count(), 36);
  await button('#btnCloseAmort');
  await send('form-stock', { st_mois: '2026-12', st_cmv_direct: 45000 });
  a.equal(await p.locator('#svgMarges12 rect[data-value="-20000"]').count(), 1);
  await send('form-init-treso', { ti0: 200 });
  await send('form-treso-mvt', {
    tm_date: date,
    tm_type: 'Autres recettes',
    tm_in: 'Compte test',
    tm_montant: 501,
  });
  a.equal(sent.size, 18);
  console.log(w, '• 18 formulaires, filtres, sauvegarde des listes, paiements et prêt');
  await button('#refresh');
  await button('button:has-text("2. GÉNÉRER")');
  a.equal(await p.locator('.rpt-page').count(), 7);
  a.ok((await text('.rpt-page')).includes('25000'));
  a.ok((await text('.rpt-page:nth-child(3)')).includes('Soldeinitial'));
  await button('#btnCloseBilan');
  await p.evaluate(() => {
    window.print = () => {
      window.testPrinted = true;
    };
  });
  await button('button:has-text("3. EXPORTER")');
  await p.waitForFunction(() => window.testPrinted);
  await button('#btnCloseBilan');
  for (const n of [4, 5]) {
    await button('a.btn:has-text("' + n + '. CONSULTER")');
    a.ok(p.url().includes(n === 4 ? 'sec-alertes' : 'sec-exploitation'));
  }
  await button('#btnCloturerMois');
  await choose('archiveType', 'close');
  await button('#acceptDialog');
  await p.locator('#dialog').waitFor({ state: 'hidden' });
  await send('pane-vente', { v_date: date, sale0: 1234 }, true);
  a.equal((await read()).ventes.length, 2);
  await button('[data-act=reopen]');
  await p.waitForFunction(() => DB.archives[0].reopened);
  await button('#tblVentesFull [data-act=edit]');
  await send('pane-vente', { sale0: 10001 });
  a.equal((await read()).ventes.length, 2);
  a.equal((await read()).journal.at(-1).action, 'Correction');
  await button('[data-act=archive]');
  a.ok((await text('.rpt-page')).includes('25000'));
  await button('#btnCloseBilan');
  await p.reload();
  if (w < 960) await button('#moreControls');
  const [download] = await Promise.all([p.waitForEvent('download'), button('#btnExportJson')]);
  const backup = fs.readFileSync(await download.path());
  const current = await read();
  await p.setInputFiles('#inpImportJson', {
    name: 'test.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{}'),
  });
  await p.locator('#warning').waitFor({ state: 'visible' });
  a.deepEqual(await read(), current);
  const blank = await p
    .context()
    .browser()
    .newContext({ viewport: { width: w, height: 810 } });
  const copy = await blank.newPage();
  await copy.route('**/*', (r) =>
    r.request().url().startsWith('http://127.0.0.1') ? r.continue() : r.abort(),
  );
  await copy.goto(p.url());
  copy.setDefaultTimeout(4000);
  await copy.setInputFiles('#inpImportJson', {
    name: 'copie.json',
    mimeType: 'application/json',
    buffer: backup,
  });
  await copy.check('#restoreAgree');
  await copy.click('#acceptDialog');
  await copy.locator('#dialog').waitFor({ state: 'hidden' });
  await copy.reload();
  a.deepEqual(await copy.evaluate(() => DB), current);
  await blank.close();
  a.equal(await p.evaluate(() => document.body.scrollWidth), w);
  console.log(w, '• 6 commandes, clôture, correction, JSON restauré dans un profil neuf');
  await p.context().close();
}
run(async (setup) => {
  for (const w of [1360, 360, 390]) await suite(await setup(w), w);
  const p = await setup(1360);
  await p.setInputFiles('#inpImportExcel', 'files/PHARMACIE_RENAISSANCE_PILOTAGE_FINANCIER.xlsx');
  await p.waitForSelector('#importTotals');
  a.ok((await p.innerText('#importTotals')).replace(/\s/g, '').includes('155399000'));
  await p.click('#acceptDialog');
  await p.waitForFunction(() => DB.ventes.length === 168);
  await p.setInputFiles('#inpImportExcel', 'files/PHARMACIE_RENAISSANCE_PILOTAGE_FINANCIER.xlsx');
  await p.waitForSelector('#importTotals');
  a.match(await p.innerText('#importTotals'), /168 doublon/);
  await p.click('#cancelDialog');
  await p.setInputFiles('#inpImportExcel', {
    name: 'ventes.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Date;TMoney\n01/12/2026;10000'),
  });
  await p.waitForSelector('#importTotals');
  a.ok((await p.innerText('#importTotals')).replace(/\s/g, '').includes('10000'));
  await p.click('#cancelDialog');
  console.log('Excel et CSV dans Chrome');
  const d = R.emptyDB();
  d.fournisseursMeta[0].init = 50000;
  d.achats = Array.from({ length: 140 }, (_, i) => ({
    id: i + 1,
    date,
    ech: date,
    fourn: 'TEDIS',
    num: 'ALPHA-' + String(i).padStart(3, '0'),
    delai: 0,
    montant: 100000,
    ttc: 100000,
    ht: 100000,
    remise: 0,
    frais: 0,
  }));
  d.ventes = [
    {
      id: 1,
      date,
      tva: 0,
      logiciel: null,
      encaissements: { Espèces: 50000 },
      comptes: { Espèces: 'Caisse Espèces' },
      assurances: {},
    },
  ];
  await p.evaluate((bytes) => localStorage.setItem(R.KEY, bytes), R.pack(d));
  await p.reload();
  await p.evaluate(() => {
    focusMonth('2026-12');
    renderAll();
    generateBilanMensuel();
  });
  await p.emulateMedia({ media: 'print' });
  a.equal(
    await p.evaluate(
      () =>
        [...document.querySelectorAll('.rpt-tbl td,.rpt-tbl th')].filter(
          (el) => el.scrollWidth > el.clientWidth + 1,
        ).length,
    ),
    0,
  );
  await p.pdf({ path: out + 'bilan.pdf', format: 'A4', preferCSSPageSize: true, printBackground: true });
  console.log('A4 • 140 pièces');
});
