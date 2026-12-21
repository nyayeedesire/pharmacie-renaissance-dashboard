'use strict';
const cfg = {
  nomOfficine: 'pg_nom',
  villePays: 'pg_ville',
  devise: 'pg_devise',
  referentiel: 'pg_ref',
  tvaDefaut: 'pg_tva',
  partFixe: 'pg_partfixe',
  objectifMarge: 'pg_objmarge',
  tresoSeuil: 'pg_seuil',
};
const refs = {
  assurancesList: ['form-param-assur', 'pp-assur', 'pa_nom', { delai: 'pa_delai', init: 'pa_init' }],
  fournisseursMeta: [
    'form-param-fourn',
    'pp-fourn',
    'pf_nom',
    { cat: 'pf_cat', delai: 'pf_delai', init: 'pf_init' },
  ],
  modesPaiement: ['form-param-mode', 'pp-modes', 'pm_nom', { compte: 'pm_compte', direct: 'pm_direct' }],
  comptesList: ['form-param-compte', 'pp-comptes', 'pc_nom', { type: 'pc_type', init: 'pc_init' }],
};
const ops = {
  ventes: ['pane-vente', { date: 'v_date', logiciel: 'v_logiciel' }],
  achats: [
    'pane-achat',
    {
      date: 'a_date',
      fourn: 'a_fourn',
      num: 'a_num',
      ht: 'a_ht',
      ttc: 'a_ttc',
      remise: 'a_remise',
      frais: 'a_frais',
      ech: 'a_ech',
      obs: 'a_obs',
    },
  ],
  reglFourn: [
    'pane-regl-f',
    {
      date: 'rf_date',
      fourn: 'rf_fourn',
      montant: 'rf_montant',
      mode: 'rf_mode',
      compte: 'rf_compte',
      ref: 'rf_ref',
    },
  ],
  assurBords: [
    'form-assur-bord',
    {
      date: 'ab_date',
      org: 'ab_org',
      num: 'ab_num',
      montant: 'ab_montant',
      ech: 'ab_ech',
      rejet: 'ab_rejet',
      ajust: 'ab_ajust',
      externe: 'ab_ext',
    },
  ],
  reglAssur: [
    'form-assur-regl',
    { date: 'ra_date', org: 'ra_org', montant: 'ra_montant', mode: 'ra_mode', compte: 'ra_compte' },
  ],
  charges: [
    'pane-charge',
    {
      date: 'c_date',
      periode: 'c_periode',
      cat: 'c_cat',
      sub: 'c_sub',
      lib: 'c_lib',
      montant: 'c_montant',
      ech: 'c_ech',
      obs: 'c_obs',
    },
  ],
  prets: [
    'form-new-pret',
    {
      ref: 'pr_ref',
      banque: 'pr_banque',
      objet: 'pr_objet',
      montant: 'pr_montant',
      taux: 'pr_taux',
      duree: 'pr_duree',
      mensualite: 'pr_mens',
      dateDebut: 'pr_debut',
      echeanceJour: 'pr_jour',
      capitalRepris: 'pr_deja',
      compteCredit: 'pr_compte',
      creditTreso: 'pr_credit_treso',
    },
  ],
  remboursementsPrets: [
    'form-remb-pret',
    {
      pretId: 'rp_pret',
      date: 'rp_date',
      periode: 'rp_periode',
      capital: 'rp_capital',
      interets: 'rp_interets',
      frais: 'rp_frais',
      assurance: 'rp_assurance',
      mode: 'rp_mode',
      compte: 'rp_compte',
      ref: 'rp_ref',
    },
  ],
  tresoMvts: [
    'form-treso-mvt',
    {
      date: 'tm_date',
      type: 'tm_type',
      outCompte: 'tm_out',
      inCompte: 'tm_in',
      lib: 'tm_lib',
      montant: 'tm_montant',
    },
  ],
};
const stockMap = {
  init: 'st_init',
  final: 'st_final',
  ajust: 'st_ajust',
  frais: 'st_frais',
  deprec: 'st_deprec',
  cmvDirect: 'st_cmv_direct',
};
const read = (map) =>
  Object.fromEntries(
    Object.entries(map).map(([k, id]) => [
      k,
      $(id).type === 'checkbox' ? $(id).checked : $(id).type === 'number' ? num(id) : val(id),
    ]),
  );
