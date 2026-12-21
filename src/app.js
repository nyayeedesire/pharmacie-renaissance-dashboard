'use strict';
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.style.display = 'block';
  clearTimeout(window._tt);
  window._tt = setTimeout(() => {
    t.style.display = 'none';
  }, 3000);
}

// Navigation Drawer Mobile
const sidebar = document.getElementById('sidebar');
const backdrop = document.getElementById('backdrop');
const closeMenu = () => {
  sidebar.classList.remove('open');
  backdrop.classList.remove('open');
  document.body.style.overflow = '';
};
document.getElementById('openDrawer').onclick = () => {
  sidebar.classList.add('open');
  backdrop.classList.add('open');
  document.body.style.overflow = 'hidden';
};
document.getElementById('closeDrawer').onclick = closeMenu;
backdrop.onclick = closeMenu;
document.querySelectorAll('.nav-item[href^="#"], .m-chip').forEach((el) => {
  el.onclick = () => {
    document.querySelectorAll('.nav-item, .m-chip').forEach((n) => n.classList.remove('active'));
    el.classList.add('active');
    closeMenu();
  };
});

// Onglets Saisie (#sec-saisie)
document.querySelectorAll('[data-pane]').forEach((btn) => {
  btn.onclick = () => {
    const parent = btn.closest('.card');
    parent.querySelectorAll('[data-pane]').forEach((b) => b.classList.remove('active'));
    parent.querySelectorAll('.entry-pane').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(btn.dataset.pane).classList.add('active');
  };
});

