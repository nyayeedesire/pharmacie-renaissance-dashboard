'use strict';
function usedRef(d, k, name) {
  const relevant = {
    fournisseursMeta: ['fourn'],
    assurancesList: ['org'],
    modesPaiement: ['mode'],
    comptesList: ['compte', 'inCompte', 'outCompte', 'compteCredit'],
  }[k];
  return (
    lookup(k, name).init ||
    R.rows.some((list) =>
      d[list].some(
        (x) =>
          relevant.some((f) => x[f] === name) ||
          (k === 'assurancesList' && x.assurances?.[name] != null) ||
          (k === 'modesPaiement' && x.encaissements?.[name] != null) ||
          (k === 'comptesList' && x.comptes && Object.values(x.comptes).includes(name)),
      ),
    ) ||
    (k === 'comptesList' &&
      (d.modesPaiement.some((x) => x.compte === name) ||
        Object.values(d.tresoReel).some((x) => x[name] != null))) ||
    d.journal.some(
      (x) =>
        JSON.stringify([x.before, x.after]).includes(JSON.stringify(name)) && R.rows.includes(x.kind),
    )
  );
}
function inspectData(x) {
  modal('Détail enregistré', '<pre>' + esc(JSON.stringify(x, null, 2)) + '</pre>');
}
function settingsTab(id) {
  document.querySelector('[data-ppane="' + id + '"]').click();
  $('sec-parametres').scrollIntoView();
}
async function handleAction(e) {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const { act, key, kind: k } = el.dataset;
  if (
    activeEdit &&
    !['cancelEdit', 'detail', 'journal', 'old', 'schedule', 'archive', 'neutral'].includes(act)
  )
    throw Error('Terminez la correction en cours.');
  const row = R.rows.includes(k) ? DB[k].find((t) => String(t.id) === key) : null;
  if (act === 'cancelEdit') return finish(activeEdit.form);
  if (act === 'original') return $('btnExportJson').click();
  if (act === 'migrate') return restorePreview(store.old, 'Navigateur');
  if (act === 'rescue') {
    const bytes = localStorage.getItem(key);
    assert(bytes, 'Aucune copie disponible à cet emplacement.');
    return restorePreview(bytes, 'Copie de secours');
  }
  if (act === 'detail') return inspectData(row);
  if (act === 'journal') return inspectData(DB.journal[key]);
  if (act === 'old') return inspectData(DB.archives[key]);
  if (act === 'edit') return editOperation(k, row);
  if (act === 'pay') return payExpense(key);
  if (act === 'void') {
    assert(!hasLinks(k, row.id), 'Annulez d’abord les opérations liées.');
    const reason = why('Motif de l’annulation de cette opération du ' + opDate(row));
    if (!confirm('Annuler cette ligne et conserver son historique ?')) return;
    await commit(
      (d) => {
        d[k] = d[k].filter((t) => t.id !== row.id);
        R.trace(d, 'Annulation', k, row, null, reason, author);
      },
      { sync: true },
    );
  }
  if (act === 'schedule') {
    const x = S.loans.find((x) => String(x.id) === key);
    txt('amortModalTitle', x.ref + ' • ' + x.banque);
    txt('amortModalSub', 'Échéancier théorique hors frais et assurance • situation au ' + S.asOf);
    html(
      'amortContent',
      '<div class="tbl-wrap"><table>' +
        tab(
          ['Échéance', 'Capital', 'Intérêts', 'Total', 'Capital théorique restant', 'À payer', 'État'],
          x.schedule.map((t) => [
            t.date,
            ...[t.capital, t.interets, t.total, t.balance, t.rest].map(money),
            t.status,
          ]),
        ) +
        '</table></div>',
    );
    showModalLayer('amort');
  }
  if (act === 'neutral') {
    for (const el of all('input[type=range]')) el.value = 0;
    simulator();
  }
  if (act === 'editRef') {
    const [form, tabId, id, map] = refs[k],
      t = lookup(k, key);
    settingsTab(tabId);
    editNotice(k, t, form);
    set(id, display(t));
    fill(map, t);
  }
  if (['toggle', 'remove'].includes(act)) {
    if (act === 'remove') {
      assert(
        !usedRef(DB, k, key),
        'Cet élément est lié à un historique ou à un compte. Désactivez-le pour conserver les écritures.',
      );
      if (!confirm('Supprimer cet élément sans historique ?')) return;
    }
    await commit(
      (d) => {
        const x = d[k].find((t) => t.nom === key),
          old = clone(x);
        if (act === 'remove') d[k] = d[k].filter((t) => t.nom !== key);
        else x.active = x.active === false;
        d.fournisseursList = d.fournisseursMeta.map((t) => t.nom);
        R.trace(
          d,
          'Paramètres',
          k,
          old,
          act === 'remove' ? null : x,
          act === 'remove' ? 'Suppression sans historique' : 'Changement de disponibilité',
          author,
        );
      },
      { sync: true },
    );
  }
  if (['toggleSub', 'renameSub', 'removeSub'].includes(act)) {
    const code = k + '|' + key;
    await commit(
      (d) => {
        const old = d.aliases[code] || key;
        if (act === 'toggleSub')
          d.inactive = d.inactive.includes(code)
            ? d.inactive.filter((n) => n !== code)
            : d.inactive.concat(code);
        if (act === 'renameSub') {
          const name = why('Nouveau libellé pour ' + old);
          assert(
            !d.subCats[k].some((t) => t !== key && R.norm(d.aliases[k + '|' + t] || t) === R.norm(name)),
            'Nom déjà utilisé.',
          );
          d.aliases[code] = name;
        }
        if (act === 'removeSub') {
          assert(
            !d.charges.some((c) => c.cat === k && c.sub === key) &&
              !d.journal.some((e) => e.before?.sub === key),
            'Sous-catégorie liée à un historique.',
          );
          if (!confirm('Supprimer cette sous-catégorie ?')) abort();
          d.subCats[k] = d.subCats[k].filter((n) => n !== key);
          delete d.aliases[code];
          d.inactive = d.inactive.filter((n) => n !== code);
        }
        R.trace(
          d,
          'Paramètres',
          k,
          old,
          act === 'removeSub'
            ? null
            : { nom: d.aliases[code] || key, active: !d.inactive.includes(code) },
          'Sous-catégories',
          author,
        );
      },
      { sync: true },
    );
  }
  if (act === 'archive') {
    const a = DB.archives[key];
    report(
      a.snapshot,
      a.config,
      (a.closed ? 'Clôture' : 'Brouillon') + ' v' + a.version + (a.reopened ? ' • réouverte' : ''),
    );
  }
  if (act === 'reopen') {
    const a = DB.archives[key],
      reason = why('Motif de réouverture de ' + a.key);
    if (prompt('Tapez ROUVRIR pour confirmer la réouverture de ' + a.key) === 'ROUVRIR')
      await commit((d) => R.reopen(d, a.key, reason, author), { reopen: true });
  }
}
function wire() {
  $('rp_frais').previousElementSibling.textContent = 'Frais bancaires';
  $('rp_frais').parentElement.insertAdjacentHTML(
    'afterend',
    field('Assurance emprunt', input('rp_assurance')),
  );
  $('form-assur-bord')
    .querySelector('.live-preview')
    .insertAdjacentHTML(
      'beforebegin',
      '<p class="safety">Montant à facturer par vente, avant rejet ou ajustement</p><label class="safety"><input type="checkbox" id="ab_ext"> Pièce hors journal, indépendante des ventes saisies</label><div id="ab_links" class="form-grid"></div>',
    );
  for (const el of all('input[type=number]'))
    el.step = ['pr_taux', 'pg_tva', 'pg_partfixe', 'pg_objmarge', 'partFixeInput'].includes(el.id)
      ? 'any'
      : '1';
  for (const el of all('#tm_type option'))
    if (![R.transfer, ...R.incoming, ...R.outgoing].includes(el.value)) el.remove();
  $('tm_type').onchange = () => {
    const type = val('tm_type');
    for (const [id, disabled] of [
      ['tm_in', R.outgoing.includes(type)],
      ['tm_out', R.incoming.includes(type)],
    ]) {
      $(id).disabled = disabled;
      if (disabled) set(id, '');
    }
  };
  $('btnAddFourn').onclick = guard(async () => {
    const name = val('a_new_fourn').toUpperCase();
    assert(name, 'Précisez le nom du fournisseur.');
    if (!lookup('fournisseursMeta', name))
      await commit(
        (d) => {
          d.fournisseursMeta.push({ nom: name, cat: 'Petit fournisseur', delai: 30, init: 0 });
          d.fournisseursList.push(name);
        },
        { sync: true },
      );
    set('a_fourn', name);
    set('a_new_fourn', '');
    updateDue('a');
  });
  for (const a of all('#sec-saisie a[href="#sec-parametres"]'))
    a.onclick = () =>
      settingsTab(
        a.textContent.includes('moyen')
          ? 'pp-modes'
          : a.textContent.includes('compte')
            ? 'pp-comptes'
            : 'pp-assur',
      );
  for (const p of ['a', 'ab']) {
    $(p + '_ech').oninput = () => {
      $(p + '_ech').dataset.forced = val(p + '_ech') ? '1' : '';
    };
    for (const id of [p + '_date', p === 'a' ? 'a_fourn' : 'ab_org'])
      $(id).onchange = () => {
        updateDue(p);
        if (p === 'ab') links();
      };
    $(p + '_ech').insertAdjacentHTML(
      'afterend',
      '<button class="btn btn-ghost small" type="button" id="' +
        p +
        '_auto">Délai du partenaire</button>',
    );
    $(p + '_auto').onclick = () => updateDue(p, true);
  }
  $('ab_ext').onchange = links;
  $('a_ht').onchange = () => {
    if (!val('a_ttc')) set('a_ttc', val('a_ht'));
    preview();
  };
  for (const p of ['rf', 'ra']) {
    for (const k of [p + '_date', p === 'rf' ? 'rf_fourn' : 'ra_org']) $(k).onchange = () => openDocs(p);
  }
  for (const p of ['rf', 'ra', 'c', 'rp']) $(p + '_mode').onchange = () => paymentDefault(p);
  for (const p of ['c', 'rp'])
    $(p + '_date').onchange = () => set(p + '_periode', month(val(p + '_date')));
  $('c_cat').onchange = subCats;
  $('st_mois').onchange = loadStock;
  $('sec-saisie').oninput = preview;
  for (const el of all('input[type=range]')) el.oninput = simulator;
  $('partFixeInput').onchange = guard(async () => {
    if ($('partFixeInput').reportValidity())
      await commit(
        (d) => {
          d.config.partFixe = num('partFixeInput');
        },
        { sync: true },
      );
  });
  document.addEventListener(
    'change',
    guard(async (e) => {
      const el = e.target;
      if (!el.dataset.list) return;
      const { list, field, month: key } = el.dataset;
      try {
        assert(el.checkValidity(), 'Utilisez des francs entiers.');
        await changeSetting(list, key, field, el.value === '' ? null : +el.value);
      } catch (e) {
        renderAll();
        throw e;
      }
    }),
  );
  document.addEventListener('click', guard(handleAction));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if ($('bilanModal').classList.contains('open')) $('btnCloseBilan').click();
      if ($('amortModal').classList.contains('open')) $('btnCloseAmort').click();
      closeMenu();
    }
  });
  $('btnCloturerMois').onclick = guard(() => {
    assert(!activeEdit && !blocked, 'Terminez la correction ou la restauration en cours.');
    const key = requestedMonth(),
      s = stats(DB, period(key));
    assert(!R.current(DB, key), 'Période déjà clôturée.');
    modal(
      'Archiver ' + labelMonth(key),
      `<p>${s.status} • CA HT ${money(s.ca)} • Résultat ${money(s.rn)} • Trésorerie ${money(s.cash)}</p><p>La clôture fige également les reports antérieurs. Le brouillon laisse les saisies ouvertes.</p>${field('Type d’archive', '<select id="archiveType">' + options([['draft', 'Brouillon'], ...(s.status === 'Valorisé' ? [['close', 'Clôture validée']] : [])]) + '</select>')}`,
      'Archiver',
      () => commit((d) => R.closeMonth(d, key, author, val('archiveType') === 'draft'), { focus: key }),
    );
  });
  $('btnGenBilan').onclick = () => generateBilanMensuel();
  $('secondReport').onclick = () => generateBilanMensuel();
  $('printMonthly').onclick = () => generateBilanMensuel(true);
  $('printReport').onclick = () => window.print();
  $('refresh').onclick = guard(() => {
    renderAll();
    showToast('Données et calculs actualisés');
  });
  select(
    'monthSelect',
    R.MOIS_FR.map((m, i) => [i + 1, m]),
  );
  set('fltStart', today().slice(0, 4) + '-01-01');
  set('fltEnd', today());
  $('fltStart').setAttribute('aria-label', 'Début de période');
  $('fltEnd').setAttribute('aria-label', 'Fin de période');
  for (const id of ['monthSelect', 'yearSelect', 'quarterSelect', 'filterMode', 'fltStart', 'fltEnd'])
    $(id).onchange = guard(() => {
      const p = selectedPeriod();
      $('warning').hidden = true;
      if (p.key) {
        set('st_mois', p.key);
        loadStock();
      }
      renderAll();
    });
  new ResizeObserver(([entry]) =>
    document.documentElement.style.setProperty('--offset', entry.target.offsetHeight + 12 + 'px'),
  ).observe(document.querySelector('.topbar'));
}
fileControlsInit();
$('localAuthor').onchange = () => {
  if (!R.cloudConfig) author = val('localAuthor') || 'Utilisateur local';
};
openStore();
wire();
registerForms();
focusMonth(today());
syncForms(true);
renderAll();
if (R.cloudConfig) startSync();
