'use strict';
function summary(d) {
  const keys = new Set([
    ...R.rows.flatMap((k) => d[k].flatMap((x) => [month(opDate(x)), x.periode].filter(Boolean))),
    ...R.monthly.flatMap((k) => Object.keys(d[k])),
  ]);
  if (!keys.size) keys.add(month(today()));
  return [...keys].sort().map((key) => {
    const s = stats(d, period(key));
    const detail = [
      ...Object.values(s.accounts).map((x) => [display(x), x.balance]),
      ...d.fournisseursMeta.map((t) => [
        display(t),
        sum(
          s.bills.filter((x) => x.fourn === t.nom),
          (x) => x.rest,
        ),
      ]),
      ...d.assurancesList.map((t) => [
        display(t),
        s.unbilled[t.nom] +
          sum(
            s.claims.filter((x) => x.org === t.nom),
            (x) => x.rest,
          ),
      ]),
    ];
    return [
      key,
      ...[s.ttc, s.cash, s.credit, s.debt].map((n) => esc(F(n, d.config.devise))),
      '<details><summary>Soldes</summary>' +
        detail.map(([l, n]) => esc(l + ' • ' + F(n, d.config.devise))).join('<br>') +
        '</details>',
    ];
  });
}
function restorePreview(bytes, source = 'Fichier', choices = new Map(), after) {
  const ask = (label, items, type) => {
    if (!choices.has(label)) throw Object.assign(new Error(label), { ask: true, items, type });
    return choices.get(label);
  };
  let decoded;
  try {
    decoded = R.decode(bytes, ask);
  } catch (e) {
    if (!e.ask) throw e;
    const control =
      e.type === 'month'
        ? '<input type="month" id="answer" required>'
        : '<select id="answer" required>' + options([['', 'Choisir'], ...e.items]) + '</select>';
    modal(
      'Rapprochement de l’ancienne base',
      '<p>Aucune écriture avant la confirmation finale. Consultez les pièces d’origine.</p>' +
        field(e.message, control) +
        (e.message.startsWith('Compte • ')
          ? '<label><input id="sameMode" type="checkbox"> Je confirme le même compte pour toutes les autres ventes de ce mode.</label>'
          : ''),
      'Continuer',
      () => {
        choices.set(e.message, val('answer'));
        if ($('sameMode')?.checked) {
          const mode = e.message.split(' • ')[1];
          for (const v of JSON.parse(bytes).ventes) {
            const n = R.getVenteEncObj(v)[mode],
              label = 'Compte • ' + mode + ' • ' + v.date + ' • ' + n + ' • réf. ' + v.id;
            if (n && !choices.has(label)) choices.set(label, val('answer'));
          }
        }
        restorePreview(bytes, source, choices, after);
        return false;
      },
    );
    return;
  }
  const next = decoded.db,
    counts = R.counts(next),
    prev = R.counts(DB);
  const summaryTable = (d) =>
    '<div class="tbl-wrap"><table>' +
    tab(['Période', 'TTC', 'Trésorerie', 'Créances', 'Dettes', 'Comptes et tiers'], summary(d)) +
    '</table></div>';
  const screen = `<p>${esc(source)} • ${decoded.legacy ? 'Version 1 à convertir' : 'Version 2'} • ${esc(next.config.nomOfficine)}</p>
 <p>La restauration remplace toutes les données locales. Une copie de la base actuelle sera conservée. Vérifiez les soldes avant de continuer.</p>
 <div class="tbl-wrap"><table>${tab(
   ['Rubrique', 'Avant', 'Après'],
   Object.entries(counts).map(([k, n]) => [kindName[k] || k, prev[k], n]),
 )}</table></div>
 <h3>Avant</h3>${summaryTable(DB)}<h3>Après</h3>${summaryTable(next)}
 <label><input type="checkbox" required id="restoreAgree"> J’ai vérifié les montants et je confirme le remplacement.</label>`;
  const original = DB;
  modal('Contrôle de restauration', screen, 'Restaurer cette copie', async () => {
    assert(
      DB === original && !activeEdit,
      'Base modifiée ou correction en cours. Relancez la restauration.',
    );
    if (decoded.legacy) {
      download(bytes, 'Renaissance-original-v1');
      if (bytes !== store.old) localStorage.setItem(R.KEY + '_original', bytes);
    }
    if (store.raw() != null) download(store.raw(), 'Renaissance-avant-restauration');
    await commit(
      (d) => {
        for (const k of Object.keys(d)) delete d[k];
        Object.assign(d, next);
      },
      { restore: true, backup: true, sync: true, reason: 'Base restaurée après contrôle' },
    );
    after?.();
  });
}
function excelPreview(rows, choices) {
  const { all: fields, header, mapping, index } = R.columns(DB, rows);
  const selected = choices || mapping;
  let r, error;
  try {
    r = R.preview(DB, rows, selected);
  } catch (e) {
    error = e.message;
  }
  const dropdown = header
    .map(
      (h, j) =>
        `<label>${esc(h || 'Colonne ' + (j + 1))}<select data-col="${j}">${options([['', 'Ignorer'], ...fields.map(([key, name]) => [key, name])], selected[j])}</select></label>`,
    )
    .join('');
  const totals = r
    ? `<p>${r.sales.length} vente(s) à ajouter • ${money(r.total)} TTC • ${r.duplicates.length} doublon(s) ignoré(s) • ${r.errors.length} rejet(s).</p>${r.errors.map(esc).join('<br>')}`
    : esc(error);
  modal(
    'Vérifier les ventes',
    `<p>Feuille ${esc(rows.source)}, en-tête ligne ${index + 1}. Seules les ventes sont importées. TVA par défaut ${esc(DB.config.tvaDefaut)} %. Vérifiez les colonnes ignorées.</p>
 <div id="importTotals">${totals}</div><div class="form-grid">${dropdown}</div>
 <details><summary>Comptes de destination et premières lignes</summary>
 ${active('modesPaiement')
   .map((m) => esc(display(m)) + ' → ' + caption('comptesList', m.compte))
   .join('<br>')}
 ${(r?.sales || [])
   .slice(0, 10)
   .map((x) => '<p>' + x.date + ' • ' + money(R.totals(x).total) + '</p>')
   .join('')}</details>
 ${r?.duplicates.length ? '<details><summary>Vérifier les doublons • cocher uniquement une vente réellement distincte</summary>' + r.duplicates.map((x, i) => '<label><input type="checkbox" data-duplicate="' + i + '"> ' + x.date + ' • ' + money(R.totals(x).total) + '</label><br>').join('') + '</details>' : ''}`,
    'Importer les lignes valides',
    async () => {
      assert(r, error);
      const add = [
        ...r.sales,
        ...all('[data-duplicate]:checked').map((e) => r.duplicates[+e.dataset.duplicate]),
      ];
      assert(add.length, 'Aucune vente à ajouter.');
      await commit(
        (d) => {
          d.ventes.push(...add);
        },
        { focus: add.at(-1).date, reason: add.length + ' vente(s) importée(s)' },
      );
    },
  );
  for (const el of all('[data-col]'))
    el.onchange = () =>
      excelPreview(
        rows,
        all('[data-col]').map((e) => e.value),
      );
}
function fileControlsInit() {
  for (const id of ['inpImportJson', 'inpImportExcel']) {
    const el = $(id),
      label = el.closest('label');
    label.tabIndex = 0;
    label.setAttribute('role', 'button');
    label.onkeydown = (e) => {
      if (['Enter', ' '].includes(e.key)) {
        e.preventDefault();
        el.click();
      }
    };
    el.onchange = guard(async () => {
      const file = el.files[0];
      if (!file) return;
      el.value = '';
      if (id === 'inpImportJson') restorePreview(await file.text(), file.name);
      else {
        assert(window.XLSX, 'Import Excel non chargé. Relancez la version générée par npm run build.');
        const wb = /\.csv$/i.test(file.name)
          ? XLSX.read(await file.text(), { type: 'string', raw: true })
          : XLSX.read(await file.arrayBuffer(), { type: 'array' });
        excelPreview(R.sheet(XLSX, wb));
      }
    });
  }
  $('btnExportJson').onclick = guard(() => {
    if (blocked) {
      const bytes = store?.raw() ?? store?.old;
      assert(bytes, 'Stockage inaccessible.');
      download(bytes, 'Renaissance-original');
    } else download(R.pack(DB));
  });
  $('btnResetAll').onclick = guard(async () => {
    assert(!blocked, 'Récupérez d’abord la base locale.');
    download(R.pack(DB), 'Renaissance-avant-reinitialisation');
    if (
      prompt(
        'Après avoir vérifié le téléchargement, tapez EFFACER pour réinitialiser toutes les données et archives actives de ce navigateur.',
      ) !== 'EFFACER'
    )
      return;
    await commit(
      (d) => {
        for (const key of Object.keys(d)) delete d[key];
        Object.assign(d, R.emptyDB());
      },
      { backup: true, reset: true, sync: true, reason: 'Base locale réinitialisée' },
    );
    location.reload();
  });
  $('moreControls').onclick = () => {
    const open = $('fileControls').classList.toggle('open');
    $('moreControls').setAttribute('aria-expanded', String(open));
  };
  $('rescueButtons').innerHTML =
    btn('rescue', 'Copie précédente', R.KEY + '_secours') +
    btn('rescue', 'Original local v1', R.OLD) +
    btn('rescue', 'Fichier v1 importé', R.KEY + '_original');
  window.addEventListener('storage', (event) => {
    if (!event.key || [R.KEY, R.OLD].includes(event.key))
      alertError(
        Error(
          'Un autre onglet a changé les données. Sauvegardez votre vue si nécessaire et rechargez cette page.',
        ),
      );
  });
}
function openStore() {
  try {
    store = R.createStore(localStorage);
    const db = store.read();
    if (db) {
      DB = db;
      return;
    }
    if (store.old !== null) {
      blocked = true;
      html(
        'recovery',
        '<strong>Ancienne base détectée • saisie suspendue</strong><p>Vos données restent dans la version initiale. Sauvegardez une copie puis contrôlez la conversion.</p>' +
          btn('original', 'Télécharger la copie') +
          btn('migrate', 'Examiner la conversion'),
      );
      $('recovery').hidden = false;
    }
  } catch (e) {
    blocked = true;
    html(
      'recovery',
      '<strong>Base illisible ou inaccessible. Aucune écriture automatique.</strong><p>Conservez le fichier brut puis utilisez Charger JSON ou une copie précédente.</p>' +
        btn('original', 'Télécharger la copie brute') +
        btn('rescue', 'Copie précédente', R.KEY + '_secours'),
    );
    $('recovery').hidden = false;
    alertError(e);
  }
}
function report(s, c, tag = 'Aperçu') {
  const f = (n) => esc(F(n, c.devise));
  const grid = (head, lines) => '<table class="rpt-tbl">' + tab(head, lines) + '</table>';
  const page = (i, title, body) =>
    `<section class="rpt-page"><div class="rpt-hdr">${i} • ${esc(title)} — ${esc(c.nomOfficine)} • ${esc(labelMonth(s.period.key))}</div>${body}</section>`;
  const box = (text) => '<div class="rpt-box">' + text + '</div>';
  const body = [
    page(
      1,
      'Résumé exécutif',
      box(esc(tag + ' • ' + s.status + ' • ' + c.villePays + ' • ' + c.referentiel)) +
        grid(
          ['Indicateur', 'Montant'],
          [
            ['CA HT', s.ca],
            ['TTC', s.ttc],
            ['Marge brute', s.marge],
            ['Résultat net', s.rn],
            ['Trésorerie', s.cash],
            ['Dettes fournisseurs', s.debt],
            ['Créances assurances', s.credit],
            ['Capital bancaire restant', sum(s.loans, (x) => x.balance)],
          ].map(([label, n]) => [label, f(n)]),
        ),
    ),
    page(
      2,
      'Activité commerciale',
      grid(
        ['Journée', 'Comptant', 'Assurances', 'TTC', 'HT'],
        s.sales.map((x) => [x.date, ...[x.comp, x.assur, x.total, x.ht].map(f)]),
      ) +
        box(
          'Ventes du mois ' +
            f(s.ttc) +
            ' TTC • ' +
            f(s.ca) +
            ' HT. Moyenne HT par jour de vente ' +
            f(s.daily),
        ),
    ),
    page(
      3,
      'Achats et fournisseurs',
      grid(
        ['Fournisseur', 'Pièce', 'Date', 'Net', 'Payé', 'Dette'],
        s.bills.map((x) => [esc(x.fourn), esc(x.num), x.date, ...[x.montant, x.paid, x.rest].map(f)]),
      ) +
        box(
          'Achats de la période ' +
            f(s.achats) +
            ' • Dette totale à date ' +
            f(s.debt) +
            ' • En retard ' +
            f(s.lateFourn),
        ),
    ),
    page(
      4,
      'Assurances et créances',
      grid(
        ['Organisme', 'Bordereau', 'Net', 'Encaissé', 'Reste'],
        s.claims.map((x) => [esc(x.org), esc(x.num), f(x.paid + x.rest), f(x.paid), f(x.rest)]),
      ) +
        grid(
          ['Organisme', 'À facturer'],
          Object.entries(s.unbilled).map(([n, v]) => [esc(n), f(v)]),
        ) +
        box('Créances ' + f(s.credit) + ' • Retards ' + f(s.lateAss)),
    ),
    page(
      5,
      'Charges et rentabilité',
      grid(
        ['Compte', 'Montant'],
        profit(s).map(([n, v]) => [n, f(v)]),
      ) +
        grid(
          ['Charge', 'Catégorie', 'Montant'],
          s.charges.map((x) => [esc(x.lib), esc(x.cat), f(x.montant)]),
        ) +
        box('Stock final ' + f(s.final) + ' • Un tiret indique une donnée manquante.'),
    ),
    page(
      6,
      'Trésorerie et prêts',
      grid(
        ['Compte', 'Report', 'Entrées', 'Sorties', 'Solde'],
        Object.values(s.accounts).map((x) => [
          esc(display(x)),
          ...[x.opening, x.in, x.out, x.balance].map(f),
        ]),
      ) +
        grid(
          ['Prêt', 'Restant', 'Intérêts payés', 'Frais et assurance', 'À payer à 30 j'],
          s.loans.map((x) => [
            esc(x.ref),
            f(x.balance),
            f(x.interest),
            f(x.fees + x.insurance),
            f(x.forecast),
          ]),
        ) +
        box(
          'Solde ' +
            f(s.cash) +
            ' • Flux hors transferts ' +
            f(s.enc - s.dec) +
            ' • Échéances à 30 jours au ' +
            s.asOf +
            ' ' +
            f(s.due30) +
            ' • Recouvrements estimés hors retards ' +
            f(s.expected),
        ),
    ),
    page(
      7,
      'Alertes et décisions',
      grid(
        ['Contrôle', 'État', 'Détail'],
        s.alerts.map((x) => [esc(x.name), esc(x.status), esc(x.info)]),
      ) +
        box(
          'Vérifier les écarts et les montants non renseignés avec les pièces d’origine. Document de gestion à valider avec le comptable.',
        ),
    ),
  ];
  html('bilanContent', body.join(''));
  txt('bilanModalTitle', c.nomOfficine + ' • ' + labelMonth(s.period.key));
  txt('bilanModalSub', tag + ' • 7 parties au format A4');
  showModalLayer('bilan');
}
function showModalLayer(key) {
  const modal = $(key + 'Modal');
  modal.classList.add('open');
  modal.scrollTop = 0;
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  const end = $('btnClose' + key[0].toUpperCase() + key.slice(1)),
    origin = document.activeElement;

  document.querySelector('.main').inert = true;
  sidebar.inert = true;
  end.onclick = () => {
    modal.classList.remove('open');
    document.querySelector('.main').inert = false;
    sidebar.inert = false;
    origin?.focus();
  };
  end.focus();
}
const generateBilanMensuel = guard((print = false) => {
  assert(!blocked, 'Base locale à récupérer avant le bilan.');
  const k = requestedMonth(),
    a = R.current(DB, k);
  report(
    a?.snapshot || stats(DB, period(k)),
    a?.config || DB.config,
    a ? 'Clôture v' + a.version : 'Brouillon',
  );
  if (print) setTimeout(() => window.print(), 180);
});
