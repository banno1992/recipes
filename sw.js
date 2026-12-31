// Offline cache. tools/build.py rewrites VERSION and IMAGES on every build.
const VERSION = 'v20261231-221143';
const IMAGES = ["vault/i/9d600c33c22786c6adac.bin", "vault/i/9150b670b2566cfc2396.bin", "vault/i/b2f535896973243ebbe6.bin", "vault/i/8d6dfdb8eb835321eb11.bin", "vault/i/ff34743c8dee1eca610c.bin", "vault/i/5490e2831aca5bfb2f86.bin", "vault/i/7c6e73fff7e254dbce66.bin", "vault/i/2ac526838a04742ef1f5.bin", "vault/i/6ca8e7f53064656e3002.bin", "vault/i/b2c7306822e4253fef22.bin", "vault/i/f0a2dab15baa93b0f473.bin", "vault/i/f1c62519fa594c536bb1.bin", "vault/i/96aba81da6b7d27144ab.bin", "vault/i/7adb26cf6e82a8d75b6a.bin", "vault/i/b7c6fd6a4d8c20afa01b.bin", "vault/i/4dd026cc6c688a94568a.bin", "vault/i/79ec99588f9a9c736d0d.bin", "vault/i/64e14ac386548d0087ce.bin", "vault/i/12d22f252669c43a3d56.bin", "vault/i/0588f8f6ba7bfbdebb12.bin", "vault/i/fd27c4b4587e7172c544.bin", "vault/i/eb793a3889dacd148674.bin", "vault/i/ec84d72879d16ddc4c1c.bin", "vault/i/a724f4728240368e7811.bin", "vault/i/6bdcff0965c7149c1ec0.bin", "vault/i/d115426ab81342f3668b.bin", "vault/i/2f946131efe1864d1985.bin", "vault/i/6b35276aea955f9f53b3.bin", "vault/i/411dd28177351218480d.bin", "vault/i/59745543e2aa896db90a.bin", "vault/i/259278df4e7108a9bb97.bin", "vault/i/900aacbdc5daa8aaafa6.bin", "vault/i/8f5081312cb2c7d49cd5.bin", "vault/i/a93a64ddaa250645d1e3.bin", "vault/i/1f11bdaa34cad994321d.bin", "vault/i/69ba96d44feeef74f4d1.bin", "vault/i/edc5c94bad929adb94bd.bin", "vault/i/934fa8f14490316d03ef.bin", "vault/i/465272b4087683a26385.bin", "vault/i/0145be9c359da2fa2325.bin", "vault/i/94c8c15d51f4711c0bfc.bin", "vault/i/82b830c016d6e639f925.bin", "vault/i/6d61bc6670839de43954.bin", "vault/i/dbe637418c540fa0c043.bin", "vault/i/4801dfb1a4046c444fdc.bin", "vault/i/92d70fb526a48161cb5b.bin", "vault/i/fb465d79a13fb2923257.bin", "vault/i/4cd7a1bce94646d03353.bin", "vault/i/43ee97193341259fb83b.bin", "vault/i/6c96a0316a482d5740ba.bin", "vault/i/e174001002463bdc15a7.bin", "vault/i/b8d801298c8772bb678b.bin", "vault/i/d1936b128303743afb2f.bin", "vault/i/02a0bb009c7535189df8.bin", "vault/i/15f521bf4ff8f960b131.bin", "vault/i/861c6ca13fee1ea32458.bin", "vault/i/a112a2510aeb5fca9742.bin", "vault/i/7642016f4d493d13a796.bin", "vault/i/e2ccca42edf70d4ebb75.bin", "vault/i/f4dd8f2ae3f7cf34a655.bin", "vault/i/33cc88b10ef62ea967b7.bin", "vault/i/2f1ffe7f4f2b02c28843.bin", "vault/i/765c22cca33022df63ef.bin", "vault/i/495f52658a54c996e9d7.bin", "vault/i/af240a71038b638414e3.bin", "vault/i/43ab65644bf8a5cc7b0e.bin", "vault/i/4365e296cbead4e23f5c.bin", "vault/i/42d1a10d4175c6e22d42.bin", "vault/i/306f3ccc6f45430e22c8.bin", "vault/i/7518b4da00f1c93ea457.bin", "vault/i/523555452652db1fd44d.bin", "vault/i/92e3f5ef4ddf06eb6981.bin", "vault/i/6c6f670c25733df778cd.bin", "vault/i/9dec3d1bb010030d69a1.bin", "vault/i/674e335f382314ac5567.bin", "vault/i/406c5b452fd741f3a9c6.bin", "vault/i/f606fc3d40e1e3649135.bin", "vault/i/2ca9aefc92637d64b45e.bin", "vault/i/b361db469f7058bbceaa.bin", "vault/i/2d1fb144a31cd40e8ab7.bin", "vault/i/c0acccba2fd350627855.bin", "vault/i/edcffb605efa5979bb76.bin", "vault/i/cfd16dccc9d0c64a71d3.bin", "vault/i/49217dda59d6f30ed2a2.bin", "vault/i/8659f0593c33e522995e.bin", "vault/i/7c09752031a2da321715.bin", "vault/i/ec035811e9e608a3dbb6.bin", "vault/i/08716105e81533066ffa.bin", "vault/i/fa45e8fbbc894ac41db5.bin", "vault/i/d731f3e29964c3410946.bin", "vault/i/8bd2c947de3780539437.bin", "vault/i/69bf0b539dc4485b5730.bin", "vault/i/6a2c66dab747795fd64e.bin", "vault/i/3b3dad594986adf48406.bin", "vault/i/879c91472300b12b6aa4.bin", "vault/i/9a7f80f3d09b8aed4c9a.bin", "vault/i/25011c28024fdb254a8e.bin", "vault/i/410a23b2c9080b55ab8c.bin", "vault/i/c4c100f419cbabc81a7e.bin", "vault/i/bef770335e1b10fe3328.bin", "vault/i/dadbd1e3f21e6ccb9907.bin", "vault/i/a2267e85a6660d1569ad.bin", "vault/i/517111dee665d6ed5a81.bin", "vault/i/e71e09850229835829de.bin", "vault/i/2ee28edd129f5b9160f5.bin", "vault/i/43597fb593159e13b498.bin", "vault/i/bd166fb04a2e4613fa99.bin", "vault/i/b3f7658f95f6ae85a8dd.bin", "vault/i/d42c55c61a106f4efe6c.bin", "vault/i/e55a129192d4dd492fa0.bin", "vault/i/fea365a9915a09a2a2fb.bin", "vault/i/5624a7d0ba1caba69fd1.bin", "vault/i/02609bde71ff56044d7f.bin", "vault/i/401b596258eb81c6bef4.bin", "vault/i/86a9b0db6d17d5f1b6da.bin", "vault/i/5c50ca3c77b00d051b77.bin", "vault/i/55346ee104bab13a8be0.bin", "vault/i/ba6a09737691e0f49cd4.bin", "vault/i/c9f7d19f585f318d884a.bin", "vault/i/f789b4434cd84dcf4e57.bin", "vault/i/4b1c9943c0023fe50fa0.bin", "vault/i/e89f384b2f85df50814b.bin", "vault/i/bc6fe14a37f024597f02.bin", "vault/i/65a69485296f987785ad.bin", "vault/i/571dcbe1bfa34d50c2c7.bin", "vault/i/8362c00c021192e87ca5.bin", "vault/i/67c034ea9547fd34a2ef.bin", "vault/i/d0e1ea686bc6c8602bd0.bin", "vault/i/d6fd0cfda5be613f176e.bin", "vault/i/47c061640a707b57b69c.bin", "vault/i/dd019296eb21ab53b0b6.bin", "vault/i/31349a658e53c3562255.bin", "vault/i/9212c08614f9ed4fdf75.bin", "vault/i/d33cfa210e42c20c9eeb.bin", "vault/i/fbf490ce715707818fbb.bin", "vault/i/33ff2e3e368664ebc192.bin", "vault/i/ecb24f6fe74d5768ac38.bin", "vault/i/25b3a086ae4ce2357da3.bin", "vault/i/1703d7ea17f341e3f1dc.bin", "vault/i/7eb920ff71feb4366b17.bin", "vault/i/c20380d58d8cde657dd7.bin", "vault/i/ebf374a24e04a0e71dfd.bin", "vault/i/aad42b9f48d5d111cf8c.bin", "vault/i/767d83d37b7620f7d834.bin", "vault/i/c8fe38664bda5f9de486.bin", "vault/i/e9c607fe72516325d2e9.bin", "vault/i/512775ad4f7e14a40601.bin", "vault/i/0ed5c7c410cd72446e22.bin", "vault/i/26979436cca4e66e800e.bin", "vault/i/97582c78b8b97dd82d23.bin", "vault/i/9b7295de888702806cd3.bin", "vault/i/271ec7e6f1dd4b2aa6d1.bin", "vault/i/53cf870a6858bfce7769.bin", "vault/i/cf3c82f644277ea20a37.bin"];
const CACHE = 'recipes-' + VERSION;
// Firebase SDK files; kept across app updates so sync can start offline.
const SDK_CACHE = 'recipes-fbsdk';
const SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'sync.js', 'manifest.json', 'vault/meta.json', 'vault/recipes.bin',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png'];

