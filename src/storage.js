'use strict';
(function (R) {
  const {
    KEY,
    OLD,
    emptyDB,
    clone,
    assert,
    rows,
    lists,
    monthly,
    amort,
    display,
    documents,
    norm,
    sum,
    date,
    ym,
    days,
    month,
    pad,
  } = R;
  const obj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
  const text = (x) => typeof x === 'string' && !!x.trim() && !Object.hasOwn(Object.prototype, x);
  const money = (n, signed = false) =>
    assert(
      Number.isSafeInteger(n) && (signed || n >= 0),
      'Montant invalide. Utilisez des francs entiers.',
    );
  const positive = (n) => {
    money(n);
    assert(n > 0, 'Le montant doit dépasser zéro.');
  };
  const validDate = (x) => assert(date(x), 'Date impossible ou manquante • ' + x);
  const validMonth = (x) => assert(ym(x), 'Précisez le mois et l’année.');
  const unique = (xs, fn) =>
    assert(new Set(xs.map(fn)).size === xs.length, 'Doublon de nom, de pièce ou d’identifiant.');
  const rate = (n) => assert(Number.isFinite(n) && n >= 0 && n <= 100, 'Taux hors limites.');
  const safeKey = (s) =>
    assert(text(s) && !['prototype', '__proto__', 'constructor'].includes(s), 'Libellé invalide.');
  function shape(d, template) {
    assert(obj(d));
    for (const [k, v] of Object.entries(template))
      assert(
        Object.hasOwn(d, k) &&
          (Array.isArray(v) ? Array.isArray(d[k]) : obj(v) ? obj(d[k]) : typeof d[k] === typeof v),
        'Sauvegarde incomplète • ' + k,
      );
  }
  function check(d) {
    const defaults = emptyDB();
    shape(d, defaults);
    assert(d.version === 2);
    shape(d.config, defaults.config);
    for (const k of ['tvaDefaut', 'partFixe', 'objectifMarge']) rate(d.config[k]);
    money(d.config.tresoSeuil);
    money(d.tresoSeuil);
    for (const k of ['nomOfficine', 'villePays', 'devise', 'referentiel'])
      assert(text(d.config[k]), 'Paramètre incomplet • ' + k);
    for (const [name, n] of Object.entries(d.assurInit)) {
      safeKey(name);
      money(n);
    }
    for (const [name, n] of Object.entries(d.tresoInit)) {
      safeKey(name);
      money(n, true);
    }
    for (const k of lists) {
      const xs = d[k];
      unique(xs, (x) => norm(x.nom));
      unique(xs, (x) => norm(display(x)));
      for (const t of xs) {
        safeKey(t.nom);
        safeKey(display(t));
        assert(t.active === undefined || typeof t.active === 'boolean');
        if (k === 'fournisseursMeta') assert(text(t.cat));
        if (k === 'comptesList') assert(text(t.type));
        if (k !== 'modesPaiement') money(t.init, k === 'comptesList');
        if (['assurancesList', 'fournisseursMeta'].includes(k)) money(t.delai);
      }
    }
    const named = (key, name) =>
      assert(
        d[key].some((x) => x.nom === name),
        'Référence inconnue • ' + name,
      );
    const account = (x) => named('comptesList', x);
    for (const m of d.modesPaiement) {
      account(m.compte);
      assert(typeof m.direct === 'boolean');
    }
    for (const [cat, subs] of Object.entries(d.subCats)) {
      safeKey(cat);
      assert(Array.isArray(subs));
      unique(subs, norm);
      subs.forEach(safeKey);
    }
    for (const k of rows) {
      unique(d[k], (x) => String(x.id));
      for (const x of d[k]) {
        assert(
          obj(x) && (Number.isSafeInteger(x.id) || (text(x.id) && !x.id.startsWith('init:'))),
          'Identifiant absent ou réservé.',
        );
        validDate(k === 'prets' ? x.dateDebut : x.date);
        if (['charges', 'remboursementsPrets'].includes(k)) validMonth(x.periode);
        if (!['ventes', 'remboursementsPrets'].includes(k)) positive(x.montant);
        if (['reglFourn', 'reglAssur', 'reglCharges', 'remboursementsPrets'].includes(k)) {
          account(x.compte);
          named('modesPaiement', x.mode);
        }
        if (k !== 'prets') assert(!x.dateDebut);
        if (x.ech) validDate(x.ech);
      }
    }
    for (const v of d.ventes) {
      assert(obj(v.encaissements) && obj(v.assurances) && obj(v.comptes));
      assert(Object.keys(v.comptes).every((k) => Object.hasOwn(v.encaissements, k)));
      for (const [n, m] of Object.entries(v.encaissements)) {
        named('modesPaiement', n);
        account(v.comptes[n]);
        money(m);
      }
      for (const [n, m] of Object.entries(v.assurances)) {
        named('assurancesList', n);
        money(m);
      }
      rate(v.tva * 100);
      assert(typeof v.tva === 'number');
      if (v.logiciel !== null) money(v.logiciel);
      positive(R.totals(v).total);
    }
    for (const [k, pk, field, list] of [
      ['achats', 'reglFourn', 'fourn', 'fournisseursMeta'],
      ['assurBords', 'reglAssur', 'org', 'assurancesList'],
      ['charges', 'reglCharges'],
    ]) {
      const docs = documents(d, k);
      if (field) unique(d[k], (x) => JSON.stringify([x[field], x.date.slice(0, 4), norm(x.num)]));
      for (const x of d[k]) {
        if (!field) {
          assert(d.subCats[x.cat]?.includes(x.sub) && text(x.lib), 'Charge sans catégorie ou libellé.');
          continue;
        }
        named(list, x[field]);
        assert(text(x.num), 'Numéro de pièce manquant.');
        validDate(x.ech);
        assert(x.ech >= x.date, 'Échéance antérieure à la pièce.');
        money(x.delai);
        assert(x.delai === days(x.date, x.ech), 'Délai et échéance incohérents.');
        if (k === 'achats') {
          for (const m of [x.ht, x.ttc, x.remise, x.frais]) money(m);
          assert(
            x.remise <= x.ttc && x.montant === x.ttc - x.remise + x.frais,
            'Vérifiez le montant de la facture.',
          );
        } else {
          money(x.rejet);
          money(x.ajust, true);
          assert(x.rejet <= x.montant && obj(x.liens), 'Rejet ou rattachement invalide.');
          for (const [id, m] of Object.entries(x.liens)) {
            positive(m);
            assert(
              d.ventes.some((v) => String(v.id) === id && v.date <= x.date && v.assurances[x.org]),
              'Vente liée absente ou postérieure.',
            );
          }
          assert(
            x.externe === true
              ? Object.keys(x.liens).length === 0
              : sum(Object.values(x.liens)) === x.montant,
            'Rattachez exactement le montant brut aux ventes ou indiquez une pièce hors journal.',
          );
        }
      }
      for (const r of d[pk]) {
        const x = docs.find((x) => x.id === r.piece);
        assert(
          x && (!field || x[field] === r[field]) && (!x.date || r.date >= x.date),
          'Règlement sans pièce du bon tiers ou antérieur à celle-ci.',
        );
      }
      for (const x of docs)
        assert(x.rest >= 0, 'Montant supérieur au solde de la pièce • ' + (x.num || x.lib));
      unique(
        d[pk].filter((r) => r.ref),
        (x) => JSON.stringify([x.piece, norm(x.ref)]),
      );
    }
    for (const t of d.assurancesList)
      assert(
        R.unbilled(d, t.nom, '9999-12-31').every((v) => v.rest >= 0),
        'Vente déjà facturée.',
      );
    for (const x of d.tresoMvts) {
      const tr = x.type === R.transfer,
        inc = R.incoming.includes(x.type),
        out = R.outgoing.includes(x.type);
      assert(
        inc ||
          out ||
          tr ||
          (x.legacyLoan === true &&
            ['Emprunts reçus', 'Remboursement emprunt (capital)'].includes(x.type)),
        'Passez par le module des prêts.',
      );
      if (inc || tr || x.type === 'Emprunts reçus') account(x.inCompte);
      else assert(!x.inCompte, 'Retirez le compte d’entrée.');
      if (out || tr || x.type === 'Remboursement emprunt (capital)') account(x.outCompte);
      else assert(!x.outCompte, 'Retirez le compte de sortie.');
      assert(x.outCompte !== x.inCompte, 'Le transfert nécessite deux comptes différents.');
    }
    unique(d.prets, (p) => norm(p.ref));
    for (const p of d.prets) {
      assert(text(p.ref) && text(p.banque));
      rate(p.taux);
      money(p.capitalRepris);
      money(p.mensualite);
      assert(typeof p.creditTreso === 'boolean');
      if (p.creditTreso || p.compteCredit) account(p.compteCredit);
      assert(
        Number.isInteger(p.duree) &&
          p.duree > 0 &&
          p.duree <= 1200 &&
          Number.isInteger(p.echeanceJour) &&
          p.echeanceJour >= 1 &&
          p.echeanceJour <= 28,
        'Durée ou jour du prêt incorrect.',
      );
      const paid = d.remboursementsPrets.filter((x) => x.pretId === p.id);
      assert(
        p.capitalRepris + sum(paid, (x) => x.capital) <= p.montant,
        'Capital supérieur au restant dû.',
      );
      const schedule = R.schedule(p);
      assert(
        sum(paid, (x) => x.interets) <= sum(schedule, (x) => x.interets),
        'Intérêts supérieurs au total de l’échéancier. Vérifiez le contrat.',
      );
    }
    for (const x of d.remboursementsPrets) {
      assert(
        d.prets.some((p) => p.id === x.pretId && p.dateDebut <= x.date),
        'Prêt absent ou postérieur au paiement.',
      );
      const values = [x.capital, x.interets, x.frais, x.assurance];
      values.forEach((n) => money(n));
      positive(sum(values));
    }
    unique(
      d.remboursementsPrets.filter((r) => r.ref),
      (x) => JSON.stringify([x.pretId, norm(x.ref)]),
    );
    for (const k of monthly)
      for (const [m, x] of Object.entries(d[k])) {
        validMonth(m);
        assert(obj(x));
        if (k === 'stocks')
          for (const f of ['init', 'final', 'frais', 'ajust', 'deprec', 'cmvDirect'])
            assert(Object.hasOwn(x, f));
        for (const [f, v] of Object.entries(x)) {
          if (k === 'stocks')
            assert(['init', 'final', 'frais', 'ajust', 'deprec', 'cmvDirect'].includes(f));
          if (k === 'tresoReel') account(f);
          if (k === 'budgets') assert(['ca', 'marge', 'achats', 'charges', 'rn', 'treso'].includes(f));
          if (v !== null || (k === 'stocks' && !['init', 'final', 'cmvDirect'].includes(f)))
            money(v, k === 'tresoReel' || ['ajust', 'rn', 'marge', 'treso'].includes(f));
        }
      }
    unique(
      d.archives.filter((x) => x.closed && !x.reopened),
      (x) => x.key,
    );
    unique(
      d.archives.filter((a) => !a.legacy),
      (a) => a.id,
    );
    for (const a of d.archives) {
      validDate(a.date);
      if (a.legacy) {
        assert(text(a.periode) && !a.snapshot && !a.closed);
        money(a.ca);
        for (const n of [a.rn, a.charges, a.treso, a.marge]) if (n != null) money(n, true);
        continue;
      }
      validMonth(a.key);
      assert(
        text(a.id) &&
          obj(a.snapshot) &&
          a.snapshot.period?.key === a.key &&
          typeof a.closed === 'boolean',
      );
      for (const k of ['ca', 'cash', 'debt', 'credit']) money(a.snapshot[k], true);
      const s = a.snapshot;
      assert(
        obj(a.config) &&
          text(a.config.devise) &&
          text(a.config.nomOfficine) &&
          Number.isSafeInteger(a.version),
      );
      validDate(s.asOf);
      assert(obj(s.accounts) && obj(s.unbilled));
      for (const k of ['bills', 'claims', 'sales', 'charges', 'loans', 'alerts', 'repaid'])
        assert(Array.isArray(s[k]) && s[k].every(obj), 'Archive incomplète • ' + k);
      for (const v of s.sales) {
        validDate(v.date);
        money(v.total);
        money(v.ht);
      }
      for (const x of [...s.bills, ...s.claims]) {
        if (!x.initial) validDate(x.date);
        else assert(x.date === undefined);
        money(x.rest);
        money(x.paid);
      }
      for (const x of Object.values(s.accounts)) {
        assert(obj(x));
        money(x.balance, true);
      }
      money(s.ttc);
      assert(
        sum(s.sales, (v) => v.ht) === s.ca &&
          sum(s.sales, (v) => v.total) === s.ttc &&
          sum(s.bills, (x) => x.rest) === s.debt &&
          sum(s.claims, (x) => x.rest) + sum(Object.values(s.unbilled)) === s.credit &&
          sum(Object.values(s.accounts), (x) => x.balance) === s.cash,
        'Les totaux de l’archive ne correspondent pas aux lignes.',
      );
    }
    for (const e of d.journal) assert(obj(e) && text(e.reason) && text(e.author) && text(e.at));
    return d;
  }
  // Une v1 ambiguë reste intégralement en attente tant que les choix ne sont pas confirmés.
  function migrate(
    raw,
    ask = (label) => {
      throw Error('À rapprocher • ' + label);
    },
  ) {
    shape(raw, R.legacy());
    assert(
      !['reglCharges', 'journal', 'aliases', 'inactive'].some((k) => Object.hasOwn(raw, k)),
      'Format ancien incohérent.',
    );
    const d = { ...emptyDB(), ...clone(raw), version: 2 };
    assert(!Object.hasOwn(raw, 'version'));
    for (const key of ['assurancesList', 'comptesList']) {
      const old = key === 'comptesList' ? d.tresoInit : d.assurInit;
      for (const [name, v] of Object.entries(old))
        if (v) {
          const t = d[key].find((x) => x.nom === name);
          assert(t, 'Solde initial inconnu • ' + name);
          if (!t.init) t.init = Number(ask('Solde initial à confirmer • ' + name, [0, v]));
          else if (t.init !== v) t.init = Number(ask('Solde initial • ' + name, [t.init, v]));
        }
    }
    for (const v of d.ventes) {
      for (const key of [
        'especes',
        'tmoney',
        'flooz',
        'autres',
        'inam',
        'amu',
        'sunu',
        'gras',
        'armee',
        'aed',
        'cde',
      ])
        if (v[key] != null) money(v[key]);
      for (const map of [v.encaissements, v.assurances])
        if (map !== undefined) {
          assert(obj(map));
          Object.values(map).forEach((n) => money(n));
        }
      v.encaissements = R.getVenteEncObj(v);
      v.assurances = R.getVenteAssurObj(v);
      v.logiciel ??= null;
      v.tva ??= 0;
      v.comptes = {};
      for (const [mode, n] of Object.entries(v.encaissements)) {
        const choices = d.comptesList.map((c) => c.nom);
        v.comptes[mode] =
          choices.length === 1
            ? choices[0]
            : ask('Compte • ' + mode + ' • ' + v.date + ' • ' + n + ' • réf. ' + v.id, choices);
      }
    }
    for (const k of ['stocks', 'budgets']) {
      d[k] = {};
      for (const [key, v] of Object.entries(raw[k])) {
        const chosen = ym(key) ? key : ask('Mois de ' + k + ' • ' + key, [], 'month');
        assert(
          ym(chosen) && Number(chosen.slice(-2)) === Number(key.slice(-2)) && !d[k][chosen],
          'Conservez le mois d’origine et précisez l’année.',
        );
        d[k][chosen] = v;
      }
    }
    d.tresoReel = {};
    for (const [name, v] of Object.entries(raw.tresoReel))
      if (v !== null) {
        const key = ask('Date du rapprochement • ' + name, [], 'month');
        (d.tresoReel[key] ??= {})[name] = v;
      }
    for (const x of [...d.charges, ...d.remboursementsPrets]) {
      const key = month(x.date);
      x.periode =
        Number(key.slice(-2)) === x.periode
          ? key
          : ask('Mois comptable • ' + x.date + ' • mois ' + x.periode + ' • ' + x.id, [], 'month');
    }
    for (const c of d.charges)
      if (c.paye) {
        d.reglCharges.push({
          id: 'charge-' + c.id,
          piece: c.id,
          date: c.date,
          mode: c.mode,
          compte: c.compte,
          montant: c.paye,
        });
      }
    for (const r of d.remboursementsPrets) r.assurance ??= 0;
    for (const b of d.assurBords) {
      b.liens = {};
      b.externe = true;
    }
    for (const b of [...d.assurBords].sort((a, b) => a.date.localeCompare(b.date))) {
      if (d.ventes.some((v) => v.assurances[b.org] && v.date <= b.date)) {
        const choice = ask('Bordereau ' + b.org + ' • ' + b.num + ' • ' + b.date, [
          'Hors journal',
          'Ventes les plus anciennes en premier',
        ]);
        if (choice !== 'Hors journal') {
          b.externe = false;
          let n = b.montant;
          for (const v of R.unbilled(d, b.org, b.date, b.id).sort((a, b) =>
            a.date.localeCompare(b.date),
          )) {
            if (n <= 0) break;
            const value = Math.min(n, v.rest);
            b.liens[v.id] = value;
            n -= value;
          }
        }
      }
    }
    for (const x of [...d.achats, ...d.assurBords]) x.delai = days(x.date, x.ech);
    for (const [k, f, pay] of [
      ['achats', 'fourn', 'reglFourn'],
      ['assurBords', 'org', 'reglAssur'],
    ]) {
      for (const p of d[pay]) {
        const docs = documents(d, k).filter((x) => x[f] === p[f] && (!x.date || x.date <= p.date));
        const num = p.num || p.bord;
        const matches = docs.filter((x) => num && (x.num === num || x.uid === num));
        if (matches.length === 1) p.piece = matches[0].id;
        else {
          assert(docs.length, 'Aucune pièce pour le règlement ' + p.id);
          const labels = docs.map((x) => x.num + ' • ' + (x.date || 'initial') + ' • ' + x.id);
          p.piece =
            docs[labels.indexOf(ask('Règlement ' + p[f] + ' • ' + p.date + ' • ' + p.id, labels))]?.id;
        }
      }
    }
    for (const x of d.tresoMvts)
      if (['Emprunts reçus', 'Remboursement emprunt (capital)'].includes(x.type)) {
        ask('Vérifiez le mouvement bancaire ' + x.date + ' de ' + x.montant, [
          'Je confirme qu’il est distinct des prêts enregistrés',
        ]);
        x.legacyLoan = true;
      }
    for (const a of d.archives) a.legacy = true;
    return check(d);
  }
  const counts = (d) =>
    Object.fromEntries([...rows, 'archives', ...monthly].map((k) => [k, Object.keys(d[k]).length]));
  function pack(d) {
    return JSON.stringify({
      format: 'renaissance',
      version: 2,
      date: R.today(),
      counts: counts(d),
      data: check(d),
    });
  }
  function decode(bytes, ask) {
    const raw = JSON.parse(bytes, (k, v) => {
      if (k) safeKey(k);
      return v;
    });
    assert(obj(raw));
    if (raw.format === 'renaissance') {
      assert(raw.version === 2 && date(raw.date) && obj(raw.counts));
      const db = check(raw.data);
      for (const [k, n] of Object.entries(counts(db)))
        assert(n === raw.counts[k], 'Sauvegarde tronquée • ' + k);
      return { db, legacy: false };
    }
    assert(!Object.hasOwn(raw, 'format') && raw.version === undefined, 'Version inconnue.');
    return { db: migrate(raw, ask), legacy: true };
  }
  function createStore(io) {
    let base = io.getItem(KEY),
      old = io.getItem(OLD);
    function save(d, { backup = false, legacy = false } = {}) {
      const bytes = pack(d);
      assert(
        io.getItem(KEY) === base && (!legacy || io.getItem(OLD) === old),
        'Autre onglet modifié. Rechargez la page avant de réessayer.',
      );
      if (backup && base !== null) {
        let valid = true;
        try {
          decode(base);
        } catch {
          valid = false;
        }
        io.setItem(KEY + (valid ? '_secours' : '_illisible'), base);
      }
      io.setItem(KEY, bytes);
      base = bytes;
    }
    return { save, old, read: () => (base === null ? null : decode(base).db), raw: () => base };
  }
  Object.assign(R, { check, pack, decode, createStore, counts });
})(globalThis.R);
