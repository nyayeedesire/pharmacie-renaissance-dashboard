'use strict';
// Configuration publique facultative. Ne jamais insérer de secret dans ce fichier.
R.cloudConfig = null;
R.replica = function replica(api, pharmacy) {
  const path = '/rest/v1/renaissance_versions';
  async function pull() {
    const rows = await api(
      path +
        '?pharmacy=eq.' +
        encodeURIComponent(pharmacy) +
        '&order=revision.desc&limit=1&select=revision,payload',
    );
    return rows[0] || null;
  }
  return {
    pull,
    async push(base, payload) {
      R.decode(payload);
      const prior = await pull();
      if (prior?.payload === payload) return prior.revision;
      R.assert(
        (prior?.revision || 0) === base,
        'Conflit de versions. Sauvegardez vos saisies puis comparez la dernière version distante.',
      );
      await api(path, { pharmacy, prior: base || null, revision: base + 1, payload });
      return base + 1;
    },
  };
};
function startSync() {
  const { url, pharmacy, key } = R.cloudConfig;
  assert(
    /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) &&
      key.startsWith('sb_publishable_') &&
      /^[a-f0-9-]{36}$/i.test(pharmacy),
    'Paramètres de synchronisation incorrects.',
  );
  let token,
    remote,
    busy = false,
    base = 0,
    latest = null;
  const show = (message) => txt('localStatus', 'Mode local • synchronisation manuelle • ' + message);
  async function api(path, data) {
    const res = await fetch(url + path, {
      method: data ? 'POST' : 'GET',
      headers: {
        apikey: key,
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: data ? JSON.stringify(data) : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });
    assert(
      res.ok,
      res.status === 409
        ? 'Conflit de versions. Comparez la copie distante.'
        : 'Accès refusé ou connexion expirée. Vérifiez les droits.',
    );
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }
  html(
    'cloud',
    btn('connect', 'Connexion') +
      btn('pull', 'Comparer la copie distante') +
      btn('push', 'Envoyer la copie locale') +
      btn('disconnect', 'Déconnexion'),
  );
  show('hors connexion');
  const stop = () => {
    token = null;
    remote = null;
    author = 'Utilisateur local';
    base = 0;
    latest = null;
    show('déconnecté');
  };
  $('cloud').onclick = guard(async (e) => {
    const act = e.target.dataset.act;
    if (!act || busy) return;
    if (act === 'disconnect') {
      stop();
      return;
    }
    if (act === 'connect') {
      stop();
      modal(
        'Connexion à l’officine',
        field('Adresse électronique', '<input id="email" type="email" required>') +
          field(
            'Mot de passe',
            '<input id="password" type="password" required autocomplete="current-password">',
          ),
        'Se connecter',
        async () => {
          let result;
          try {
            result = await api('/auth/v1/token?grant_type=password', {
              email: val('email'),
              password: $('password').value,
            });
          } finally {
            set('password', '');
          }
          token = result.access_token;
          const rights = await api(
            '/rest/v1/renaissance_members?pharmacy=eq.' + pharmacy + '&select=can_write',
          );
          assert(rights.length, 'Aucune affectation à cette officine.');
          author = result.user.id;
          remote = R.replica(api, pharmacy);
          const last = await remote.pull();
          if (last && store.raw() === last.payload) base = last.revision;
          show('connecté • ' + (rights[0].can_write ? 'écriture autorisée' : 'lecture seule'));
        },
      );
      return;
    }
    assert(remote && !blocked, 'Connectez-vous et vérifiez la base locale.');
    busy = true;
    try {
      if (act === 'pull') {
        const row = await remote.pull();
        assert(row, 'Aucune version sur le serveur.');
        latest = row.revision;
        restorePreview(row.payload, 'Copie distante v' + latest, new Map(), () => {
          base = row.revision;
          show('copie locale issue de v' + base);
        });
      }
      if (act === 'push') {
        const bytes = store.raw();
        assert(
          bytes && localStorage.getItem(R.KEY) === bytes,
          'Enregistrez ou rechargez la base locale.',
        );
        if (!confirm('Envoyer la base locale à l’officine ' + pharmacy + ' ?')) return;
        base = await remote.push(base, bytes);
        show('version ' + base + ' envoyée');
      }
    } catch (err) {
      show('opération interrompue • données locales conservées • réessayer manuellement');
      throw err;
    } finally {
      busy = false;
    }
  });
  window.addEventListener('offline', () => show('hors ligne • saisies locales uniquement'));
  window.addEventListener('online', () =>
    show('réseau disponible • réessayez ou comparez les versions'),
  );
}
