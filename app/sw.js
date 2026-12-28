/*
 * Offline support for the installed app. App code: network first (updates arrive
 * immediately), cached copy when offline. Library files never change (named by
 * content hash): cache first, and all of them are cached in the background after install.
 */
const VERSION = 'rpm-20261228m';
const SHELL = ['./', 'index.html', 'styles.css?v=20261228m', 'workspace-layout.css', 'workspace-layout.js', 'catalog-discovery.js', 'app.js?v=20261228m', 'i18n.js', 'platform.js', 'battle-platforms.js', 'battle-cards.js', 'core/platforms.js', 'viewer.js?v=20261213a', 'dev.js', 'dev-library.js', 'core/rom.js', 'core/kanban.js', 'core/town-map.js', 'core/town-map-ui.js', 'core/image-tone.js', 'core/plan.js', 'core/check.js', 'core/bgtemplate.js', 'core/image-fit.js', 'core/edits.js', 'core/a115patch.js', 'tpl_a115_25.nsbmd',
  'core/nitro/index.js', 'core/nitro/reader.js', 'core/nitro/sniff.js', 'core/nitro/tex0.js', 'core/nitro/texture-edit.js', 'core/nitro/texture-pack.js', 'core/nitro/palette-tone.js', 'core/nitro/bg-tone.js', 'data/bg-tone-scope.js', 'data/bg-image-scope.js', 'data/bg-image-presets.js', 'core/appearance-groups.js', 'core/nitro/bmd0.js', 'core/nitro/bca0.js',
  'core/nitro/pose.js', 'core/nitro/mesh.js', 'core/nitro/dsRender.js', 'core/nitro/references.js',
  'assets/bg-presets/sunset.png', 'assets/bg-presets/dusk.png', 'library/library.json', 'library/files/cbf39f2bb94704ba.nsbmd', 'library/previews/surf-deck.png', 'library/previews/surf-rail.png', 'library/previews/surf-logo.png', 'appearance/manifest.json', 'appearance/textures.json', 'appearance/textures/kyogre-shiny/st1.png', 'appearance/textures/kyogre-shiny/st2.png', 'appearance/textures/kyogre-shiny/st3.png', 'appearance/textures/rayquaza-shiny/st1.png', 'appearance/textures/rayquaza-shiny/st2.png', 'appearance/textures/rayquaza-shiny/st3.png', 'appearance/mantine-shiny.tex0', 'data/mapnames.json', 'icon.png', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest',
  'category-nav.js', 'community-handoff.js', 'core/creator-submission.js', 'core/draft-backup.js', 'core/experience.js', 'core/handoffs.js', 'core/loadouts.js', 'core/stock-creator-models.js', 'core/workspace.js', 'experience-text.js', 'export-name.js', 'feature-strings.js', 'loadout-ui.js', 'local-service.js', 'regional/core.js', 'regional/strings.js', 'regional/ui.js', 'regional/profiles.json', 'regional/style.css', 'regional/lapras-riderless.png', 'regional/kanban-sample.png', 'regional/kanban-origin-64.png', 'regional/kanban-origin-128.png', 'regional/kanban-origin-256.png', 'regional/kanban-character.png', 'regional/kanban-wireframe.png', 'regional/kanban-preset-tulong.png', 'regional/kanban-preset-guillotine.png', 'regional/kanban-preset-sinnoh-pals.png', 'regional/kanban-preset-lucario.png', 'regional/kanban-preset-tulong-shiny.png', 'regional/kanban-preset-sinnoh-pals-shiny.png', 'regional/kanban-preset-lucario-shiny.png', 'regional/kanban-preset-unova-pals.png', 'regional/kanban-preset-unova-pals-shiny.png', 'regional/kanban-preset-kanto-pals.png', 'regional/kanban-preset-kanto-pals-shiny.png', 'regional/kanban-preset-hoenn-pals.png', 'regional/kanban-preset-hoenn-pals-shiny.png', 'regional/kanban-preset-johto-pals.png', 'regional/kanban-preset-johto-pals-shiny.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'no-cache' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION && k !== 'rpm-library') await caches.delete(k);
    await self.clients.claim();
    // fill the library cache in the background so the app works fully offline
    try {
      const lib = await (await fetch('assets/bg-presets/sunset.png', 'assets/bg-presets/dusk.png', 'library/library.json', { cache: 'no-store' })).json();
      const cache = await caches.open('rpm-library');
      const want = [...Object.keys(lib.files).map((f) => 'library/files/' + f), ...(lib.thumbs || []).map((t) => 'library/previews/' + t + '.jpg')];
      for (const u of want) if (!(await cache.match(u))) { try { const r = await fetch(u); if (r.ok) await cache.put(u, r); } catch { /* try again next time */ } }
    } catch { /* offline right now */ }
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.endsWith('/__ping')) return;
  if (/\/library\/files\//.test(url.pathname)) {
    e.respondWith(caches.open('rpm-library').then(async (c) => (await c.match(req)) || fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; })));
    return;
  }
  if (/\/library\/previews\//.test(url.pathname)) {
    // Preview IDs are stable across edits. Use the newest image when online.
    e.respondWith(caches.open('rpm-library').then(async (cache) => {
      try {
        const r = await fetch(req, { cache: 'no-cache' });
        if (r.ok) await cache.put(req, r.clone());
        return r;
      } catch { return (await cache.match(req)) || Response.error(); }
    }));
    return;
  }
  // no-cache: always ask the server (cheap ETag check), so a normal reload gets new versions
  const net = req.mode === 'navigate' ? fetch(url.href, { cache: 'no-cache' }) : fetch(req, { cache: 'no-cache' });
  e.respondWith(net.then((r) => { if (r.ok) { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); } return r; }).catch(() => caches.match(req).then((m) => m || caches.match('index.html'))));
});





