// Onglets Paramètres (#sec-parametres)
document.querySelectorAll('[data-ppane]').forEach((btn) => {
  btn.onclick = () => {
    const parent = btn.closest('.card');
    parent.querySelectorAll('[data-ppane]').forEach((b) => b.classList.remove('active'));
    parent.querySelectorAll('.entry-pane').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(btn.dataset.ppane).classList.add('active');
  };
});
const ICONS = {
  cash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/></svg>`,
  trend: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/></svg>`,
  trophy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>`,
  bank: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M3 10h18M5 6l7-3 7 3M4 10v8M10 10v8M14 10v8M20 10v8M2 18h20"/></svg>`,
  shield: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
  box: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/></svg>`,
};
const {
  esc,
  assert,
  display,
  uid,
  month,
  pad,
  today,
  sum,
  clone,
  inside,
  opDate,
  period,
  stats,
  ratio,
  addDays,
} = R;
const $ = (id) => document.getElementById(id),
  all = (s, root = document) => [...root.querySelectorAll(s)];
const val = (id) => $(id).value.trim(),
  num = (id) => Number(val(id)),
  opt = (id) => (val(id) === '' ? null : num(id));
const set = (id, value) => {
    $(id).value = value ?? '';
  },
  txt = (id, value) => {
    $(id).textContent = value;
  },
  html = (id, x) => {
    $(id).innerHTML = x;
  };
const fmt = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
const F = (n, currency = DB.config.devise) =>
  n == null ? '—' : fmt.format(Math.round(n)) + ' ' + currency;
const P = (n) => (n == null ? '—' : fmt.format(100 * n) + ' %');
const money = (x) => esc(F(x));
const field = (label, input) => `<div class="field"><label>${esc(label)}</label>${input}</div>`;
const input = (id, n = '', more = 'min="0"') =>
  `<input id="${id}" type="number" step="1" ${more} value="${esc(n ?? '')}">`;
const btn = (act, label, key = '', data = '') =>
  `<button type="button" class="btn btn-ghost small" data-act="${act}" data-key="${esc(key)}" data-kind="${esc(data)}">${esc(label)}</button>`;
function tab(headers, lines) {
  return (
    '<thead><tr>' +
    headers.map((h) => '<th scope="col">' + esc(h) + '</th>').join('') +
    '</tr></thead><tbody>' +
    (lines
      .map((line) => '<tr>' + line.map((cell) => '<td>' + (cell ?? '—') + '</td>').join('') + '</tr>')
      .join('') ||
      '<tr><td colspan="' + headers.length + '">Aucune donnée pour cette période</td></tr>') +
    '</tbody>'
  );
}
function table(id, headers, lines) {
  html(id, tab(headers, lines));
}
function options(items, selected) {
  return items
    .map((item) => {
      const [v, label] = Array.isArray(item)
        ? item
        : typeof item === 'object'
          ? [item.nom, display(item)]
          : [item, item];
      return `<option value="${esc(v)}" ${String(v) === String(selected) ? 'selected' : ''}>${esc(label)}</option>`;
    })
    .join('');
}
function select(id, items, v = val(id)) {
  html(id, options(items, v));
}
function labels() {
  let i = 0;
  for (const el of all('.field label')) {
    const target = el.parentElement.querySelector('input,select,textarea');
    if (target) {
      target.id ||= 'dyn' + ++i;
      el.htmlFor = target.id;
    }
  }
  for (const el of all('input[type=range]'))
    el.setAttribute('aria-label', el.parentElement.querySelector('span').textContent);
  for (const wrap of all('.tbl-wrap')) wrap.tabIndex = 0;
}
function alertError(e) {
  if (e?.name === 'AbortError') return;
  const msg =
    e?.name === 'QuotaExceededError'
      ? 'Stockage plein. Sauvegardez le JSON sur un support privé. Les nouvelles données ne sont pas enregistrées.'
      : e.message || String(e);
  showToast(msg);
  if ($('dialog').open) {
    txt('dialogError', msg);
    $('dialogError').scrollIntoView({ block: 'nearest' });
  } else {
    txt('warning', msg);
    $('warning').hidden = false;
  }
}
function guard(fn) {
  return async function (...args) {
    try {
      return await fn.apply(this, args);
    } catch (e) {
      alertError(e);
    }
  };
}
function abort() {
  throw new DOMException('Annulé', 'AbortError');
}
function modal(title, body, ok, action) {
  html('dialogBody', '<h2>' + esc(title) + '</h2><div role="alert" id="dialogError"></div>' + body);
  txt('acceptDialog', ok || 'Continuer');
  $('acceptDialog').hidden = !action;
  $('cancelDialog').onclick = () => $('dialog').close();
  $('acceptDialog').onclick = guard(async () => {
    for (const el of all('input,select,textarea', $('dialog'))) if (!el.reportValidity()) return;
    $('acceptDialog').disabled = true;
    try {
      if ((await action()) !== false) $('dialog').close();
    } finally {
      $('acceptDialog').disabled = false;
    }
  });
  labels();
  if (!$('dialog').open) $('dialog').showModal();
  $('dialog').scrollTop = 0;
}
let DB = R.emptyDB(),
  store,
  blocked = false,
  activeEdit = null,
  S,
  author = 'Utilisateur local';
const active = (k) => DB[k].filter((t) => t.active !== false);
const lookup = (k, name) => DB[k].find((t) => t.nom === name);
const caption = (k, name) => esc(display(lookup(k, name) || { nom: name || '—' }));
const labelMonth = (k) => R.MOIS_FR[Number(k.slice(5)) - 1] + ' ' + k.slice(0, 4);
function setYears(year) {
  const ys = new Set(Array.from({ length: 16 }, (_, i) => String(+today().slice(0, 4) - 10 + i)));
  for (const k of R.rows)
    for (const x of DB[k]) {
      ys.add(opDate(x).slice(0, 4));
      if (x.periode) ys.add(x.periode.slice(0, 4));
    }
  for (const k of R.monthly) for (const dt of Object.keys(DB[k])) ys.add(dt.slice(0, 4));
  ys.add(String(year));
  select('yearSelect', [...ys].sort(), year);
}
function focusMonth(dt) {
  set('filterMode', 'month');
  setYears(dt.slice(0, 4));
  set('monthSelect', Number(dt.slice(5, 7)));
}
function selectedPeriod() {
  const mode = val('filterMode'),
    y = val('yearSelect');
  for (const [id, on] of [
    ['yearSelect', mode !== 'custom'],
    ['monthSelect', mode === 'month'],
    ['quarterSelect', mode === 'quarter'],
  ])
    $(id).style.display = on ? '' : 'none';
  $('customRangeBox').style.display = mode === 'custom' ? 'inline-flex' : 'none';
  if (mode === 'custom') return period(val('fltStart'), val('fltEnd'));
  return period(
    y +
      (mode === 'quarter'
        ? '-Q' + val('quarterSelect')
        : mode === 'month'
          ? '-' + pad(val('monthSelect'))
          : ''),
  );
}
function requestedMonth() {
  const p = selectedPeriod();
  if (p.key) return p.key;
  const answer = prompt('Précisez un mois complet et son année au format AAAA-MM.');
  if (!answer) abort();
  assert(R.ym(answer), 'Mois invalide. Utilisez AAAA-MM.');
  return answer;
}
function why(label = 'Motif de la correction') {
  const answer = prompt(label);
  if (answer === null) abort();
  assert(answer.trim(), 'Un motif est obligatoire.');
  return answer.trim();
}
// La copie modifiée ne devient la base active qu’après écriture réussie.
async function commit(
  change,
  {
    focus,
    reason = 'Enregistrement effectué',
    backup = false,
    reopen = false,
    restore = false,
    reset = false,
    sync = false,
  } = {},
) {
  assert(store && (!blocked || restore), 'Restaurez ou rapprochez la base avant toute saisie.');
  const start = DB;
  const work = async () => {
    assert(start === DB, 'Une autre opération vient de se terminer. Réessayez.');
    const next = clone(DB);
    change(next);
    R.check(next);
    if (!reset) R.protect(DB, next, reopen);
    store.save(next, { backup, legacy: restore });
    DB = next;
    blocked = false;
  };
  if (navigator.locks) await navigator.locks.request(R.KEY, work);
  else await work();
  $('warning').hidden = true;
  $('recovery').hidden = true;
  if (focus) {
    focusMonth(focus);
    set('st_mois', month(focus));
    loadStock();
  }
  if (restore || reset) {
    for (const f of all('form')) f.reset();
    $('tm_type').onchange();
  }
  if (sync || restore) syncForms(restore || reset);
  renderAll();
  showToast('✓ ' + reason);
}
function changeSetting(k, key, field, value) {
  return commit((d) => {
    const before = d[k][key]?.[field] ?? null;
    if (before === value) return;
    (d[k][key] ??= {})[field] = value;
    R.trace(
      d,
      'Modification',
      k + ' • ' + key + ' • ' + field,
      before,
      value,
      before == null ? 'Saisie' : why(),
      author,
    );
  });
}
function download(text, prefix = 'Renaissance') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = prefix + '-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