function fill(map, x) {
  for (const [k, id] of Object.entries(map)) {
    if ($(id).type === 'checkbox') $(id).checked = !!x[k];
    else set(id, x[k]);
  }
}
function paymentDefault(p) {
  const c = lookup('modesPaiement', val(p + '_mode'))?.compte;
  set(p + '_compte', c || '');
}
function subCats() {
  const cat = val('c_cat');
  select(
    'c_sub',
    (DB.subCats[cat] || [])
      .filter((n) => !DB.inactive.includes(cat + '|' + n))
      .map((n) => [n, DB.aliases[cat + '|' + n] || n]),
  );
  for (const k of ['paye', 'mode', 'compte'])
    $('c_' + k).disabled = cat === R.amort || activeEdit?.k === 'charges';
}
function updateDue(p, reset = false) {
  const a = p === 'a',
    el = $(p + '_ech');
  if (reset) el.dataset.forced = '';
  if (el.dataset.forced) return;
  const partner = lookup(a ? 'fournisseursMeta' : 'assurancesList', val(a ? 'a_fourn' : 'ab_org'));
  if (partner && R.date(val(p + '_date'))) el.value = addDays(val(p + '_date'), partner.delai);
}
function openDocs(p) {
  const a = p === 'rf',
    kind = a ? 'achats' : 'assurBords',
    key = a ? 'fourn' : 'org',
    id = a ? 'rf_num' : 'ra_bord';
  const pool =
    activeEdit?.k === (a ? 'reglFourn' : 'reglAssur')
      ? { ...DB, [activeEdit.k]: DB[activeEdit.k].filter((r) => r.id !== activeEdit.id) }
      : DB;
  const docs = R.documents(pool, kind).filter(
    (x) => x.rest && x[key] === val(p + '_' + key) && (!x.date || x.date <= val(p + '_date')),
  );
  select(
    id,
    docs.length
      ? docs.map((x) => [x.id, [x.num, x.date, F(x.rest)].filter(Boolean).join(' • ')])
      : [['', 'Aucun solde ouvert']],
  );
}
function links() {
  const ext = $('ab_ext').checked;
  const avail = R.unbilled(
    DB,
    val('ab_org'),
    val('ab_date'),
    activeEdit?.k === 'assurBords' ? activeEdit.id : null,
  );
  html(
    'ab_links',
    ext
      ? 'Pièce externe ajoutée aux créances. Vérifiez qu’elle ne recouvre aucune vente du journal.'
      : avail
          .map((v, i) =>
            field(
              v.date + ' • disponible ' + F(v.rest),
              input('link' + i, '', 'min="0" max="' + v.rest + '" data-sale="' + esc(v.id) + '"'),
            ),
          )
          .join('') ||
          'Aucune vente disponible. Pour une créance antérieure, déclarez une pièce hors journal.',
  );
  labels();
}
function salesFields(reset) {
  const before = new Map(
    all('#pane-vente input').map((e) => [
      e.dataset.mode ? 'mode:' + e.dataset.mode : e.dataset.org ? 'ass:' + e.dataset.org : e.id,
      e.value,
    ]),
  );
  const existing = new Map(
    all('#pane-vente [data-mode]').map((e, i) => [
      e.dataset.mode,
      e.value ? val('saleAccount' + i) : null,
    ]),
  );
  const draft = (k, fallback = '') => (reset ? fallback : (before.get(k) ?? fallback));
  const editing = activeEdit?.k === 'ventes';
  const modes = DB.modesPaiement.filter((t) => (t.direct && t.active !== false) || editing);
  html(
    'salesEncInputs',
    field('Date du jour *', '<input id="v_date" type="date" required>') +
      modes
        .map((m, i) => {
          const choices = editing ? DB.comptesList : active('comptesList');
          const n = m.nom,
            account = reset ? m.compte : (existing.get(n) ?? m.compte);
          return field(
            display(m),
            input('sale' + i, draft('mode:' + n), 'min="0" data-mode="' + esc(n) + '"') +
              `<select aria-label="Compte pour ${esc(display(m))}" id="saleAccount${i}">${options([['', 'Choisir le compte'], ...choices], account)}</select>`,
          );
        })
        .join('') +
      field('CA logiciel métier TTC', input('v_logiciel', draft('v_logiciel'))) +
      field(
        'Taux TVA applicable (%)',
        input('v_tva', draft('v_tva', DB.config.tvaDefaut), 'min="0" max="100" required'),
      ),
  );
  $('v_tva').step = 'any';
  set('v_date', draft('v_date', today()));
  html(
    'salesAssurInputs',
    (editing ? DB.assurancesList : active('assurancesList'))
      .map((t, i) =>
        field(
          display(t),
          input('org' + i, draft('ass:' + t.nom), 'min="0" data-org="' + esc(t.nom) + '"'),
        ),
      )
      .join(''),
  );
}
function readSale() {
  const encaissements = {},
    assurances = {},
    comptes = {};
  all('[data-mode]', $('pane-vente')).forEach((el, i) => {
    if (+el.value) {
      encaissements[el.dataset.mode] = +el.value;
      comptes[el.dataset.mode] = val('saleAccount' + i);
    }
  });
  for (const el of all('[data-org]', $('pane-vente')))
    if (+el.value) assurances[el.dataset.org] = +el.value;
  return { encaissements, assurances, comptes, tva: num('v_tva') / 100, logiciel: opt('v_logiciel') };
}
function preview() {
  const v = readSale(),
    t = R.totals(v);
  const cap = num('rp_capital'),
    fin = num('rp_interets') + num('rp_frais') + num('rp_assurance');
  for (const [name, value] of Object.entries({
    comptant: t.comp,
    assur: t.assur,
    total: t.total,
    ht: t.ht,
    ecart: v.logiciel == null ? null : t.total - v.logiciel,
    achat_net: num('a_ttc') - num('a_remise') + num('a_frais'),
    rp_tot: cap + fin,
    rp_cap: cap,
    rp_fin: fin,
  }))
    txt('pv_' + name, F(value));
  txt('pv_pct_c', P(ratio(t.comp, t.total)));
  txt('pv_pct_a', P(ratio(t.assur, t.total)));
  const p = read(ops.prets[1]);
  let lines = [];
  if (p.montant > 0 && p.duree > 0 && p.duree <= 1200 && R.date(p.dateDebut))
    try {
      lines = R.schedule(p);
    } catch {}
  txt('pv_pr_mens', F(lines[0]?.total));
  txt('pv_pr_tot', F(sum(lines, (x) => x.total)));
  txt('pv_pr_int', F(sum(lines, (x) => x.interets)));
}
function loadStock() {
  fill(stockMap, DB.stocks[val('st_mois')] || {});
}
function syncForms(reset = false) {
  salesFields(reset);
  for (const [k, ids] of Object.entries({
    assurancesList: ['ab_org', 'ra_org'],
    fournisseursMeta: ['a_fourn', 'rf_fourn'],
    modesPaiement: ['rf_mode', 'ra_mode', 'c_mode', 'rp_mode'],
    comptesList: ['rf_compte', 'ra_compte', 'c_compte', 'rp_compte', 'pr_compte', 'pm_compte'],
  })) {
    for (const id of ids) {
      const settling = ['rf_fourn', 'ra_org'].includes(id);
      const items =
        activeEdit || settling
          ? DB[k].map((t) => [t.nom, display(t) + (t.active === false ? ' (inactif)' : '')])
          : active(k);
      select(id, items);
    }
  }
  for (const n of ['tm_out', 'tm_in']) select(n, [['', '—'], ...active('comptesList')]);
  for (const k of ['c_cat', 'ps_cat']) select(k, Object.keys(DB.subCats));
  select(
    'rp_pret',
    DB.prets.map((p) => [p.id, p.ref + ' • ' + p.banque]),
  );
  if (reset) {
    for (const id of [
      'a_date',
      'rf_date',
      'ab_date',
      'ra_date',
      'c_date',
      'tm_date',
      'pr_debut',
      'rp_date',
    ])
      set(id, today());
    for (const id of ['st_mois', 'c_periode', 'rp_periode']) set(id, month(today()));
    loadStock();
    for (const p of ['rf', 'c', 'ra', 'rp']) paymentDefault(p);
  }
  for (const p of ['a', 'ab']) updateDue(p, reset);
  for (const p of ['rf', 'ra']) openDocs(p);
  html(
    'assurInitInputs',
    DB.assurancesList
      .map((t, i) =>
        field(display(t), input('ai' + i, t.init, 'min="0" data-ainit="' + esc(t.nom) + '"')),
      )
      .join(''),
  );
  html(
    'tresoInitInputs',
    DB.comptesList
      .map((t, i) => field(display(t), input('ti' + i, t.init, 'data-tinit="' + esc(t.nom) + '"')))
      .join('') + field('Seuil d’alerte', input('ti_seuil', DB.config.tresoSeuil)),
  );
  fill(cfg, DB.config);
  set('partFixeInput', DB.config.partFixe);
  links();
  subCats();
  preview();
  labels();
}
function operation(k, id) {
  const x = { ...read(ops[k][1]), id };
  if (k === 'ventes') Object.assign(x, readSale());
  if (k === 'achats') x.montant = x.ttc - x.remise + x.frais;
  if (k === 'assurBords') {
    x.uid = activeEdit?.record?.uid || 'BRD-' + String(id).slice(0, 8);
    x.liens = Object.fromEntries(
      all('[data-sale]')
        .filter((el) => +el.value)
        .map((el) => [el.dataset.sale, +el.value]),
    );
  }
  if (k === 'achats' || k === 'assurBords') x.delai = R.days(x.date, x.ech);
  if (k === 'reglFourn' || k === 'reglAssur') {
    const buy = k === 'reglFourn';
    const doc = R.documents(DB, buy ? 'achats' : 'assurBords').find(
      (t) => String(t.id) === val(buy ? 'rf_num' : 'ra_bord'),
    );
    assert(doc, 'Sélectionnez une pièce ouverte.');
    x.piece = doc.id;
    x[buy ? 'num' : 'bord'] = doc.num;
  }
  if (k === 'prets') {
    x.ref ||= 'PRET-' + String(id).slice(0, 8);
    x.mensualite ||= Math.round(R.calcMensualite(x.montant, x.taux, x.duree));
    assert(!x.capitalRepris || !x.creditTreso, 'Pour une reprise, décochez le crédit en trésorerie.');
  }
  if (k === 'remboursementsPrets') x.pretId = DB.prets.find((t) => String(t.id) === x.pretId)?.id;
  return x;
}
function hasLinks(k, id) {
  return (
    (k === 'prets' && DB.remboursementsPrets.some((x) => x.pretId === id)) ||
    (k === 'ventes' && DB.assurBords.some((x) => x.liens[id])) ||
    (['achats', 'assurBords', 'charges'].includes(k) &&
      DB[{ achats: 'reglFourn', assurBords: 'reglAssur', charges: 'reglCharges' }[k]].some(
        (x) => x.piece === id,
      ))
  );
}
function editNotice(k, record, form) {
  assert(!activeEdit, 'Terminez la correction en cours.');
  activeEdit = { k, id: record.id, record, form };
  $(form).insertAdjacentHTML(
    'afterbegin',
    '<div class="rpt-box" id="editMsg">Correction en cours • le bouton d’enregistrement remplacera cette ligne. ' +
      btn('cancelEdit', 'Annuler la modification') +
      '</div>',
  );
  $(form).scrollIntoView({ block: 'center' });
}
function finish(form) {
  $('editMsg')?.remove();
  activeEdit = null;
  $(form).reset();
  const now = today();
  for (const el of all('input[type=date]', $(form))) el.value = el.id === 'c_ech' ? '' : now;
  for (const el of all('input[type=month]', $(form))) el.value = month(now);
  if (form === 'pane-vente') salesFields(true);
  if (form === 'form-treso-mvt') $('tm_type').onchange();
  if (form === 'pane-achat') updateDue('a', true);
  if (form === 'form-assur-bord') updateDue('ab', true);
  syncForms();
  for (const p of ['rf', 'c', 'ra', 'rp']) if ($(form).contains($(p + '_mode'))) paymentDefault(p);
}
function editOperation(k, record) {
  if (k === 'reglCharges') return payExpense(record.piece, record);
  assert(!record.legacyLoan, 'Annulez la ligne historique puis utilisez le module bancaire.');
  assert(!hasLinks(k, record.id), 'Corrigez ou annulez d’abord les règlements ou pièces liés.');
  const [form, map] = ops[k];
  const pane = $(form).closest('.entry-pane');
  document.querySelector('[data-pane="' + pane.id + '"]').click();
  editNotice(k, record, form);
  syncForms();
  fill(map, record);
  if (k === 'tresoMvts') $('tm_type').onchange();
  if (k === 'charges') {
    subCats();
    set('c_sub', record.sub);
  }
  if (k === 'ventes') {
    set('v_tva', record.tva * 100);
    all('[data-mode]', $('pane-vente')).forEach((el, i) => {
      el.value = record.encaissements[el.dataset.mode] ?? '';
      if (el.value) set('saleAccount' + i, record.comptes[el.dataset.mode]);
    });
    for (const el of all('[data-org]', $('pane-vente')))
      el.value = record.assurances[el.dataset.org] ?? '';
  }
  if (k === 'assurBords') {
    links();
    for (const el of all('[data-sale]')) el.value = record.liens[el.dataset.sale] ?? '';
  }
  for (const p of ['rf', 'ra']) openDocs(p);
  if (k === 'reglFourn') set('rf_num', record.piece);
  if (k === 'reglAssur') set('ra_bord', record.piece);
  preview();
}
function payExpense(id, old) {
  const doc = R.documents(DB, 'charges').find((t) => String(t.id) === String(id));
  assert(doc, 'Charge inconnue.');
  const modes = active('modesPaiement');
  modal(
    'Règlement • ' + doc.lib,
    field(
      'Date',
      '<input type="date" required id="payDate" value="' + esc(old?.date || today()) + '">',
    ) +
      field(
        'Montant • reste ' + F(doc.rest),
        input('payValue', old?.montant ?? doc.rest, 'min="1" required'),
      ) +
      field('Mode', '<select id="pay_mode">' + options(modes, old?.mode) + '</select>') +
      field(
        'Compte',
        '<select id="pay_compte">' +
          options(active('comptesList'), old?.compte || modes[0]?.compte) +
          '</select>',
      ),
    'Enregistrer',
    async () => {
      const r = {
        id: old?.id || uid(),
        piece: doc.id,
        montant: num('payValue'),
        mode: val('pay_mode'),
        compte: val('pay_compte'),
        date: val('payDate'),
      };
      await commit(
        (d) => {
          if (old) {
            d.reglCharges[d.reglCharges.findIndex((x) => x.id === old.id)] = r;
            R.trace(d, 'Correction', 'reglCharges', old, r, why(), author);
          } else d.reglCharges.push(r);
        },
        { focus: r.date },
      );
    },
  );
  $('pay_mode').onchange = () => paymentDefault('pay');
}
function submit(id, run) {
  $(id).onsubmit = guard(async (e) => {
    e.preventDefault();
    assert(!activeEdit || activeEdit.form === id, 'Terminez la correction en cours.');
    const button = $(id).querySelector('[type=submit]');
    button.disabled = true;
    try {
      await run();
    } finally {
      button.disabled = false;
    }
  });
}
function registerForms() {
  for (const [k, [form]] of Object.entries(ops))
    submit(form, async () => {
      const before = activeEdit?.record;
      const x = operation(k, before?.id || uid());
      if (
        k === 'prets' &&
        x.creditTreso &&
        DB.tresoMvts.some(
          (m) => m.type === 'Emprunts reçus' && m.date === x.dateDebut && m.montant === x.montant,
        )
      )
        throw Error('Un ancien mouvement correspond déjà au déblocage. Vérifiez la trésorerie.');
      if (
        !before &&
        ['reglFourn', 'reglAssur', 'reglCharges', 'remboursementsPrets', 'ventes'].includes(k)
      ) {
        const alike = DB[k].some(
          (t) =>
            t.date === x.date &&
            (k === 'ventes'
              ? R.fingerprint(x) === R.fingerprint(t)
              : k === 'remboursementsPrets'
                ? t.pretId === x.pretId && t.capital === x.capital && R.finance(t) === R.finance(x)
                : t.piece === x.piece && t.montant === x.montant),
        );
        if (
          alike &&
          !confirm(
            'Une opération identique existe déjà. Confirmez-vous une seconde opération distincte ?',
          )
        )
          abort();
      }
      await commit(
        (d) => {
          if (before) {
            d[k][d[k].findIndex((t) => t.id === x.id)] = x;
            R.trace(d, 'Correction', k, before, x, why(), author);
          } else {
            d[k].push(x);
            if (k === 'charges' && x.cat !== R.amort) {
              const n = opt('c_paye') ?? x.montant;
              if (n)
                d.reglCharges.push({
                  id: uid(),
                  date: x.date,
                  piece: x.id,
                  mode: val('c_mode'),
                  compte: val('c_compte'),
                  montant: n,
                });
            }
          }
        },
        { focus: opDate(x) },
      );
      finish(form);
    });
  for (const [k, [form, , id, map]] of Object.entries(refs))
    submit(form, async () => {
      const name = val(id),
        old = activeEdit?.record;
      const x = { ...(old || { nom: name }), ...read(map), label: name };
      await commit((d) => {
        if (old) {
          d[k][d[k].findIndex((t) => t.nom === old.nom)] = x;
          R.trace(d, 'Modification', k, old, x, why(), author);
        } else d[k].push(x);
        d.fournisseursList = d.fournisseursMeta.map((t) => t.nom);
      });
      finish(form);
    });
  submit('form-param-general', async () => {
    const config = read(cfg);
    await commit(
      (d) => {
        R.trace(d, 'Paramètres', 'config', d.config, config, 'Mise à jour des paramètres', author);
        d.config = config;
        d.tresoSeuil = config.tresoSeuil;
      },
      { sync: true },
    );
    set('v_tva', config.tvaDefaut);
    preview();
  });
  submit('form-param-subcat', async () => {
    const cat = val('ps_cat'),
      name = val('ps_nom');
    assert(name, 'Nom manquant.');
    await commit((d) => d.subCats[cat].push(name), { sync: true });
    set('ps_nom', '');
  });
  submit('form-stock', async () => {
    const key = val('st_mois'),
      x = read(stockMap);
    for (const k of ['init', 'final', 'cmvDirect']) x[k] = opt(stockMap[k]);
    await commit(
      (d) => {
        const old = d.stocks[key];
        if (old) R.trace(d, 'Modification', 'stocks ' + key, old, x, why(), author);
        d.stocks[key] = x;
      },
      { focus: key },
    );
  });
  for (const [form, k, p] of [
    ['form-assur-init', 'assurancesList', 'ai'],
    ['form-init-treso', 'comptesList', 'ti'],
  ])
    submit(form, async () => {
      await commit(
        (d) => {
          const prev = clone(d[k]);
          d[k].forEach((t, i) => (t.init = num(p + i)));
          if (p === 'ti') d.config.tresoSeuil = d.tresoSeuil = num('ti_seuil');
          R.trace(d, 'Soldes initiaux', k, prev, d[k], 'Saisie des soldes de départ', author);
        },
        { sync: true },
      );
    });
}
