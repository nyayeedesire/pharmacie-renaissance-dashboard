'use strict';
(function (R) {
  const { norm, date, pad, assert, totals, display, sum } = R;
  function sheet(X, wb) {
    const name = wb.SheetNames.find((x) => norm(x) === 'saisie journaliere') || wb.SheetNames[0];
    const rows = X.utils.sheet_to_json(wb.Sheets[name], { header: 1, blankrows: true, defval: null });
    rows.source = name;
    if (wb.Workbook?.WBProps?.date1904) rows.offset = 1462;
    return rows;
  }
  function civil(x, offset) {
    let d = String(x ?? '').trim();
    if (typeof x === 'number' && x > 60 && x < 2958466)
      d = R.addDays('1899-12-30', Math.floor(x) + (offset || 0));
    const m = d.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
    if (m) d = m[3] + '-' + pad(m[2]) + '-' + pad(m[1]);
    assert(date(d), 'Date invalide');
    return d;
  }
  function francs(x) {
    if (x == null || x === '') return 0;
    let s = String(x)
      .replace(/[\s\u00a0\u202f]/g, '')
      .replace(/FCFA$/i, '');
    if (/^\d{1,3}(\.\d{3})+(,0+)?$/.test(s)) s = s.replace(/\./g, '');
    assert(/^\d+([.,]0+)?$/.test(s) && Number.isSafeInteger(parseFloat(s)), 'Montant invalide • ' + x);
    return parseFloat(s);
  }
  function fields(d) {
    const list = [
      ['date', 'Date', 'date vente', 'date de vente', 'date du jour'],
      ['logiciel', 'CA Logiciel Métier', 'ca logiciel'],
      ['total', 'CA Total TTC', 'ca ttc', 'total ttc', 'total ventes'],
      ['comp', 'Total Comptant'],
      ['assur', 'Total Assurances'],
      ['ht', 'CA Net HT', 'ca ht'],
    ];
    for (const t of d.modesPaiement.filter((t) => t.active !== false))
      list.push([
        'm:' + t.nom,
        display(t),
        t.nom,
        ...(t.nom === 'Autre' ? ['Autres encaiss.', 'Autres'] : []),
      ]);
    for (const t of d.assurancesList.filter((t) => t.active !== false))
      list.push(['a:' + t.nom, display(t), t.nom]);
    return list;
  }
  function columns(d, rows) {
    const all = fields(d);
    const index = rows.findIndex((r) => r.some((x) => all[0].slice(1).map(norm).includes(norm(x))));
    assert(index >= 0, 'En-tête Date introuvable dans la feuille des ventes.');
    const header = rows[index];
    const mapping = header.map((h) => {
      const matched = all.filter((a) => a.slice(1).some((x) => norm(h) === norm(x)));
      return matched.length === 1 ? matched[0][0] : '';
    });
    return { mapping, index, header, all };
  }
  function fingerprint(v) {
    const sorted = (o) =>
      Object.entries(o)
        .filter(([, n]) => n)
        .sort(([a], [b]) => a.localeCompare(b));
    return JSON.stringify([v.date, sorted(v.encaissements), sorted(v.assurances)]);
  }
  function preview(d, rows, choices) {
    const info = columns(d, rows),
      map = choices || info.mapping,
      used = map.filter(Boolean);
    const errors = [],
      sales = [],
      duplicates = [],
      seen = new Set(d.ventes.map(fingerprint));
    assert(new Set(used).size === used.length, 'Colonne affectée plusieurs fois.');
    assert(
      used.includes('date') && used.some((x) => /^[am]:/.test(x)),
      'Associez la date et au moins un mode ou organisme.',
    );
    for (let i = info.index + 1; i < rows.length; i++) {
      const row = rows[i];
      try {
        const data = Object.fromEntries(map.flatMap((k, j) => (k ? [[k, row[j]]] : [])));
        if (!Object.values(data).some((x) => x != null && x !== '' && x !== 0)) continue;
        if (/^(total|cumul|sous-total)\b/i.test(String(data.date))) continue;
        const v = {
          id: R.uid(),
          tva: d.config.tvaDefaut / 100,
          encaissements: {},
          assurances: {},
          comptes: {},
          logiciel: data.logiciel == null || data.logiciel === '' ? null : francs(data.logiciel),
        };
        for (const key of used.filter((k) => /^[am]:/.test(k))) {
          const name = key.slice(2),
            n = francs(data[key]);
          if (!n) continue;
          if (key.startsWith('a:')) v.assurances[name] = n;
          else {
            const account = d.modesPaiement.find((t) => t.nom === name).compte;
            assert(
              d.comptesList.some((c) => c.nom === account && c.active !== false),
              'Compte inactif • ' + name,
            );
            v.encaissements[name] = n;
            v.comptes[name] = account;
          }
        }
        const t = totals(v);
        for (const k of ['comp', 'assur', 'total', 'ht'])
          if (data[k] != null && data[k] !== '')
            assert(francs(data[k]) === t[k], 'Écart de contrôle • ' + k);
        if (!t.total) continue;
        v.date = civil(data.date, rows.offset);
        const fp = fingerprint(v);
        if (seen.has(fp)) duplicates.push(v);
        else {
          seen.add(fp);
          sales.push(v);
        }
      } catch (err) {
        errors.push('Ligne ' + (i + 1) + ' • ' + err.message);
      }
    }
    return { ...info, sales, errors, duplicates, total: sum(sales, (x) => totals(x).total) };
  }
  Object.assign(R, { sheet, columns, preview, fingerprint });
})(globalThis.R);
