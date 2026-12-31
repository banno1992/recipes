// Offline cache. tools/build.py rewrites VERSION and IMAGES on every build.
const VERSION = 'v20261231-214623';
const IMAGES = ["vault/i/af574f1a8142f7e878cc.bin", "vault/i/2006092d21a6995a45b1.bin", "vault/i/2e4d41c603f7738a66c9.bin", "vault/i/eb083146ba5b96dc15e1.bin", "vault/i/db11e547868e4cf10d4d.bin", "vault/i/cdd2bf1d85d7f3467a9f.bin", "vault/i/c41e129fff01b743bff9.bin", "vault/i/0c1acfdcc7ae50394f20.bin", "vault/i/78d896b24093ba5d8211.bin", "vault/i/41a50994813561df3697.bin", "vault/i/33fb9f9c27ea7c1cc397.bin", "vault/i/746f82d5e5efe554608b.bin", "vault/i/97c406450a7465427bf9.bin", "vault/i/8b462b71107dcd41c65d.bin", "vault/i/9405cc9397fb4894fed8.bin", "vault/i/6a58f4daa33ff5623265.bin", "vault/i/ad05a325ca9523fe8106.bin", "vault/i/013875aebca41137ccb6.bin", "vault/i/831cf2735d218ef6363d.bin", "vault/i/60da878db5331d72f481.bin", "vault/i/936ec81c11b31f255025.bin", "vault/i/ff587bbe57978c47ad48.bin", "vault/i/1aac35a06844fa8a1f2b.bin", "vault/i/17b1bf5edbe3ba18e2de.bin", "vault/i/4e8888b489401130c9ea.bin", "vault/i/67bffacaa3b210b3f6cd.bin", "vault/i/592110fc670c2dfa8abc.bin", "vault/i/eed1826b5f21df28393d.bin", "vault/i/6bf0a0ab90eebcc7f147.bin", "vault/i/1ff312568db70f6027d9.bin", "vault/i/e85e979e71c0fbcc7ac0.bin", "vault/i/daf4c50cb9595608286c.bin", "vault/i/e3c4b8243f1d1ee1ff09.bin", "vault/i/650c16131be1f37c8d46.bin", "vault/i/0e1a1ba10a80ccbbd721.bin", "vault/i/c1b8694eb78703de8afb.bin", "vault/i/20e4b7738931487901ce.bin", "vault/i/17387d231afd06559cd3.bin", "vault/i/738317e2fe25acac45c4.bin", "vault/i/431e9c2680db0e4a7b45.bin", "vault/i/f0543bedf5b7d0450b89.bin", "vault/i/432c15c632216d566811.bin", "vault/i/0d08ad2f90afbb9bf027.bin", "vault/i/28746a3c5ca69da1a56d.bin", "vault/i/41a2f65707460c8e6bf1.bin", "vault/i/cc91a1269762d23fbc9e.bin", "vault/i/6babfacb083729d95794.bin", "vault/i/5b258c5ffb5aa19ad78f.bin", "vault/i/a3f7e563132f575eb968.bin", "vault/i/d332dc840bd711912105.bin", "vault/i/b2a5adab3ed8a371492b.bin", "vault/i/2622f2f2b2de4b2cb48e.bin", "vault/i/5caeab6dd2f7aeab3e37.bin", "vault/i/c8a096f5da95538c1caa.bin", "vault/i/2d8e04bf5e4935856058.bin", "vault/i/addd30f028d6c1bfa736.bin", "vault/i/fa4432d5aad1b72a7576.bin", "vault/i/8209ba214651ea63c0de.bin", "vault/i/81542f5b44d675c2c458.bin", "vault/i/0f2fb6b743c9220dee5d.bin", "vault/i/db8425c55e0bc9e3be05.bin", "vault/i/af3800c45a9c164f11ef.bin", "vault/i/9c406bcab3519e154d50.bin", "vault/i/9e387963732263222c19.bin", "vault/i/62c025ca346c34e4055a.bin", "vault/i/9f94471197f231854604.bin", "vault/i/d357d0d2d5e7d60c744a.bin", "vault/i/49087ebf60a656296462.bin", "vault/i/b4d120ebd5c7930d2d0a.bin", "vault/i/cb35fb39cc406dac6b18.bin", "vault/i/bcdc47baad5ac01ec663.bin", "vault/i/8dee2a10141c65d25a80.bin", "vault/i/b0da314d43dadc577bb7.bin", "vault/i/c2f89254eb3210f8db45.bin", "vault/i/30ef50b406cc3674a3b1.bin", "vault/i/cfc20399dc1657e66078.bin", "vault/i/ff4f7af30d81d691ac6d.bin", "vault/i/6dc185ffea5b93af59fa.bin", "vault/i/4a1e250601dd77b7d0cf.bin", "vault/i/a2a6f33bcd63f69b2946.bin", "vault/i/feac6db6515528769189.bin", "vault/i/389fd649270fed201d9c.bin", "vault/i/70694d4597665cc1f3d7.bin", "vault/i/ccf13d19ea4105db97ce.bin", "vault/i/0cdab234e52aa76d7162.bin", "vault/i/790db91504313b72c06f.bin", "vault/i/d2d94a953a45287cfac9.bin", "vault/i/ce9156998b71383b260f.bin", "vault/i/8a2a98c49248b0187647.bin", "vault/i/bae44baca59a2be1f159.bin", "vault/i/ac249cec37be8bacb0a9.bin", "vault/i/e1fbfb48362896196923.bin", "vault/i/49bc38c9086c403f90ec.bin", "vault/i/7caddff6f2f56c8d3476.bin", "vault/i/9d739ec0ec91aa9404e7.bin", "vault/i/60d87a613b683b7185c3.bin", "vault/i/510541a7de73fc2e2bc6.bin", "vault/i/4906afafa865e5495024.bin", "vault/i/95bfd23b6cdc92f6b785.bin", "vault/i/eeea6f8068430d4f5861.bin", "vault/i/fb9fd25b756667e91d12.bin", "vault/i/5a36657b9db521dacfb0.bin", "vault/i/224a8e632c79b1e1bedd.bin", "vault/i/0ac066a9e8f3d7cb774a.bin", "vault/i/3da6a8c49f8c9ae9fa3d.bin", "vault/i/53c4c8a7bcb93468cd2d.bin", "vault/i/427cab4c45bb682c006a.bin", "vault/i/71f6595a1b10c988ccee.bin", "vault/i/26f1fb08eddda1a53eb1.bin", "vault/i/a760eaad76b62d3ef894.bin", "vault/i/d48851540729831b7912.bin", "vault/i/e51b39eda79c9ca776a1.bin", "vault/i/b690ad54338f9911a1ca.bin", "vault/i/ebe9cdcc480e217f1dc8.bin", "vault/i/5b20b88a47e51049f268.bin", "vault/i/e45d41351f140c016b83.bin", "vault/i/5f9bb9416dae9fb0e843.bin", "vault/i/5cf085394611c3ef0b9c.bin", "vault/i/1cd4f7f50f5dac24e18d.bin", "vault/i/a5830ff48955c8e3290d.bin", "vault/i/768b26c8bf7c2118b179.bin", "vault/i/ffe02f31509211a42d30.bin", "vault/i/07eb4df439cdbb814696.bin", "vault/i/05f23aacf8b2c1461824.bin", "vault/i/d7d5fae9a1ae05d01acc.bin", "vault/i/cc0959927ea66d02bc2d.bin", "vault/i/7e3ddfbdd5d1c5125dc0.bin", "vault/i/a27ef84ab51e5cd5b443.bin", "vault/i/fb361c37f1733eb064cd.bin", "vault/i/61574cf3609791c7a618.bin", "vault/i/cbfd76f5a9d1fa615b8a.bin", "vault/i/f66aae18c9a71a6a14b5.bin", "vault/i/92463b666a0083a602b8.bin", "vault/i/b190fb3bedc74351fa36.bin", "vault/i/fa8c18c774aa5886fe61.bin", "vault/i/fe39b6e9ad2d92a030a5.bin", "vault/i/7f4922dc338b24eb2950.bin", "vault/i/1464caf6c9ebc5317aba.bin", "vault/i/c90620053bd686e7b3b5.bin", "vault/i/e6bafc829187d87b9979.bin", "vault/i/0f055870c4ad01faf91a.bin", "vault/i/b536ad24004dc0e15c5a.bin", "vault/i/3d8e53deb2c1b43568be.bin", "vault/i/c6299b0f48d00edb4d91.bin", "vault/i/30f5d940b3cc08f0fb0f.bin", "vault/i/0a1ffad18555105617d9.bin", "vault/i/0ba11fb9e731d54520d6.bin", "vault/i/8e97b8d97e8e4529fcf7.bin", "vault/i/7cf3811fa19305f6cee3.bin", "vault/i/caa00f49d8b222c6266d.bin", "vault/i/43d58f73f91e454a6ca8.bin", "vault/i/e1106799afae2017da94.bin", "vault/i/de5a78d66f7a5f751498.bin"];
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
