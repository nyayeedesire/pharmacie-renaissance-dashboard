'use strict';
const kindName = {
  ventes: 'Vente',
  achats: 'Facture',
  reglFourn: 'Paiement fournisseur',
  assurBords: 'Bordereau',
  reglAssur: 'Encaissement assurance',
  charges: 'Charge',
  reglCharges: 'Paiement de charge',
  prets: 'Prêt',
  remboursementsPrets: 'Échéance',
  tresoMvts: 'Mouvement',
};
const amount = (x) => x.montant;
function cards(id, lines) {
  html(
    id,
    lines
      .map(([name, value, sub = '', icon = 'cash', pill = ''], i) => {
        const hero = id === 'heroKpis' && !i;
        return `<div class="card ${hero ? 'card-hero' : ''}"><div class="kpi-top"><div class="icon-box ic-${hero ? 'hero' : ['green', 'blue', 'purple'][i % 3]}">${ICONS[icon]}</div><span class="delta-pill ${hero ? 'delta-up-hero' : 'delta-up'}">${esc(pill)}</span></div><div class="kpi-lbl">${esc(name)}</div><div class="kpi-val">${esc(value)}</div><div class="kpi-sub">${esc(sub)}</div></div>`;
      })
      .join(''),
  );
}
function chart(id, series, k, color) {
  const values = series.map((x) => x[k]);
  const lo = Math.min(0, ...values),
    hi = Math.max(0, ...values);
  const y = (v) => 18 + ((hi - v) / (hi - lo || 1)) * 128,
    zero = y(0);
  const w = Math.max(380, series.length * 53),
    step = (w - 65) / series.length;
  html(
    id,
    `<svg viewBox="0 0 ${w} 182" style="min-width:${w}px" role="img" aria-label="${esc(series.map((x) => x.key + ' ' + F(x[k])).join(', '))}"><line x1="56" x2="${w}" y1="${zero}" y2="${zero}" stroke="#64748b"/>${[...new Set([hi, 0, lo])].map((n) => `<text x="52" y="${y(n) + 3}" font-size="10" text-anchor="end" fill="#475569">${new Intl.NumberFormat('fr-FR', { notation: 'compact' }).format(n)}</text>`).join('')}${series
      .map((s, i) => {
        const v = s[k],
          x = 58 + (i + 0.5) * step;
        return `<g><title>${s.key} • ${money(v)}</title>${v == null ? `<text x="${x}" y="85" fill="#64748b">—</text>` : `<rect x="${x - 13}" y="${Math.min(y(v), zero)}" width="26" height="${Math.max(1, Math.abs(zero - y(v)))}" rx="3" fill="${v < 0 ? '#dc2626' : color}" data-value="${v}"/>`}<text x="${x}" y="168" font-size="10" text-anchor="middle" fill="#475569">${s.key}</text></g>`;
      })
      .join('')}</svg>`,
  );
}
function distribution(id, items, total) {
  html(
    id,
    items
      .filter((x) => x[1])
      .sort((a, b) => b[1] - a[1])
      .map(
        ([t, n]) =>
          `<div class="legend-row"><strong>${esc(t)}</strong><span>${money(n)} • ${P(ratio(n, total))}</span></div><div class="prog-track"><div style="height:100%;background:#10b981;width:${(100 * n) / total}%"></div></div>`,
      )
      .join('') || 'Aucune opération',
  );
}
function renderOverview(s, prev, series) {
  const p = s.period,
    label = p.key ? labelMonth(p.key) : p.start + ' → ' + p.end;
  txt('sidebarBrandName', DB.config.nomOfficine);
  txt('sidebarBrandSub', 'Pilotage financier • ' + DB.config.villePays);
  txt('topbarTitle', DB.config.nomOfficine + ' — Contrôle de Gestion');
  txt('topbarSub', label + ' • ' + s.status + ' • Mode local');
  txt('navAssurLabel', 'Assurances (' + active('assurancesList').length + ')');
  cards('heroKpis', [
    ['Chiffre d’affaires HT • ' + label, F(s.ca), 'Ventes TTC ' + F(s.ttc), 'cash', s.status],
    [
      'Comptant TTC',
      F(s.comptant),
      'Participation client comprise',
      'cash',
      P(ratio(s.comptant, s.ttc)),
    ],
    [
      'Part assurances TTC',
      F(s.assur),
      'Hors règlements ultérieurs',
      'shield',
      P(ratio(s.assur, s.ttc)),
    ],
    [
      'CA HT moyen par jour',
      F(s.daily),
      'Journées de vente distinctes',
      'trend',
      prev.ca && s.sales.length ? P((s.ca - prev.ca) / prev.ca) + ' sur CA' : '—',
    ],
  ]);
  cards('rentabKpis', [
    ['Marge brute', F(s.marge), 'CA HT − coût des ventes', 'trophy'],
    ['Taux de marge', P(s.margin), 'Objectif ' + DB.config.objectifMarge + ' %', 'trend'],
    ['Charges d’exploitation', F(s.chgExpl), 'Hors amortissements et intérêts'],
    ['Excédent brut', F(s.ebe), 'Autres produits inclus', 'bank'],
    ['Résultat net', F(s.rn), s.status, 'trophy'],
    ['Rentabilité nette', P(ratio(s.rn, s.ca)), 'Résultat net / CA HT', 'trend'],
  ]);
  cards('secondKpis', [
    ['Trésorerie', F(s.cash), 'Solde au ' + p.end, 'bank'],
    [
      'Créances assurances',
      F(s.credit),
      'Dont non facturé ' + F(sum(Object.values(s.unbilled))),
      'shield',
    ],
    ['Dettes fournisseurs', F(s.debt), 'Dont échues ' + F(s.lateFourn)],
    ['Stock final', F(s.final), 'Valeur déclarée', 'box'],
    ['Achats nets', F(s.achats), 'Sur la période', 'box'],
    ['Capital restant dû', F(sum(s.loans, (x) => x.balance)), 'Prêts bancaires', 'bank'],
  ]);
  for (const [id, k, c] of [
    ['svgTrend', 'ca', '#059669'],
    ['svgAchats12', 'achats', '#2563eb'],
    ['svgMarges12', 'marge', '#10b981'],
    ['svgCharges12', 'chgExpl', '#d97706'],
    ['svgResultats12', 'rn', '#059669'],
    ['svgCashBars', 'cash', '#0d9488'],
  ])
    chart(id, series, k, c);
  distribution(
    'svgDonutAssur',
    DB.assurancesList.map((t) => [display(t), sum(s.sales, (x) => x.assurances[t.nom] || 0)]),
    s.assur,
  );
  distribution(
    'topFournList',
    DB.fournisseursMeta.map((t) => [
      display(t),
      sum(
        s.entries.achats.filter((x) => x.fourn === t.nom),
        amount,
      ),
    ]),
    s.achats,
  );
  html(
    'quickInsights',
    s.alerts
      .filter((x) => ['ALERTE', 'VIGILANCE'].includes(x.status))
      .slice(0, 3)
      .map((a) => `<a class="rpt-box" href="#sec-${a.section}">${esc(a.name + ' • ' + a.info)}</a>`)
      .join('') ||
      'Aucune anomalie sur les contrôles vérifiables. Consultez les alertes pour les données manquantes.',
  );
}
function renderPartners(s) {
  const modes = DB.modesPaiement.filter((t) => t.direct || s.sales.some((x) => x.encaissements[t.nom]));
  table(
    'tblVentesFull',
    [
      'Date',
      ...modes.map(display),
      'Comptant',
      ...DB.assurancesList.map(display),
      'Assurances',
      'TTC',
      'TVA',
      'HT',
      'Logiciel',
      'Écart',
      'Action',
    ],
    s.sales.map((v) => [
      v.date,
      ...modes.map((t) => money(v.encaissements[t.nom])),
      money(v.comp),
      ...DB.assurancesList.map((t) => money(v.assurances[t.nom])),
      money(v.assur),
      money(v.total),
      P(v.tva),
      money(v.ht),
      money(v.logiciel),
      money(v.logiciel == null ? null : v.total - v.logiciel),
      rowButtons('ventes', v),
    ]),
  );
  cards(
    'assurAgingKpis',
    s.aging.map((x, i) => [
      ['0 à 30 jours', '31 à 60 jours', '61 à 90 jours', 'Plus de 90 jours', 'Solde initial sans date'][
        i
      ],
      F(x),
      'Solde facturé par ancienneté',
      'shield',
    ]),
  );
  html(
    'assurStratBox',
    [
      'Créances ' + F(s.credit),
      'À facturer ' + F(sum(Object.values(s.unbilled))),
      'En retard ' + F(s.lateAss),
      'Encaissements de la période ' + F(sum(s.entries.reglAssur, amount)),
      'Part des ventes ' + P(ratio(s.assur, s.ttc)),
    ]
      .map((x) => '<div class="sim-highlight">' + esc(x) + '</div>')
      .join(''),
  );
  table(
    'tblAssurFull',
    [
      'Organisme',
      'Initial',
      'Ventes période',
      'Facturé à date',
      'Encaissé à date',
      'Rejets',
      'Ajustements',
      'À facturer',
      'Reste total',
    ],
    DB.assurancesList.map((t) => {
      const list = s.claims.filter((x) => x.org === t.nom),
        open = s.unbilled[t.nom];
      return [
        esc(display(t)),
        money(t.init),
        money(sum(s.sales, (x) => x.assurances[t.nom] || 0)),
        money(
          sum(
            list.filter((x) => !x.initial),
            amount,
          ),
        ),
        money(sum(list, (x) => x.paid)),
        money(sum(list, (x) => x.rejet || 0)),
        money(sum(list, (x) => x.ajust || 0)),
        money(open),
        money(open + sum(list, (x) => x.rest)),
      ];
    }),
  );
  table(
    'tblAssurBords',
    [
      'Référence',
      'Date',
      'Organisme',
      'N°',
      'Brut',
      'Rejet',
      'Ajustement',
      'Payé',
      'Reste',
      'Échéance',
      'Origine',
    ],
    s.claims.map((x) => [
      esc(x.uid || x.id),
      x.date,
      caption('assurancesList', x.org),
      esc(x.num),
      money(x.montant),
      money(x.rejet),
      money(x.ajust),
      money(x.paid),
      money(x.rest),
      x.ech,
      x.initial ? 'Initial' : x.externe ? 'Hors journal' : 'Ventes liées',
    ]),
  );
  cards('fournKpis', [
    ['Achats nets', F(s.achats), 'Période'],
    ['Dettes fournisseurs', F(s.debt), 'Soldes à date'],
    ['En retard', F(s.lateFourn), 'Au ' + s.asOf],
  ]);
  table(
    'tblFournRank',
    ['Fournisseur', 'Achats période', 'Part', 'Initial', 'Payé à date', 'Reste'],
    DB.fournisseursMeta
      .map((t) => {
        const bills = s.bills.filter((x) => x.fourn === t.nom),
          n = sum(
            s.entries.achats.filter((x) => x.fourn === t.nom),
            amount,
          );
        return [display(t), n, t.init, sum(bills, (x) => x.paid), sum(bills, (x) => x.rest)];
      })
      .sort((a, b) => b[1] - a[1])
      .map(([t, n, init, paid, b]) => [
        esc(t),
        money(n),
        P(ratio(n, s.achats)),
        money(init),
        money(paid),
        money(b),
      ]),
  );
  table(
    'tblFournEch',
    ['Horizon cumulé', 'Montant', 'Pièces'],
    [7, 15, 30, 60].map((n) => {
      const list = s.bills.filter((x) => x.rest && x.ech && x.ech <= addDays(s.asOf, n));
      return [n + ' jours • retards inclus', money(sum(list, (x) => x.rest)), list.length];
    }),
  );
  table(
    'tblFournFull',
    [
      'Date',
      'Fournisseur',
      'Facture',
      'HT',
      'TTC',
      'Remise',
      'Frais',
      'Net',
      'Payé',
      'Solde',
      'Échéance',
      'Observations',
    ],
    s.bills.map((x) => [
      x.date,
      caption('fournisseursMeta', x.fourn),
      esc(x.num),
      ...[x.ht, x.ttc, x.remise, x.frais, x.montant, x.paid, x.rest].map(money),
      x.ech,
      esc(x.obs),
    ]),
  );
}
const profit = (s) => [
  ['Ventes TTC', s.ttc],
  ['CA net HT', s.ca],
  ['Achats nets', s.achats],
  ['Coût des marchandises vendues', s.cmv],
  ['Marge brute', s.marge],
  ['Autres produits', s.autresProd],
  ['Charges de personnel', s.chgPers],
  ['Autres charges d’exploitation', s.chgExpl - s.chgPers],
  ['Charges d’exploitation', s.chgExpl],
  ['Excédent brut', s.ebe],
  ['Amortissements', s.amort],
  ['Résultat d’exploitation', s.resExpl],
  ['Charges financières', s.chgFin],
  ['Dont coût des emprunts', sum(s.repaid, R.finance)],
  ['Résultat avant impôt', s.resExpl == null ? null : s.resExpl - s.chgFin],
  ['Impôt sur le résultat', s.impot],
  ['Résultat net', s.rn],
];
function renderMoney(s, series, prev) {
  const exp = (id) => s.expenses.find((x) => x.id === id);
  table(
    'tblChargesCat',
    ['Catégorie', 'Engagé période', 'Payé période', 'Reste cumulé'],
    Object.keys(DB.subCats).map((cat) => {
      const finance = cat === 'Charges financières';
      return [
        esc(cat),
        money(
          sum(
            s.charges.filter((x) => x.cat === cat),
            amount,
          ) + (finance ? sum(s.repaid, R.finance) : 0),
        ),
        money(
          sum(
            s.entries.reglCharges.filter((r) => exp(r.piece)?.cat === cat),
            amount,
          ) + (finance ? sum(s.entries.remboursementsPrets, R.finance) : 0),
        ),
        money(
          sum(
            s.expenses.filter((x) => x.cat === cat),
            (x) => x.rest,
          ),
        ),
      ];
    }),
  );
  const included = new Set(s.charges.map((x) => x.id));
  table(
    'tblChargesFull',
    [
      'Date',
      'Période',
      'Catégorie',
      'Détail',
      'Libellé',
      'Montant',
      'Échéance',
      'Payé à date',
      'Reste',
      'Action',
    ],
    [...s.charges, ...s.expenses.filter((x) => !included.has(x.id) && x.rest)].map((x) => {
      const row = exp(x.id);
      return [
        x.date,
        x.periode,
        esc(x.cat),
        esc(DB.aliases[x.cat + '|' + x.sub] || x.sub),
        esc(x.lib),
        money(x.montant),
        x.ech,
        money(row?.paid),
        money(row?.rest),
        row?.rest
          ? btn('pay', 'Régler', x.id)
          : x.cat === R.amort
            ? 'Sans décaissement'
            : row
              ? 'Soldée'
              : 'Hors dates',
      ];
    }),
  );
  const annual = stats(DB, period(s.period.end.slice(0, 4) + '-01-01', s.period.end));
  table(
    'tblCompteExpl',
    ['Indicateur', 'Période', 'Depuis janvier ' + s.period.end.slice(0, 4), '% du CA HT'],
    profit(s).map(([label, v], i) => [label, money(v), money(profit(annual)[i][1]), P(ratio(v, s.ca))]),
  );
  table(
    'tblStocksFull',
    [
      'Mois',
      'Initial',
      'Achats',
      'Frais',
      'Ajustements',
      'Final',
      'Dépréciation informative',
      'CMV direct',
      'CMV retenu',
      'Marge',
      'Continuité',
    ],
    s.stocks.map((x, i) => [
      x.key,
      ...[
        x.init,
        x.bought,
        x.frais,
        x.ajust,
        x.final,
        x.deprec,
        x.cmvDirect,
        x.cost,
        series[i].marge,
      ].map(money),
      x.gap ? 'Écart avec le mois précédent' : x.init == null ? 'À renseigner' : '—',
    ]),
  );
  const edit = (k, key, name, v) =>
    key
      ? `<input type="number" step="1" class="inline-inp" data-field="${esc(name)}" data-month="${key}" data-list="${k}" aria-label="${esc(name + ' ' + key)}" value="${esc(v)}">`
      : money(v);
  table(
    'tblComptesTreso',
    ['Compte', 'Report', 'Entrées', 'Sorties', 'Solde à date', 'Réel en vue mois', 'Écart'],
    Object.values(s.accounts).map((x) => [
      esc(display(x)),
      ...[x.opening, x.in, x.out, x.balance].map(money),
      edit('tresoReel', s.period.key, x.nom, x.real),
      money(x.real == null ? null : x.real - x.balance),
    ]),
  );
  html(
    'tresoForecastBox',
    `<div class="rpt-box">Au ${s.asOf} • solde de la sélection ${money(s.cash)}. Échéances connues à 30 jours, retards inclus ${money(s.due30)}. Solde après paiements ${money(s.cash - s.due30)}.<br>Si tous les bordereaux arrivant à échéance sont encaissés (+${money(s.expected)}), estimation ${money(s.cash - s.due30 + s.expected)}. Hors créances échues, ventes futures, frais inconnus et ${money(s.uncertain)} sans date d’exigibilité.</div>`,
  );
  table(
    'tblTresoMonthly',
    [
      'Mois',
      'Comptant',
      'Règlements assurances',
      'Entrées',
      'Fournisseurs',
      'Charges payées',
      'Sorties',
      'Flux net',
      'Solde',
    ],
    series.map((x) => [
      x.key,
      ...[
        x.comptant,
        sum(x.entries.reglAssur, amount),
        x.enc,
        sum(x.entries.reglFourn, amount),
        sum(x.entries.reglCharges, amount),
        x.dec,
        x.enc - x.dec,
        x.cash,
      ].map(money),
    ]),
  );
  table(
    'tblTresoDaily',
    ['Date', 'Entrées', 'Sorties', 'Flux net'],
    Object.entries(s.dailyCash)
      .sort()
      .map(([k, v]) => [k, money(v.in), money(v.out), money(v.in - v.out)]),
  );
  cards('pretsKpis', [
    ['Emprunté', F(sum(s.loans, amount))],
    ['Capital restant', F(sum(s.loans, (x) => x.balance))],
    ['À payer à 30 jours', F(sum(s.loans, (x) => x.forecast)), 'Hors frais et assurance'],
    ['Échu non réglé', F(sum(s.loans, (x) => x.late)), 'Au ' + s.asOf],
  ]);
  table(
    'tblPretsPortfolio',
    [
      'Référence',
      'Banque',
      'Objet',
      'Début',
      'Taux',
      'Capital',
      'Repris et payé',
      'Restant',
      'Prochaine date',
      'Exigible',
      'État',
      'Détail',
    ],
    s.loans.map((x) => [
      esc(x.ref),
      esc(x.banque),
      esc(x.objet),
      x.dateDebut,
      P(x.taux / 100),
      money(x.montant),
      money(x.principal),
      money(x.balance),
      x.next,
      money(x.due),
      x.status,
      btn('schedule', 'Échéancier', x.id),
    ]),
  );
  table(
    'tblPretsRemb',
    [
      'Date',
      'Prêt',
      'Période',
      'Capital',
      'Intérêts',
      'Frais',
      'Assurance',
      'Total',
      'Mode',
      'Compte',
      'Référence',
    ],
    s.entries.remboursementsPrets.map((x) => [
      x.date,
      esc(s.loans.find((t) => t.id === x.pretId)?.ref),
      x.periode,
      ...[x.capital, x.interets, x.frais, x.assurance, x.capital + R.finance(x)].map(money),
      caption('modesPaiement', x.mode),
      caption('comptesList', x.compte),
      esc(x.ref),
    ]),
  );
  table(
    'tblBudget',
    ['Indicateur', 'Objectif en vue mois', 'Réalisé', 'Écart', 'Atteinte', 'État'],
    [
      ['CA HT', 'ca', s.sales.length ? s.ca : null],
      ['Achats', 'achats', s.achats || null],
      ['Marge brute', 'marge', s.marge],
      ['Charges', 'charges', s.chgExpl || null],
      ['Résultat net', 'rn', s.rn],
      ['Trésorerie', 'treso', s.movements || s.cash ? s.cash : null],
    ].map(([l, k, v]) => {
      const b = s.budget[k],
        diff = b == null || v == null ? null : v - b;
      return [
        l,
        edit('budgets', s.period.key, k, b),
        money(v),
        money(diff),
        P(ratio(v, b)),
        b == null
          ? 'À définir'
          : v == null
            ? 'À renseigner'
            : diff * (['achats', 'charges'].includes(k) ? -1 : 1) >= 0
              ? 'Favorable'
              : 'Défavorable',
      ];
    }),
  );
  const format = (n, u) =>
    n == null ? '—' : u === 'F' ? money(n) : u === '%' ? P(n) : fmt.format(n) + ' ' + u;
  const prev2 = stats(DB, R.previous(prev.period));
  const a = R.indicators(prev, prev2, DB.config.partFixe);
  table(
    'tblAnalyseRatios',
    ['Indicateur', 'Sélection', 'Période précédente', 'Calcul'],
    R.indicators(s, prev, DB.config.partFixe).map(([n, v, u, f], i) => [
      n,
      format(v, u),
      format(a[i][1], u),
      f,
    ]),
  );
}
function simulator() {
  const args = {};
  for (const k of ['CA', 'Chg', 'Marge', 'Ach', 'DSO', 'Det']) {
    const v = num('sim' + k);
    args[k] = v;
    txt(
      'lblSim' + k,
      (v > 0 ? '+' : '') + fmt.format(v) + (k === 'Marge' ? ' pts' : k === 'DSO' ? ' j' : ' %'),
    );
  }
  const x = R.simulate(S, args);
  html(
    'simResults',
    '<div class="tbl-wrap"><table>' +
      tab(
        ['Indicateur', 'Réel', 'Simulation'],
        [
          ['CA HT', 'ca'],
          ['Achats', 'achats'],
          ['Marge', 'marge'],
          ['Charges', 'charges'],
          ['Résultat net', 'rn'],
          ['Créances', 'credit'],
          ['Dettes', 'debt'],
          ['Trésorerie', 'cash'],
        ].map(([n, k]) => [n, money(k === 'charges' ? S.chgExpl : S[k]), money(x[k])]),
      ) +
      '</table></div><p class="rpt-box">Estimation à taux de marge constant, ajusté par le curseur. Les achats modifient la trésorerie et le stock supposé, sans modifier le coût vendu. Les variations de CA HT et de charges sont encaissées ou payées, hors effet TVA. Le délai agit sur les créances. Un résultat absent reste inconnu.</p>' +
      btn('neutral', 'Remettre à zéro'),
  );
}
function rowButtons(k, x) {
  return btn('edit', 'Modifier', x.id, k) + btn('void', 'Annuler', x.id, k);
}
function renderHistory(s) {
  const history = Object.entries(s.entries)
    .flatMap(([k, xs]) => xs.map((x) => [k, x]))
    .sort((a, b) => opDate(b[1]).localeCompare(opDate(a[1])));
  table(
    'history',
    ['Date', 'Opération', 'Pièce ou tiers', 'Montant', 'Actions'],
    history.map(([k, x]) => [
      opDate(x),
      kindName[k],
      esc([x.fourn, x.org, x.num, x.bord, x.ref, x.type, x.lib, x.compte].filter(Boolean).join(' • ')) ||
        '—',
      money(
        k === 'ventes'
          ? R.totals(x).total
          : k === 'remboursementsPrets'
            ? x.capital + R.finance(x)
            : x.montant,
      ),
      rowButtons(k, x) + btn('detail', 'Détail', x.id, k),
    ]),
  );
  table(
    'audit',
    ['Date UTC', 'Auteur', 'Action', 'Rubrique', 'Motif', 'Détails'],
    DB.journal
      .map((e, i) => [
        esc(e.at),
        esc(e.author),
        esc(e.action),
        esc(e.kind),
        esc(e.reason),
        btn('journal', 'Avant et après', i),
      ])
      .reverse(),
  );
  table(
    'tblAlertesFull',
    ['N°', 'Contrôle', 'Statut', 'Détail', 'Accès'],
    s.alerts.map((x, i) => [
      i + 1,
      x.name,
      `<span class="status-pill ${x.status === 'OK' ? 'st-ok' : x.status === 'ALERTE' ? 'st-bad' : 'st-warn'}">${x.status}</span>`,
      esc(x.info),
      `<a href="#sec-${x.section}">Consulter</a>`,
    ]),
  );
  txt('alertBadge', s.alerts.filter((a) => ['ALERTE', 'VIGILANCE'].includes(a.status)).length);
  table(
    'tblArchives',
    ['Date', 'Période • historique complet', 'CA', 'Marge', 'Résultat', 'Trésorerie', 'État', 'Actions'],
    DB.archives
      .map((a, i) => {
        const t = a.snapshot || a;
        return [
          a.date,
          esc(a.legacy ? a.periode : a.key + ' v' + a.version),
          ...[t.ca, t.marge, t.rn, t.cash ?? t.treso].map(money),
          a.legacy
            ? 'Ancien résumé • détail indisponible'
            : a.reopened
              ? 'Réouverte'
              : a.closed
                ? 'Clôturée'
                : 'Brouillon',
          a.legacy
            ? btn('old', 'Voir', i)
            : btn('archive', 'Consulter', i) +
              (a.closed && !a.reopened ? btn('reopen', 'Réouvrir', i) : ''),
        ];
      })
      .reverse(),
  );
}
function renderRefs() {
  for (const [k, id] of Object.entries({
    assurancesList: 'tblParamAssur',
    fournisseursMeta: 'tblParamFourn',
    modesPaiement: 'tblParamModes',
    comptesList: 'tblParamComptes',
  })) {
    table(
      id,
      ['Nom', 'Détail', 'Solde initial', 'État', 'Actions'],
      DB[k].map((t) => [
        esc(display(t)),
        k === 'modesPaiement'
          ? caption('comptesList', t.compte) + (t.direct ? ' • Ventes du jour' : '')
          : esc([t.cat, t.type, t.delai != null ? t.delai + ' j' : ''].filter(Boolean).join(' • ')),
        money(t.init),
        t.active === false ? 'Inactif' : 'Actif',
        btn('editRef', 'Modifier', t.nom, k) +
          btn('toggle', t.active === false ? 'Réactiver' : 'Désactiver', t.nom, k) +
          btn('remove', 'Supprimer', t.nom, k),
      ]),
    );
  }
  html(
    'paramSubCatsList',
    Object.entries(DB.subCats)
      .map(
        ([k, xs]) =>
          '<details><summary>' +
          esc(k) +
          '</summary>' +
          xs
            .map(
              (n) =>
                '<div>' +
                esc(DB.aliases[k + '|' + n] || n) +
                ' ' +
                btn('renameSub', 'Modifier', n, k) +
                btn('toggleSub', DB.inactive.includes(k + '|' + n) ? 'Réactiver' : 'Désactiver', n, k) +
                btn('removeSub', 'Supprimer', n, k) +
                '</div>',
            )
            .join('') +
          '</details>',
      )
      .join(''),
  );
}
function renderAll() {
  const p = selectedPeriod();
  S = stats(DB, p);
  const prev = stats(DB, R.previous(p));
  const series = p.keys.map((k) => {
    const first = k + '-01',
      end = R.end(k);
    const x = p.key
      ? S
      : stats(DB, period(first > p.start ? first : p.start, end < p.end ? end : p.end));
    return {
      ...x,
      key: k,
      ca: x.sales.length ? x.ca : null,
      achats: x.achats || null,
      chgExpl: x.charges.length ? x.chgExpl : null,
    };
  });
  // Les courbes gardent leurs douze repères dans la vue mensuelle.
  const timeline = p.key
    ? Array.from({ length: 12 }, (_, i) => {
        const key = R.shift(p.key, i - 11),
          x = i === 11 ? S : stats(DB, period(key));
        return {
          key,
          ca: x.sales.length ? x.ca : null,
          achats: x.achats || null,
          marge: x.marge,
          chgExpl: x.charges.length ? x.chgExpl : null,
          rn: x.rn,
          cash: x.movements || x.cash ? x.cash : null,
        };
      })
    : series;
  document.querySelector('#sec-charts .section-title').textContent = p.key
    ? 'D. Évolutions sur 12 mois jusqu’à ' + labelMonth(p.key) + ' • répartitions du mois'
    : 'D. Évolutions et répartitions sur la période sélectionnée';
  for (const el of all('#sec-charts .card-head h3').slice(0, 6))
    el.textContent =
      el.textContent.replace(/ \(période\)| \(12 mois\)/g, '') + (p.key ? ' (12 mois)' : ' (période)');
  renderOverview(S, prev, timeline);
  renderPartners(S);
  renderMoney(S, series, prev);
  renderHistory(S);
  renderRefs();
  simulator();
  labels();
}
