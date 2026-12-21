'use strict';
(function (R) {
  const {
    sum,
    days,
    shift,
    month,
    end,
    inside,
    booked,
    opDate,
    addDays,
    documents,
    period,
    assert,
    clone,
    totals,
  } = R;
  const ratio = (a, b) => (a != null && b > 0 ? a / b : null);
  const amount = (x) => x.montant,
    rest = (x) => x.rest;
  const finance = (x) => x.interets + x.frais + x.assurance;
  function loanState(p, paid, at) {
    const principal = p.capitalRepris + sum(paid, (x) => x.capital);
    let cap = principal,
      old = p.capitalRepris,
      interest = sum(paid, (x) => x.interets);
    const schedule = R.schedule(p);
    for (const line of schedule) {
      // La reprise est un capital, les intérêts des échéances entièrement reprises sont présumés réglés.
      const historic = old >= line.capital && old > 0;
      const owed = historic ? 0 : line.interets;
      line.rest = Math.max(0, line.capital - cap) + Math.max(0, owed - interest);
      old = Math.max(0, old - line.capital);
      cap = Math.max(0, cap - line.capital);
      interest = Math.max(0, interest - owed);
      line.status = !line.rest
        ? 'Soldée'
        : line.rest < line.total
          ? 'Partielle'
          : line.date < at
            ? 'En retard'
            : 'À venir';
    }
    const balance = p.montant - principal;
    const next = schedule.find((x) => x.rest);
    const unpaid = (until) =>
      sum(
        schedule.filter((x) => x.date <= until),
        rest,
      );
    return {
      ...p,
      principal,
      balance,
      interest: sum(paid, (x) => x.interets),
      fees: sum(paid, (x) => x.frais),
      insurance: sum(paid, (x) => x.assurance),
      due: unpaid(at),
      late: unpaid(addDays(at, -1)),
      forecast: unpaid(addDays(at, 30)),
      next: next?.date || null,
      status: next?.status || 'Soldée',
      schedule,
    };
  }
  function cashflow(d, p) {
    const accounts = Object.fromEntries(
      d.comptesList.map((c) => [c.nom, { ...c, opening: c.init, in: 0, out: 0, balance: c.init }]),
    );
    const dailyCash = {};
    let enc = 0,
      dec = 0,
      movements = 0;
    function add(dt, name, n, transfer = false) {
      if (dt > p.end || !n) return;
      const c = accounts[name];
      c.balance += n;
      movements++;
      if (dt < p.start) {
        c.opening += n;
        return;
      }
      c[n > 0 ? 'in' : 'out'] += Math.abs(n);
      if (transfer) return;
      const line = (dailyCash[dt] ??= { in: 0, out: 0 });
      if (n > 0) {
        enc += n;
        line.in += n;
      } else {
        dec -= n;
        line.out -= n;
      }
    }
    for (const v of d.ventes)
      for (const [k, n] of Object.entries(v.encaissements)) add(v.date, v.comptes[k], n);
    for (const x of d.reglAssur) add(x.date, x.compte, x.montant);
    for (const x of [...d.reglCharges, ...d.reglFourn]) add(x.date, x.compte, -x.montant);
    for (const x of d.prets) if (x.creditTreso) add(x.dateDebut, x.compteCredit, x.montant);
    for (const x of d.remboursementsPrets) add(x.date, x.compte, -x.capital - finance(x));
    for (const x of d.tresoMvts) {
      if (x.inCompte) add(x.date, x.inCompte, x.montant, x.type === R.transfer);
      if (x.outCompte) add(x.date, x.outCompte, -x.montant, x.type === R.transfer);
    }
    const cash = sum(Object.values(accounts), (c) => c.balance);
    return { accounts, cash, dailyCash, enc, dec, movements };
  }
  function stats(d, p, clock = R.today()) {
    const at = p.end,
      asOf = inside(p, clock) ? clock : at;
    const selected = (x) => inside(p, opDate(x)),
      book = (x) => inside(p, booked(x));
    const entries = Object.fromEntries(R.rows.map((k) => [k, d[k].filter(selected)]));
    const sales = entries.ventes.map((v) => ({ ...v, ...totals(v) }));
    const ca = sum(sales, (x) => x.ht),
      ttc = sum(sales, (x) => x.total),
      assur = sum(sales, (x) => x.assur),
      comptant = ttc - assur;
    const daily = ratio(ca, new Set(sales.map((v) => v.date)).size);
    const charges = d.charges.filter(book),
      repaid = d.remboursementsPrets.filter(book);
    const achats = sum(entries.achats, amount);
    const autresProd = sum(
      entries.tresoMvts.filter((t) => t.type === 'Autres recettes'),
      amount,
    );
    const category = (cat) =>
      sum(
        charges.filter((x) => x.cat === cat),
        amount,
      );
    const amort = category(R.amort),
      impot = category('Impôt sur le résultat'),
      chgPers = category('Charges de personnel');
    const chgFin = category('Charges financières') + sum(repaid, finance);
    const chgExpl = sum(charges, amount) - amort - impot - category('Charges financières');
    const stocks = p.keys.map((k) => {
      const st = d.stocks[k] || {},
        prev = d.stocks[shift(k, -1)];
      const bought = sum(
        entries.achats.filter((x) => month(x.date) === k),
        amount,
      );
      const active = !!(
        d.stocks[k] ||
        bought ||
        sales.some((v) => month(v.date) === k) ||
        [...charges, ...repaid].some((x) => x.periode === k) ||
        entries.tresoMvts.some((x) => month(x.date) === k && x.type === 'Autres recettes')
      );
      const complete = p.start <= k + '-01' && at >= end(k);
      const cost = complete
        ? (st.cmvDirect ??
          (st.init != null && st.final != null
            ? st.init + bought + st.frais - st.final + st.ajust
            : null))
        : null;
      const gap = prev?.final != null && st.init != null && prev.final !== st.init;
      return { key: k, ...st, active, bought, cost, gap, complete };
    });
    const active = stocks.filter((x) => x.active);
    const cmv =
      active.length && active.every((x) => x.cost != null && x.cost >= 0)
        ? sum(active, (x) => x.cost)
        : null;
    const marge = cmv === null ? null : ca - cmv;
    const ebe = marge === null ? null : marge + autresProd - chgExpl;
    const resExpl = ebe === null ? null : ebe - amort;
    const rn = resExpl === null ? null : resExpl - chgFin - impot;
    const final = at === end(month(at)) ? (stocks.at(-1).final ?? null) : null;
    const bills = documents(d, 'achats', at),
      claims = documents(d, 'assurBords', at),
      expenses = documents(d, 'charges', at);
    const debt = sum(bills, rest),
      late = (list) =>
        sum(
          list.filter((x) => x.ech && x.ech < asOf),
          rest,
        );
    const unbilled = Object.fromEntries(
      d.assurancesList.map((t) => [t.nom, sum(R.unbilled(d, t.nom, at), rest)]),
    );
    const credit = sum(claims, rest) + sum(Object.values(unbilled));
    const aging = [0, 0, 0, 0, 0];
    for (const b of claims) {
      const age = b.date ? days(b.date, asOf) : null;
      aging[age === null ? 4 : age <= 30 ? 0 : age <= 60 ? 1 : age <= 90 ? 2 : 3] += b.rest;
    }
    const loans = d.prets
      .filter((p) => p.dateDebut <= at)
      .map((p) =>
        loanState(
          p,
          d.remboursementsPrets.filter((r) => r.pretId === p.id && r.date <= at),
          asOf,
        ),
      );
    const flow = cashflow(d, p);
    const forecastDate = addDays(asOf, 30);
    const due = (list) =>
      sum(
        list.filter((x) => x.ech && x.ech <= forecastDate),
        rest,
      );
    const due30 = due(bills) + due(expenses) + sum(loans, (x) => x.forecast);
    const expected = sum(
      claims.filter((x) => x.ech >= asOf && x.ech <= forecastDate),
      rest,
    );
    const uncertain = sum(
      [...bills, ...expenses].filter((x) => !x.ech),
      rest,
    );
    const budget = {};
    if (p.full)
      for (const field of ['ca', 'achats', 'marge', 'charges', 'rn', 'treso']) {
        const keys = field === 'treso' ? [month(at)] : p.keys;
        if (keys.every((k) => d.budgets[k]?.[field] != null))
          budget[field] = sum(keys, (k) => d.budgets[k][field]);
      }
    const reconciled = at === end(month(at)) ? d.tresoReel[month(at)] || {} : {};
    for (const c of Object.values(flow.accounts)) c.real = reconciled[c.nom] ?? null;
    const s = {
      period: p,
      asOf,
      entries,
      sales,
      ca,
      ttc,
      assur,
      comptant,
      daily,
      charges,
      repaid,
      achats,
      autresProd,
      amort,
      impot,
      chgPers,
      chgFin,
      chgExpl,
      stocks,
      cmv,
      marge,
      ebe,
      resExpl,
      rn,
      final,
      bills,
      claims,
      expenses,
      debt,
      unbilled,
      credit,
      aging,
      loans,
      ...flow,
      due30,
      expected,
      uncertain,
      budget,
      lateAss: late(claims),
      lateFourn: late(bills),
      margin: ratio(marge, ca),
      status: cmv === null || stocks.some((x) => x.gap) ? 'Provisoire' : 'Valorisé',
    };
    s.alerts = alerts(d, s, clock);
    return s;
  }
  function indicators(s, prev, fix) {
    const { ca, ttc, period: p, final } = s;
    const avg = s.stocks.every((x) => x.complete && x.init != null && x.final != null)
      ? sum(s.stocks, (x) => ((x.init + x.final) * days(x.key + '-01', shift(x.key, 1) + '-01')) / 2) /
        p.days
      : null;
    const rotation = s.cmv != null ? ratio((s.cmv * 365) / p.days, avg) : null;
    const diff = sum(s.entries.assurBords, (x) => x.ajust - x.rejet);
    return [
      [
        'Croissance du CA HT',
        s.sales.length ? ratio(ca - prev.ca, prev.ca) : null,
        '%',
        'Période précédente de même durée',
      ],
      ['CA moyen journalier', s.daily, 'F', 'CA HT / jours de vente distincts'],
      ['Part comptant', ratio(s.comptant, ttc), '%', 'Comptant / TTC'],
      ['Part assurances', ratio(s.assur, ttc), '%', 'Assurances / TTC'],
      ['Taux de marge brute', s.margin, '%', 'Marge / CA HT'],
      ['Charges d’exploitation', ratio(s.chgExpl, ca), '%', 'Charges d’exploitation / CA HT'],
      ['Rentabilité nette', ratio(s.rn, ca), '%', 'Résultat / CA HT'],
      [
        'Seuil de rentabilité',
        ratio(((s.chgExpl + s.amort + s.chgFin) * fix) / 100, s.margin),
        'F',
        'Charges fixes estimées / taux de marge',
      ],
      ['Rotation des stocks', rotation, '× / an', 'CMV annualisé / stock moyen pondéré'],
      ['Durée de stockage', ratio(365, rotation), 'j', '365 / rotation'],
      ['Délai assurances', ratio(s.credit * p.days, s.assur), 'j', 'Créances × jours / ventes assurées'],
      ['Délai fournisseurs', ratio(s.debt * p.days, s.achats), 'j', 'Dettes × jours / achats'],
      [
        'Besoin en fonds de roulement',
        final == null ? null : final + s.credit - s.debt,
        'F',
        'Stock final + créances − dettes fournisseurs',
      ],
      ['Flux net', s.enc - s.dec, 'F', 'Entrées − sorties hors transferts'],
      [
        'Couverture à 30 jours',
        ratio(s.cash, s.due30),
        '×',
        'Solde / échéances connues, retards compris',
      ],
      ['Variation dettes', s.achats - sum(s.entries.reglFourn, amount), 'F', 'Achats − paiements'],
      [
        'Variation créances',
        s.assur +
          diff +
          sum(
            s.entries.assurBords.filter((x) => x.externe),
            amount,
          ) -
          sum(s.entries.reglAssur, amount),
        'F',
        'Part assurée + pièces externes ± corrections − encaissements',
      ],
    ];
  }
  function alerts(d, s, clock) {
    const result = [];
    function add(name, section, known, bad, info = '', severity = 'ALERTE') {
      const status = bad ? severity : known ? 'OK' : 'Non vérifiable';
      result.push({
        name,
        section,
        status,
        info: bad ? info : known ? 'Contrôle effectué' : 'Données insuffisantes',
      });
    }
    const invoices = s.entries.achats,
      all = Object.values(s.entries).flat();
    const real = Object.values(s.accounts).filter((x) => x.real != null);
    const gaps = real.filter((x) => x.real !== x.balance);
    const future = all.filter((x) => opDate(x) > clock);
    const diff = s.sales.filter((x) => x.logiciel != null && x.total !== x.logiciel);
    const neg = [
      ...s.stocks.filter((x) => x.cost < 0).map((x) => x.key),
      ...Object.values(s.accounts)
        .filter((x) => x.balance < 0)
        .map(R.display),
    ];
    const late = s.loans.filter((x) => x.late);
    const duplicate = invoices.filter((x, i) =>
      invoices.some(
        (y, j) =>
          j < i &&
          x.fourn === y.fourn &&
          R.norm(x.num) === R.norm(y.num) &&
          x.date.slice(0, 4) === y.date.slice(0, 4),
      ),
    );
    const sold = new Set(s.sales.flatMap((v) => Object.values(v.comptes)));
    const mismatches = gaps.filter((x) => sold.has(x.nom));
    const ids = (xs) => xs.map((x) => x.num || x.ref || opDate(x)).join(', ');
    add('Doublons fournisseurs', 'fournisseurs', invoices.length, duplicate.length, ids(duplicate));
    add(
      'Dettes fournisseurs échues',
      'fournisseurs',
      s.bills.some((x) => x.ech),
      s.lateFourn,
      ids(s.bills.filter((x) => x.ech < s.asOf && x.rest)),
    );
    add(
      'Assurances en retard',
      'assurances',
      s.claims.some((x) => x.ech),
      s.lateAss,
      ids(s.claims.filter((x) => x.ech < s.asOf && x.rest)),
    );
    add('Dates futures', 'historique', all.length, future.length, ids(future), 'VIGILANCE');
    add(
      'Soldes ou coûts négatifs',
      'tresorerie',
      s.movements || s.cmv != null,
      neg.length,
      neg.join(', '),
    );
    add(
      'Écart avec le logiciel',
      'ventes',
      s.sales.length && s.sales.every((x) => x.logiciel != null),
      diff.length,
      ids(diff),
      'VIGILANCE',
    );
    add(
      'Comptant et soldes rapprochés',
      'tresorerie',
      sold.size && [...sold].every((k) => s.accounts[k].real != null),
      mismatches.length,
      mismatches.map(R.display).join(', '),
    );
    add(
      'Valorisation et continuité',
      'tresorerie',
      s.stocks.some((x) => x.active),
      s.stocks.some((x) => x.active && (x.cost == null || x.gap || x.cost < 0)),
      'Vérifier les stocks et le CMV',
      'VIGILANCE',
    );
    add(
      'Catégories de charges',
      'charges',
      s.charges.length,
      s.charges.some((x) => !d.subCats[x.cat]?.includes(x.sub)),
      'Vérifier les sous-catégories',
    );
    add(
      'Écarts de rapprochement',
      'tresorerie',
      real.length === d.comptesList.length && real.length,
      gaps.length,
      gaps.map(R.display).join(', '),
    );
    const known = s.movements || d.comptesList.some((c) => c.init) || real.length;
    add(
      'Seuil de trésorerie',
      'tresorerie',
      known,
      known && s.cash < d.config.tresoSeuil,
      'Solde inférieur au seuil de ' + d.config.tresoSeuil + ' ' + d.config.devise,
    );
    add('Échéances bancaires', 'prets', s.loans.length, late.length, ids(late));
    return result;
  }
  function simulate(s, { CA = 0, Chg = 0, Marge = 0, Ach = 0, DSO = 0, Det = 0 }) {
    const ca = Math.round(s.ca * (1 + CA / 100)),
      achats = Math.round(s.achats * (1 + Ach / 100)),
      charges = Math.round(s.chgExpl * (1 + Chg / 100));
    const marge = s.marge == null ? null : Math.round(s.marge * (1 + CA / 100) + (ca * Marge) / 100);
    const rn = marge == null ? null : marge + s.autresProd - charges - s.amort - s.impot - s.chgFin;
    const credit = Math.max(0, Math.round(s.credit + (DSO * s.assur) / s.period.days));
    const debt = Math.round(s.debt * (1 + Det / 100));
    const cash =
      s.cash + ca - s.ca + s.chgExpl - charges + s.achats - achats + s.credit - credit + debt - s.debt;
    return { ca, achats, charges, marge, rn, cash, credit, debt };
  }
  function closeMonth(d, key, author, draft = false) {
    assert(!R.current(d, key), 'Mois déjà clôturé.');
    const snapshot = stats(d, period(key));
    assert(
      draft || snapshot.status === 'Valorisé',
      'Coût incomplet ou stock incohérent. Enregistrez un brouillon.',
    );
    const version = 1 + d.archives.filter((a) => a.key === key).length;
    const a = {
      id: R.uid(),
      key,
      date: R.today(),
      at: new Date().toISOString(),
      version,
      author,
      closed: !draft,
      config: clone(d.config),
      snapshot: clone(snapshot),
    };
    d.archives.push(a);
    R.trace(d, draft ? 'Brouillon' : 'Clôture', 'archives', null, a.id, key, author);
  }
  function reopen(d, key, reason, author) {
    const a = R.current(d, key);
    assert(a && reason?.trim(), 'Précisez le motif de réouverture.');
    a.reopened = { author, reason, at: new Date().toISOString() };
    R.trace(d, 'Réouverture', 'archives', a.id, a.reopened, reason, author);
  }
  Object.assign(R, { stats, indicators, finance, simulate, closeMonth, reopen, loanState, ratio });
})(globalThis.R);
