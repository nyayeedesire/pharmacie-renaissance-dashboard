'use strict';
(function (R) {
  const STORAGE_KEY = 'pharmacie_renaissance_db_v1';
  const MOIS_FR = [
    'Janvier',
    'Février',
    'Mars',
    'Avril',
    'Mai',
    'Juin',
    'Juillet',
    'Août',
    'Septembre',
    'Octobre',
    'Novembre',
    'Décembre',
  ];

  const DEFAULT_SUB_CATS = {
    'Charges de personnel': ['Salaires', 'Primes', 'Charges sociales', 'Indemnités'],
    'Charges immobilières': ['Loyer', 'Entretien des locaux', 'Réparations'],
    'Charges courantes': [
      'Électricité',
      'Eau',
      'Internet',
      'Téléphone',
      'Carburant',
      'Fournitures de bureau',
      "Fournitures d'entretien",
      'Emballages',
      'Transport',
      'Maintenance',
      'Assurances',
      'Honoraires',
      'Publicité',
      'Formation',
    ],
    'Charges financières': [
      "Intérêts d'emprunts",
      'Frais bancaires',
      'Frais & assurances emprunt',
      'Autres frais financiers',
    ],
    'Obligations fiscales': ['Impôts', 'Taxes', 'Autres contributions'],
    'Dotations aux amortissements': ['Amortissements matériel & aménagements'],
    'Impôt sur le résultat': ['Acompte IS / IMF'],
  };

  const DEFAULT_ASSURANCES = [
    { nom: 'INAM', delai: 60, init: 0 },
    { nom: 'AMU', delai: 60, init: 0 },
    { nom: 'SUNU', delai: 45, init: 0 },
    { nom: 'GRAS SAVOYE', delai: 45, init: 0 },
    { nom: 'ARMEE', delai: 90, init: 0 },
    { nom: 'AED', delai: 45, init: 0 },
    { nom: 'CDE', delai: 45, init: 0 },
  ];

  const DEFAULT_FOURNISSEURS = [
    { nom: 'UBIPHARM', cat: 'Gros fournisseur', delai: 30, init: 0 },
    { nom: 'UNIPHART', cat: 'Gros fournisseur', delai: 30, init: 0 },
    { nom: 'TEDIS', cat: 'Gros fournisseur', delai: 30, init: 0 },
    { nom: 'SOTOMED', cat: 'Gros fournisseur', delai: 30, init: 0 },
    { nom: 'CPA', cat: 'Gros fournisseur', delai: 45, init: 0 },
    { nom: 'LABO PHARMA TOGO', cat: 'Petit fournisseur', delai: 15, init: 0 },
    { nom: 'DISTRI MED', cat: 'Petit fournisseur', delai: 15, init: 0 },
  ];

  const DEFAULT_COMPTES = [
    { nom: 'Caisse Espèces', type: 'Caisse', init: 0 },
    { nom: 'Compte TMoney', type: 'Mobile Money', init: 0 },
    { nom: 'Compte Flooz', type: 'Mobile Money', init: 0 },
    { nom: 'Banque Principale', type: 'Banque', init: 0 },
    { nom: 'Autres Disponibilités', type: 'Autre', init: 0 },
  ];

  const DEFAULT_MODES = [
    { nom: 'Espèces', direct: true, compte: 'Caisse Espèces' },
    { nom: 'TMoney', direct: true, compte: 'Compte TMoney' },
    { nom: 'Flooz', direct: true, compte: 'Compte Flooz' },
    { nom: 'Virement bancaire', direct: false, compte: 'Banque Principale' },
    { nom: 'Chèque', direct: false, compte: 'Banque Principale' },
    { nom: 'Carte bancaire', direct: true, compte: 'Banque Principale' },
    { nom: 'Autre', direct: true, compte: 'Autres Disponibilités' },
  ];

  const DEFAULT_CONFIG = {
    nomOfficine: 'PHARMACIE RENAISSANCE',
    villePays: 'Lomé, Togo',
    devise: 'FCFA',
    referentiel: 'SYSCOHADA Révisé',
    tvaDefaut: 0,
    partFixe: 75,
    objectifMarge: 28,
    tresoSeuil: 3000000,
  };

  function clone(x) {
    return JSON.parse(JSON.stringify(x));
  }

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function legacy() {
    return {
      config: clone(DEFAULT_CONFIG),
      assurancesList: clone(DEFAULT_ASSURANCES),
      fournisseursMeta: clone(DEFAULT_FOURNISSEURS),
      fournisseursList: DEFAULT_FOURNISSEURS.map((f) => f.nom),
      modesPaiement: clone(DEFAULT_MODES),
      comptesList: clone(DEFAULT_COMPTES),
      subCats: clone(DEFAULT_SUB_CATS),
      ventes: [],
      achats: [],
      reglFourn: [],
      assurInit: {},
      assurBords: [],
      reglAssur: [],
      charges: [],
      prets: [],
      remboursementsPrets: [],
      stocks: {},
      tresoInit: {},
      tresoReel: {},
      tresoSeuil: 3000000,
      tresoMvts: [],
      budgets: {},
      archives: [],
    };
  }

  // Helpers rétrocompatibles pour lire une vente (nouveau format map OU ancien format champs fixes)
  const LEGACY_ENC_MAP = { Espèces: 'especes', TMoney: 'tmoney', Flooz: 'flooz', Autre: 'autres' };
  const LEGACY_ASS_MAP = {
    INAM: 'inam',
    AMU: 'amu',
    SUNU: 'sunu',
    'GRAS SAVOYE': 'gras',
    ARMEE: 'armee',
    AED: 'aed',
    CDE: 'cde',
  };

  function getVenteEncObj(v) {
    const out = {};
    if (v.encaissements && typeof v.encaissements === 'object') {
      Object.entries(v.encaissements).forEach(([k, val]) => {
        out[k] = (out[k] || 0) + (Number(val) || 0);
      });
    } else {
      Object.entries(LEGACY_ENC_MAP).forEach(([label, fk]) => {
        if (Number(v[fk]) > 0) out[label] = Number(v[fk]);
      });
    }
    return out;
  }

  function getVenteAssurObj(v) {
    const out = {};
    if (v.assurances && typeof v.assurances === 'object') {
      Object.entries(v.assurances).forEach(([k, val]) => {
        out[k] = (out[k] || 0) + (Number(val) || 0);
      });
    } else {
      Object.entries(LEGACY_ASS_MAP).forEach(([label, fk]) => {
        if (Number(v[fk]) > 0) out[label] = Number(v[fk]);
      });
    }
    return out;
  }

  function getVenteTotals(v) {
    const enc = getVenteEncObj(v);
    const ass = getVenteAssurObj(v);
    const comp = Object.values(enc).reduce((s, x) => s + x, 0);
    const assur = Object.values(ass).reduce((s, x) => s + x, 0);
    return { enc, ass, comp, assur, total: comp + assur, ht: Math.round((comp + assur) / (1 + v.tva)) };
  }
  // Calcul mensualité emprunt (annuité constante)
  function calcMensualite(principal, tauxAnnuelPct, dureeMois) {
    if (!principal || !dureeMois || dureeMois <= 0) return 0;
    const r = (tauxAnnuelPct || 0) / 100 / 12;
    if (r === 0) return principal / dureeMois;
    return (principal * (r * Math.pow(1 + r, dureeMois))) / (Math.pow(1 + r, dureeMois) - 1);
  }
  const KEY = 'pharmacie_renaissance_db_v2';
  const rows = [
    'ventes',
    'achats',
    'reglFourn',
    'assurBords',
    'reglAssur',
    'charges',
    'reglCharges',
    'prets',
    'remboursementsPrets',
    'tresoMvts',
  ];
  const lists = ['assurancesList', 'fournisseursMeta', 'comptesList', 'modesPaiement'];
  const monthly = ['stocks', 'budgets', 'tresoReel'];
  const amort = 'Dotations aux amortissements';
  const incoming = ['Autres créances recouvrées', 'Apports', 'Autres recettes'];
  const outgoing = ['Investissements', 'Prélèvements', 'Autres sorties'];
  const transfer = 'Transfert interne';
  const emptyDB = () => ({
    ...legacy(),
    version: 2,
    reglCharges: [],
    journal: [],
    aliases: {},
    inactive: [],
  });
  const sum = (xs, f = (x) => x) => xs.reduce((s, x) => s + f(x), 0);
  const uid = () => crypto.randomUUID();
  const norm = (s) =>
    String(s)
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ');
  const pad = (x) => String(x).padStart(2, '0');
  const month = (dt) => dt.slice(0, 7);
  const today = () => new Date().toISOString().slice(0, 10);
  const stamp = (dt) => Date.parse(dt + 'T00:00:00Z');
  const days = (a, b) => (stamp(b) - stamp(a)) / 86400000;
  const addDays = (dt, n) => new Date(stamp(dt) + 86400000 * n).toISOString().slice(0, 10);
  const shift = (key, n) =>
    new Date(Date.UTC(+key.slice(0, 4), +key.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7);
  const end = (k) => addDays(shift(k, 1) + '-01', -1);
  const date = (x) =>
    typeof x === 'string' &&
    /^[1-9]\d{3}-\d\d-\d\d$/.test(x) &&
    Number.isFinite(stamp(x)) &&
    addDays(x, 0) === x;
  const ym = (x) => typeof x === 'string' && date(x + '-01');
  const inside = (p, dt) => dt >= p.start && dt <= p.end;
  const opDate = (x) => x.dateDebut || x.date;
  const booked = (x) => (x.periode === month(x.date) ? x.date : x.periode + '-01');
  const display = (x) => x.label || x.nom;
  const current = (d, k) => d.archives.find((a) => a.key === k && a.closed && !a.reopened);
  function assert(ok, msg = 'Format de sauvegarde invalide') {
    if (!ok) throw new Error(msg);
  }
  function period(key, last) {
    let start = key,
      stop = last;
    if (!last) {
      let first = key,
        n = 1;
      if (/^\d{4}$/.test(key)) {
        first = key + '-01';
        n = 12;
      }
      if (/^\d{4}-Q[1-4]$/.test(key)) {
        first = key.slice(0, 4) + '-' + pad(3 * Number(key.at(-1)) - 2);
        n = 3;
      }
      assert(ym(first), 'Mois invalide');
      start = first + '-01';
      stop = end(shift(first, n - 1));
    }
    assert(
      date(start) && date(stop) && start <= stop,
      'Choisissez deux dates dans l’ordre du calendrier.',
    );
    const keys = [];
    for (let k = month(start); k <= month(stop); k = shift(k, 1)) {
      assert(keys.length < 1200, 'Période supérieure à 100 ans');
      keys.push(k);
    }
    const full = start.endsWith('-01') && end(month(stop)) === stop;
    return {
      start,
      end: stop,
      keys,
      full,
      key: full && keys.length === 1 ? keys[0] : null,
      days: days(start, stop) + 1,
    };
  }
  const previous = (p) =>
    p.full
      ? period(shift(month(p.start), -p.keys.length) + '-01', addDays(p.start, -1))
      : period(addDays(p.start, -p.days), addDays(p.start, -1));
  function schedule(p) {
    let cap = p.montant;
    const normal = p.mensualite || Math.round(calcMensualite(cap, p.taux, p.duree));
    const list = [];
    for (let i = 1; i <= p.duree && cap > 0; i++) {
      const interets = Math.round((cap * p.taux) / 1200);
      const capital = i === p.duree ? cap : Math.min(cap, normal - interets);
      assert(capital >= 0, 'Mensualité inférieure aux intérêts.');
      cap -= capital;
      list.push({
        date: shift(month(p.dateDebut), i) + '-' + pad(p.echeanceJour),
        capital,
        interets,
        total: capital + interets,
        balance: cap,
      });
    }
    return list;
  }
  // Les soldes de départ sont des pièces distinctes, sans échéance inventée.
  function documents(d, kind, at = '9999-12-31') {
    const ass = kind === 'assurBords',
      charge = kind === 'charges',
      field = ass ? 'org' : 'fourn';
    const items = d[kind].filter((x) => x.date <= at && (!charge || x.cat !== amort));
    if (!charge)
      for (const t of d[ass ? 'assurancesList' : 'fournisseursMeta'])
        if (t.init)
          items.push({
            initial: true,
            id: 'init:' + t.nom,
            [field]: t.nom,
            num: 'Solde initial',
            montant: t.init,
          });
    const payments = d[ass ? 'reglAssur' : charge ? 'reglCharges' : 'reglFourn'];
    const paid = new Map();
    for (const r of payments) if (r.date <= at) paid.set(r.piece, (paid.get(r.piece) || 0) + r.montant);
    return items.map((x) => {
      const net = x.montant - (x.rejet || 0) + (x.ajust || 0),
        amount = paid.get(x.id) || 0;
      return { ...x, paid: amount, rest: net - amount };
    });
  }
  function unbilled(d, org, at, ignore) {
    const used = new Map();
    for (const b of d.assurBords)
      if (b.org === org && b.id !== ignore && b.date <= at)
        for (const [k, v] of Object.entries(b.liens)) used.set(k, (used.get(k) || 0) + v);
    return d.ventes
      .filter((x) => x.date <= at && x.assurances[org])
      .map((x) => ({ ...x, rest: x.assurances[org] - (used.get(String(x.id)) || 0) }))
      .filter((x) => x.rest !== 0);
  }
  function trace(d, action, kind, before, after, reason, author) {
    assert(reason?.trim(), 'Précisez un motif.');
    d.journal.push({
      at: new Date().toISOString(),
      author: author || 'Utilisateur local',
      action,
      kind,
      reason,
      before: clone(before ?? null),
      after: clone(after ?? null),
    });
  }
  function protect(before, after, allowReopen = false) {
    const locked = before.archives.filter((a) => a.closed && !a.reopened);
    const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    for (const a of locked) {
      const key = a.key;
      const copy = after.archives.find((x) => x.id === a.id);
      if (allowReopen && copy?.reopened && eq({ ...copy, reopened: undefined }, a)) continue;
      const lock = (ok) => assert(ok, 'Mois clôturé (' + key + '). Réouvrez-le avant la modification.');
      lock(eq(copy, a));
      // Un mouvement antérieur change également le report d’un mois clôturé.
      const filter = (x) => month(opDate(x)) <= key || (x.periode && x.periode <= key);
      for (const k of rows) lock(eq(before[k].filter(filter), after[k].filter(filter)));
      for (const k of monthly) lock(eq(before[k][key], after[k][key]));
      lock(eq(before.stocks[shift(key, -1)]?.final, after.stocks[shift(key, -1)]?.final));
      for (const k of lists.slice(0, 3)) {
        const init = (d) => d[k].filter((t) => t.init).map((t) => [t.nom, t.init]);
        lock(eq(init(before), init(after)));
      }
    }
  }
  Object.assign(R, {
    KEY,
    OLD: STORAGE_KEY,
    MOIS_FR,
    legacy,
    emptyDB,
    clone,
    esc,
    getVenteEncObj,
    getVenteAssurObj,
    totals: getVenteTotals,
    calcMensualite,
    schedule,
    sum,
    uid,
    norm,
    pad,
    month,
    today,
    days,
    addDays,
    shift,
    end,
    date,
    ym,
    inside,
    opDate,
    booked,
    display,
    current,
    assert,
    period,
    previous,
    documents,
    unbilled,
    protect,
    trace,
    rows,
    lists,
    monthly,
    amort,
    incoming,
    outgoing,
    transfer,
  });
  if (typeof module !== 'undefined') module.exports = R;
})((globalThis.R = {}));