self.addEventListener('install', e => {
  // App files skip the browser's HTTP cache so a new version never installs stale code.
  // Images are content-hashed: reuse older caches, batch fetches (8 at a time), and don't let one flaky image abort the update.
  e.waitUntil(caches.open(CACHE).then(async c => {
    await c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })));
    const BATCH = 8;
    for (let i = 0; i < IMAGES.length; i += BATCH) {
      await Promise.all(IMAGES.slice(i, i + BATCH).map(async u => {
        try {
          const hit = await caches.match(u);
          if (hit) await c.put(u, hit);
          else await c.add(u);
        } catch (err) { /* fall back to runtime cache-first on next view */ }
      }));
    }
  }).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('recipes-') && k !== CACHE && k !== SDK_CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  // Firebase SDK files are versioned, so cache them for offline use. All other Firebase traffic goes straight to the network.
  if (req.method === 'GET' && url.origin === 'https://www.gstatic.com' && url.pathname.startsWith('/firebasejs/')) {
    e.respondWith(caches.open(SDK_CACHE).then(c => c.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok) c.put(req, res.clone());
      return res;
    }))));
    return;
  }
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  // Recipe data: network first so new recipes show up, cache when offline.
  const dataFile = ['/vault/meta.json', '/vault/recipes.bin'].find(p => url.pathname.endsWith(p));
  if (dataFile) {
    const key = dataFile.slice(1);
    e.respondWith(fetch(req, { cache: 'no-cache' }).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(key, copy)); }
      return res;
    }).catch(() => caches.match(key)));
    return;
  }
  // Everything else: cache first.
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => req.mode === 'navigate' ? caches.match('index.html') : undefined)));
});
