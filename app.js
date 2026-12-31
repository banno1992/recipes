'use strict';

/* ---------- storage ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem('rx.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('rx.' + k, JSON.stringify(v)); } catch (e) { /* ignore */ } },
};

const DEFAULT_PICK_SIZE = 6;
const MAX_PICK_SIZE = 20;
const FALLBACK_VERSION = 'v20261207-105000';
let LIVE_VERSION = FALLBACK_VERSION;
let SW_REG = null;

/* ---------- sync (see sync.js) ---------- */
// Shared: week, customMeals, extras, favs, picks, locks, checks, history, pickSize.
// Per phone: key, servings, rs.*, done.*, prep.*.
// Firestore shape: week {id: {servings, t, skip?}}, customMeals {id: {title, servings, t}}, extras {id: {name, t}},
// favs {id: true}, locks {id: true}, checks {key: true}, history {id: ms}, picks [ids], pickSize.
const sync = window.rxSync = {
  DEL: '__rx_delete__',
  status: 'loading', user: null, ready: false,
  merge(data) { if (window.rxFire) window.rxFire.write({ data }); },
  // auto: a change the app made by itself (e.g. topping up picks); held back until the shared state has loaded.
  replace(data, auto) { if (window.rxFire && (!auto || this.ready)) window.rxFire.write({ data, fields: Object.keys(data) }); },
  setStatus(s) { this.status = s; refresh(); },
  localState() {
    const week = {};
    store.get('week', []).forEach((w, k) => { week[w.id] = { servings: w.servings, t: w.t || (Date.now() + k), ...(w.skip ? { skip: true } : {}) }; });
    const customMeals = {};
    store.get('customMeals', []).forEach((m, k) => { customMeals[m.id] = { title: m.title, servings: m.servings || 2, t: m.t || (Date.now() + k) }; });
    const extras = {};
    store.get('extras', []).forEach((e, k) => { extras[e.id] = { name: e.name, t: e.t || (Date.now() + k) }; });
    return {
      week, customMeals, extras,
      favs: Object.fromEntries(store.get('favs', []).map(id => [id, true])),
      picks: store.get('picks', []), pickSize: store.get('pickSize', DEFAULT_PICK_SIZE),
      locks: Object.fromEntries(store.get('locks', []).map(id => [id, true])),
      checks: store.get('checks', {}), history: store.get('history', {}),
    };
  },
  // Local history entries newer than the shared ones, merged in on first sign-in.
  newerHistory(remote) {
    const out = {};
    for (const [id, t] of Object.entries(store.get('history', {}))) if (!(remote[id] >= t)) out[id] = t;
    return Object.keys(out).length ? out : null;
  },
  apply(d) {
    const next = {
      week: Object.entries(d.week || {}).sort((a, b) => (a[1].t || 0) - (b[1].t || 0)).map(([id, v]) => ({ id, servings: v.servings, ...(v.t ? { t: v.t } : {}), ...(v.skip ? { skip: true } : {}) })),
      customMeals: Object.entries(d.customMeals || {}).sort((a, b) => (a[1].t || 0) - (b[1].t || 0)).map(([id, v]) => ({ id, title: v.title, servings: v.servings || 2, t: v.t || 0 })),
      extras: Object.entries(d.extras || {}).sort((a, b) => (a[1].t || 0) - (b[1].t || 0)).map(([id, v]) => ({ id, name: v.name, t: v.t || 0 })),
      favs: Object.keys(d.favs || {}),
      picks: d.picks || [], locks: Object.keys(d.locks || {}), checks: d.checks || {}, history: d.history || {},
      pickSize: d.pickSize || store.get('pickSize', DEFAULT_PICK_SIZE),
    };
    let changed = false;
    for (const [k, v] of Object.entries(next)) {
      if (JSON.stringify(store.get(k, null)) !== JSON.stringify(v)) { store.set(k, v); changed = true; }
    }
    if (changed) refresh();
  },
};
// Redraw the current screen after a remote change, keeping the scroll position. The recipe view is left alone mid-cook.
function refresh() {
  if (!RECIPES.length) return;
  updateBadge();
  const h = location.hash.replace(/^#/, '') || '/';
  if (h.startsWith('/r/') || h === '/all') return;
  const y = scrollY;
  if (h === '/week') renderWeek(); else if (h === '/list') renderList(); else renderPick();
  scrollTo(0, y);
}
window.addEventListener('online', refresh);
window.addEventListener('offline', refresh);

function syncBar() {
  if (sync.status === 'out') {
    if (store.get('hideSyncBar', false)) return '';
    return `<div class="syncbar"><span>Sign in to share picks and the list between phones.</span><div class="syncbar-acts"><button class="btn secondary" id="syncIn">Sign in with Google</button><button class="icon-btn" id="syncHide" aria-label="Dismiss">${icon.x}</button></div></div>`;
  }
  if (sync.status === 'denied') return `<div class="syncbar"><span>${esc(sync.user ? sync.user.email : 'This account')} isn't allowed to sync yet.</span><button class="btn ghost" id="syncOut">Sign out</button></div>`;
  if (sync.status === 'error') return `<div class="syncbar"><span>Sync isn't working right now. Changes are saved on this phone.</span></div>`;
  return '';
}
function statusFooter() {
  const online = navigator.onLine !== false;
  let dot = '', label = 'Local only';
  if (!online) { dot = 'warn'; label = 'Offline · saved on phone'; }
  else if (sync.status === 'in' && sync.user) { dot = 'ok'; label = 'Synced · ' + sync.user.name; }
  else if (sync.status === 'loading') { label = 'Connecting…'; }
  else if (sync.status === 'error') { dot = 'warn'; label = 'Sync issue · local copy'; }
  const authBtn = (sync.status === 'in' && sync.user)
    ? `<span>·</span><button class="linkish" id="syncOut">Sign out</button>`
    : (sync.status === 'out' && store.get('hideSyncBar', false) ? `<span>·</span><button class="linkish" id="syncInFooter">Sign in</button>` : '');
  return `<div class="status-footer">
    <div class="status-row">
      <span class="status-pill"><span class="status-dot ${dot}"></span>${esc(label)}</span>
      ${authBtn}
    </div>
    <div class="status-row">
      <span class="status-ver">Build ${esc(LIVE_VERSION)}</span>
      <span>·</span>
      <button class="linkish" id="checkUpdate">Check for update</button>
    </div>
  </div>`;
}
function bindSyncBar() {
  const i = $view.querySelector('#syncIn'), ift = $view.querySelector('#syncInFooter'), o = $view.querySelector('#syncOut'), h = $view.querySelector('#syncHide'), u = $view.querySelector('#checkUpdate');
  const doSignIn = () => window.rxFire && window.rxFire.signIn();
  if (i) i.onclick = doSignIn;
  if (ift) ift.onclick = doSignIn;
  if (o) o.onclick = () => window.rxFire && window.rxFire.signOut();
  if (h) h.onclick = () => { store.set('hideSyncBar', true); refresh(); };
  if (u) u.onclick = async () => {
    if (!SW_REG) { toast('Offline mode not active'); return; }
    u.textContent = 'Checking…';
    try {
      await SW_REG.update();
      if (SW_REG.installing || SW_REG.waiting) toast('Update downloading…');
      else toast('Up to date');
    } catch (e) { toast('Could not check'); }
    u.textContent = 'Check for update';
  };
}

let RECIPES = [];
let BY_ID = {};
const $view = document.getElementById('view');
const $floatTimer = document.getElementById('floatTimer');

/* ---------- helpers ---------- */
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
function fmtAgo(ms) {
  if (!ms) return '';
  const days = Math.floor((Date.now() - ms) / 864e5);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return days + 'd ago';
  const wks = Math.floor(days / 7);
  if (wks < 5) return wks + (wks === 1 ? ' wk ago' : ' wks ago');
  const mos = Math.floor(days / 30);
  return mos + (mos === 1 ? ' mo ago' : ' mos ago');
}
const icon = {
  back: '<svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  unlock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.6-1.7"/></svg>',
  dice: '<svg viewBox="0 0 24 24"><path d="M4 4v6h6"/><path d="M20 20v-6h-6"/><path d="M5.5 15a7 7 0 0 0 12.3 2.3L20 14M4 10l2.2-3.3A7 7 0 0 1 18.5 9"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  share: '<svg viewBox="0 0 24 24"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>',
  timer: '<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6"/></svg>',
  bag: '<svg viewBox="0 0 24 24"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18M16 10a4 4 0 0 1-8 0"/></svg>',
  cook: '<svg viewBox="0 0 24 24"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 13l4 4L19 7"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  users: '<svg viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  search: '<svg class="s-ico" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
  key: '<svg viewBox="0 0 24 24"><circle cx="7.5" cy="15.5" r="4.5"/><path d="M10.7 12.3L20 3M17 6l3 3M14.5 8.5l2.5 2.5"/></svg>',
  star: '<svg viewBox="0 0 24 24"><polygon points="12 2 15.1 8.3 22 9.3 17 14.1 18.2 21 12 17.8 5.8 21 7 14.1 2 9.3 8.9 8.3 12 2"/></svg>',
  plate: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="4"/><path d="M3 7v10M21 7v10"/></svg>',
};

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => { t.hidden = true; }, 2200);
}

/* ---------- lazy image decryption ---------- */
const BLANK_IMG = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
let VAULT_KEY = null;
const IMG_URLS = {};
const IMG_PENDING = {};
function imgAttrs(r, eager) {
  if (IMG_URLS[r.id]) return `src="${esc(IMG_URLS[r.id])}"`;
  return `src="${BLANK_IMG}" data-img-id="${esc(r.id)}"${eager ? ' data-eager="1"' : ''}`;
}
async function resolveImage(r) {
  if (!r) return 'icons/icon-192.png';
  if (IMG_URLS[r.id]) return IMG_URLS[r.id];
  if (IMG_PENDING[r.id]) return IMG_PENDING[r.id];
  IMG_PENDING[r.id] = (async () => {
    try {
      if (!VAULT_KEY || !r._encImage) throw new Error('nokey');
      const url = URL.createObjectURL(new Blob([await openBin(VAULT_KEY, await fetchBin(r._encImage))], { type: 'image/jpeg' }));
      IMG_URLS[r.id] = url;
      r.image = url;
      return url;
    } catch (e) {
      return 'icons/icon-192.png';
    } finally {
      delete IMG_PENDING[r.id];
    }
  })();
  return IMG_PENDING[r.id];
}
const imgObserver = ('IntersectionObserver' in window) ? new IntersectionObserver(entries => {
  for (const en of entries) {
    if (!en.isIntersecting) continue;
    const img = en.target;
    imgObserver.unobserve(img);
    const id = img.dataset.imgId;
    if (!id || !BY_ID[id]) continue;
    resolveImage(BY_ID[id]).then(url => { if (document.body.contains(img)) { img.src = url; delete img.dataset.imgId; } });
  }
}, { rootMargin: '280px 0px' }) : null;
function hydrateImages(root) {
  root.querySelectorAll('img[data-img-id]').forEach(img => {
    const id = img.dataset.imgId;
    const r = BY_ID[id];
    if (!r) return;
    if (IMG_URLS[id]) { img.src = IMG_URLS[id]; delete img.dataset.imgId; return; }
    if (img.dataset.eager || !imgObserver) {
      resolveImage(r).then(url => { if (document.body.contains(img)) { img.src = url; delete img.dataset.imgId; } });
    } else {
      imgObserver.observe(img);
    }
  });
}

/* ---------- adaptive dish tint (sampled locally via canvas) ---------- */
const TINT_CACHE = {};
const FALLBACK_TINT = [44, 72, 58];
function applyTint(shell, rgb) {
  if (!shell || !rgb) return;
  const [r, g, b] = rgb;
  shell.style.setProperty('--tint-r', r);
  shell.style.setProperty('--tint-g', g);
  shell.style.setProperty('--tint-b', b);
  shell.style.setProperty('--tint-base', `rgb(${r}, ${g}, ${b})`);
  shell.style.setProperty('--tint-deep', `rgb(${Math.max(16, r - 24)}, ${Math.max(14, g - 22)}, ${Math.max(12, b - 18)})`);
}
function sampleDishTint(id, imgEl, shell) {
  if (TINT_CACHE[id]) { applyTint(shell, TINT_CACHE[id]); return; }
  const run = () => {
    if (!imgEl.src || imgEl.src === BLANK_IMG) return;
    try {
      const c = document.createElement('canvas');
      c.width = 24; c.height = 24;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(imgEl, 0, 0, 24, 24);
      // Sample the lower half where the hero dissolves into the editorial header.
      const d = ctx.getImageData(0, 12, 24, 12).data;
      let r = 0, g = 0, b = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
      if (!n) return;
      r /= n; g /= n; b /= n;
      // Gently enrich chroma and clamp luminance to a rich dark velvet tone for crisp white text.
      const avg = (r + g + b) / 3;
      r = avg + (r - avg) * 1.25;
      g = avg + (g - avg) * 1.25;
      b = avg + (b - avg) * 1.25;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b || 1;
      const target = Math.min(76, Math.max(46, lum * 0.52));
      const scale = target / lum;
      const rgb = [
        Math.round(Math.min(115, Math.max(24, r * scale))),
        Math.round(Math.min(105, Math.max(22, g * scale))),
        Math.round(Math.min(100, Math.max(20, b * scale))),
      ];
      TINT_CACHE[id] = rgb;
      applyTint(shell, rgb);
    } catch (e) {
      applyTint(shell, FALLBACK_TINT);
    }
  };
  if (imgEl.src && imgEl.src !== BLANK_IMG && imgEl.complete && imgEl.naturalWidth) run();
  else imgEl.addEventListener('load', run, { once: true });
}

/* ---------- quantities ---------- */
const FRACS = [[0, ''], [0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾'], [1, '']];
function fmtNum(n) {
  if (n >= 10) return String(Math.round(n));
  const whole = Math.floor(n + 1e-9);
  const frac = n - whole;
  let best = FRACS[0], bd = 9;
  for (const f of FRACS) { const d = Math.abs(frac - f[0]); if (d < bd) { bd = d; best = f; } }
  const w = best[0] === 1 ? whole + 1 : whole;
  if (!best[1]) return String(w);
  return (w ? w : '') + best[1];
}
function plural(display, n) {
  if (n <= 1) return display;
  const m = display.match(/^(\w+)( of .*)$/);
  const pl = w => /(s|x|ch|sh)$/.test(w) ? w + 'es' : /(potato|tomato)$/.test(w) ? w + 'es' : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : w + 's';
  if (m) return pl(m[1]) + m[2];
  if (/s$/.test(display)) return display;
  return display.replace(/(\w+)(\s*\(.*\))?$/, (all, w, rest) => pl(w) + (rest || ''));
}

// Returns {amount, unit, metric?, estimated} for a given number of servings, or null.
function qtyFor(ing, servings) {
  const q = ing.qty;
  if (!q) return null;
  if (q[servings]) return Object.assign({}, q[servings]);
  const cols = Object.keys(q).map(Number).sort((a, b) => a - b);
  let near = cols[0];
  for (const c of cols) if (Math.abs(c - servings) < Math.abs(near - servings) || (Math.abs(c - servings) === Math.abs(near - servings) && c > near)) near = c;
  const base = q[near], f = servings / near;
  const out = Object.assign({}, base, { amount: roundQty(base.amount * f, base.unit), scaled: true });
  if (base.metric) out.metric = { amount: roundQty(base.metric.amount * f, base.metric.unit), unit: base.metric.unit };
  return out;
}
function roundQty(a, unit) {
  if (unit === 'g' || unit === 'ml') return a < 20 ? Math.max(1, Math.round(a)) : Math.round(a / 5) * 5;
  if (unit === 'kg' || unit === 'l') return Math.round(a * 100) / 100;
  if (unit === 'tsp' || unit === 'tbsp') return Math.max(0.25, Math.round(a * 4) / 4);
  return Math.max(1, Math.round(a)); // counts, bunches, packs
}
function fmtMeasure(amount, unit) {
  if (unit === 'g' && amount >= 1000) return fmtNum(amount / 1000) + 'kg';
  if (unit === 'ml' && amount >= 1000) return fmtNum(amount / 1000) + 'l';
  if (unit === 'g' || unit === 'ml' || unit === 'kg' || unit === 'l') return (amount >= 10 ? Math.round(amount) : fmtNum(amount)) + unit;
  if (!unit) return fmtNum(amount);
  if (unit === 'tsp' || unit === 'tbsp') return fmtNum(amount) + ' ' + unit;
  return fmtNum(amount) + ' ' + (amount > 1 && !/s$/.test(unit) ? (/(ch|sh)$/.test(unit) ? unit + 'es' : unit + 's') : unit);
}
// "240g pork mince", "2 carrots", "1 bunch coriander", "1 pack (280g) chicken"
function ingText(ing, q) {
  if (!q) return ing.display;
  let s = fmtMeasure(q.amount, q.unit);
  if (q.metric) s += ' (' + fmtMeasure(q.metric.amount, q.metric.unit) + ')';
  const name = q.unit === '' ? plural(ing.display, q.amount) : ing.display;
  return s + ' ' + name;
}
const FRAC_MOD = { half: 0.5, third: 1 / 3, quarter: 0.25 };
function renderStep(text, recipe, servings) {
  const ings = {};
  recipe.ingredients.forEach(i => { ings[i.id] = i; });
  return esc(text).replace(/\{(i\d+)(?::([^}]+))?\}/g, (m, id, mod) => {
    const ing = ings[id];
    if (!ing) return m;
    if (mod === 'name' || !ing.qty) return '<b>' + esc(ing.display) + '</b>';
    if (mod === 'rest') return 'the remaining <b>' + esc(ing.display) + '</b>';
    const q = qtyFor(ing, servings);
    if (FRAC_MOD[mod]) {
      const f = FRAC_MOD[mod];
      const amt = q.amount * f;
      let s = q.unit === '' ? fmtNum(amt) : fmtMeasure(q.unit === 'g' || q.unit === 'ml' ? Math.round(amt) : amt, q.unit);
      return '<b>' + esc(s + ' ' + (q.unit === '' && amt > 1 ? plural(ing.display, amt) : ing.display)) + '</b>';
    }
    if (/^[\d.]+\s*\w*$/.test(mod || '')) { // explicit amount like {i3:100g}
      const mm = mod.match(/^([\d.]+)\s*(\w*)$/);
      const base = ing.qty[recipe.servings.base];
      const f = servings / recipe.servings.base;
      const amt = roundQty(parseFloat(mm[1]) * f, mm[2] || (base && base.unit) || '');
      return '<b>' + esc(fmtMeasure(amt, mm[2]) + ' ' + ing.display) + '</b>';
    }
    return '<b>' + esc(ingText(ing, q)) + '</b>';
  });
}

/* ---------- state ---------- */
const week = {
  all() { return store.get('week', []).filter(w => BY_ID[w.id]); },
  has(id) { return this.all().some(w => w.id === id); },
  get(id) { return this.all().find(w => w.id === id); },
  set(id, servings) {
    const w = store.get('week', []);
    const ex = w.find(x => x.id === id);
    const now = Date.now();
    const t = (ex && ex.t) || now;
    if (ex) { ex.servings = servings; ex.t = t; } else w.push({ id, servings, t });
    store.set('week', w);
    const h = store.get('history', {}); h[id] = now; store.set('history', h);
    sync.merge({ week: { [id]: { servings, t } }, history: { [id]: now } });
    updateBadge();
  },
  // Keep a meal in the week but leave its ingredients off the shopping list.
  setSkip(id, skip) {
    const w = store.get('week', []);
    const ex = w.find(x => x.id === id);
    if (!ex) return;
    if (skip) ex.skip = true; else delete ex.skip;
    store.set('week', w);
    sync.merge({ week: { [id]: { skip: skip ? true : sync.DEL } } });
  },
  onList() { return this.all().filter(w => !w.skip); },
  remove(id) { store.set('week', store.get('week', []).filter(x => x.id !== id)); sync.merge({ week: { [id]: sync.DEL } }); updateBadge(); },
  clear() {
    store.set('week', []); store.set('customMeals', []); store.set('extras', []);
    store.set('checks', {}); store.set('picks', []); store.set('locks', []);
    sync.replace({ week: {}, customMeals: {}, extras: {}, checks: {}, picks: [], locks: {} });
    updateBadge();
  },
};
const favs = {
  all() { return store.get('favs', []); },
  has(id) { return this.all().includes(id); },
  toggle(id) {
    let f = this.all();
    const on = !f.includes(id);
    f = on ? f.concat(id) : f.filter(x => x !== id);
    store.set('favs', f);
    sync.merge({ favs: { [id]: on ? true : sync.DEL } });
    return on;
  },
};
const customMeals = {
  all() { return store.get('customMeals', []); },
  add(title, servings) {
    const id = uid('m'), t = Date.now(), s = servings || store.get('servings', 2) || 2;
    const list = this.all().concat({ id, title, servings: s, t });
    store.set('customMeals', list);
    sync.merge({ customMeals: { [id]: { title, servings: s, t } } });
    updateBadge();
    return id;
  },
  setServings(id, servings) {
    const list = this.all();
    const ex = list.find(x => x.id === id);
    if (!ex) return;
    ex.servings = servings;
    store.set('customMeals', list);
    sync.merge({ customMeals: { [id]: { title: ex.title, servings, t: ex.t || Date.now() } } });
  },
  remove(id) {
    store.set('customMeals', this.all().filter(x => x.id !== id));
    sync.merge({ customMeals: { [id]: sync.DEL } });
    updateBadge();
  },
};
const extras = {
  all() { return store.get('extras', []); },
  add(name) {
    const clean = name.trim();
    if (!clean) return null;
    const id = uid('e'), t = Date.now();
    const list = this.all().concat({ id, name: clean, t });
    store.set('extras', list);
    sync.merge({ extras: { [id]: { name: clean, t } } });
    return id;
  },
  remove(id) {
    store.set('extras', this.all().filter(x => x.id !== id));
    const c = store.get('checks', {});
    const ck = 'extra|' + id;
    if (c[ck]) { delete c[ck]; store.set('checks', c); sync.merge({ extras: { [id]: sync.DEL }, checks: { [ck]: sync.DEL } }); }
    else sync.merge({ extras: { [id]: sync.DEL } });
  },
};
function defaultServings(r) { return store.get('servings', 2) || (r && r.servings ? r.servings.base : 2); }
function updateBadge() {
  const n = week.all().length + customMeals.all().length;
  const b = document.getElementById('weekBadge');
  b.textContent = n; b.hidden = !n;
}

/* ---------- picker ---------- */
function recipeHay(r) {
  if (!r._hay) {
    r._hay = [r.title, r.subtitle || '', ...(r.tags || []), ...r.ingredients.map(i => (i.name || '') + ' ' + (i.display || ''))].join(' ').toLowerCase();
  }
  return r._hay;
}
const PICK_FILTERS = [
  { id: 'favs', label: '★ Favourites', test: r => favs.has(r.id) },
  { id: 'pasta', label: 'Pasta', test: r => /\b(pasta|spaghetti|penne|rigatoni|fusilli|tagliatelle|linguine|macaroni|orzo|farfalle|conchiglie|gnocchi|lasagne|ravioli|tortellini|fettuccine|pappardelle|orecchiette)\b/.test(recipeHay(r)) },
  { id: 'rice', label: 'Rice', test: r => /\b(rice|risotto|basmati|jasmine|pilau|paella|biryani|arborio)\b/.test(recipeHay(r)) },
  { id: 'potato', label: 'Potato', test: r => /\b(potato|potatoes|mash|wedges|chips|fries|hash brown|sweet potato)\b/.test(recipeHay(r)) },
  { id: 'noodles', label: 'Noodles', test: r => /\b(noodle|noodles|udon|ramen|soba|chow mein|pad thai|vermicelli)\b/.test(recipeHay(r)) },
  { id: 'wraps', label: 'Wraps & Bread', test: r => /\b(tortilla|wrap|wraps|taco|tacos|flatbread|naan|pitta|pita|ciabatta|brioche|bun|buns|baguette|burger|quesadilla|fajita|burrito|bao)\b/.test(recipeHay(r)) },
  { id: 'quick', label: '≤ 30 min', test: r => !!(r.time_minutes && r.time_minutes <= 30) },
  { id: 'curry', label: 'Curry', test: r => /\b(curry|tikka|korma|masala|katsu|rendang|bhuna|jalfrezi|madras|dhal|dal)\b/.test(recipeHay(r)) },
  { id: 'chicken', label: 'Chicken', test: r => /\bchicken\b/.test(recipeHay(r)) },
  { id: 'beef', label: 'Beef', test: r => /\b(beef|steak|sirloin|brisket|bavette)\b/.test(recipeHay(r)) },
  { id: 'pork', label: 'Pork', test: r => /\b(pork|bacon|chorizo|sausage|gammon|pancetta|ham)\b/.test(recipeHay(r)) },
  { id: 'fish', label: 'Fish', test: r => /\b(salmon|cod|haddock|basa|prawn|prawns|shrimp|tuna|sea bass|mackerel|trout|fish|hake|pollock)\b/.test(recipeHay(r)) },
  { id: 'veggie', label: 'Veggie', test: r => (r.tags || []).some(t => /^(veggie|vegetarian|vegan|meat-free)$/.test(t)) || (!r.ingredients.some(i => i.category === 'meat-fish') && !/\b(chicken|beef|pork|lamb|duck|turkey|bacon|chorizo|sausage|ham|salmon|cod|prawn|fish|tuna|steak)\b/.test(recipeHay(r))) },
];
const PICK_FILTER_BY_ID = Object.fromEntries(PICK_FILTERS.map(f => [f.id, f]));
let pickFilters = [];
let pickChipsScroll = 0;

function matchesPickFilters(r) {
  return !pickFilters.length || pickFilters.every(fid => PICK_FILTER_BY_ID[fid] && PICK_FILTER_BY_ID[fid].test(r));
}
function filteredRecipes() {
  return pickFilters.length ? RECIPES.filter(matchesPickFilters) : RECIPES;
}
function maxPickSize() { return Math.max(1, Math.min(MAX_PICK_SIZE, RECIPES.length || MAX_PICK_SIZE)); }
function weightFor(id, history, now) {
  const last = history[id];
  if (!last) return 100; // never picked: most likely
  const days = (now - last) / 864e5;
  if (days < 7) return 1;
  return Math.min(100, 5 + days * 1.2);
}
function draw(n, keep, source) {
  if (n <= 0) return [];
  const history = store.get('history', {}), now = Date.now();
  const list = source || filteredRecipes();
  const pool = list.filter(r => !keep.includes(r.id)).map(r => ({ id: r.id, w: weightFor(r.id, history, now) }));
  const out = [];
  while (out.length < n && pool.length) {
    const total = pool.reduce((s, p) => s + p.w, 0);
    let x = Math.random() * total, i = 0;
    while (i < pool.length - 1 && (x -= pool[i].w) > 0) i++;
    out.push(pool.splice(i, 1)[0].id);
  }
  return out;
}
function currentPicks() {
  const cap = maxPickSize();
  const rawSize = parseInt(store.get('pickSize', DEFAULT_PICK_SIZE), 10) || DEFAULT_PICK_SIZE;
  const size = Math.min(cap, Math.max(1, rawSize));
  const pool = filteredRecipes();
  let picks = store.get('picks', []).filter(id => BY_ID[id]);
  const locks = store.get('locks', []).filter(id => picks.includes(id));
  const availUnlocked = pool.filter(r => !locks.includes(r.id)).length;
  const target = locks.length + Math.min(Math.max(0, size - locks.length), availUnlocked);
  if (picks.length !== target) {
    picks = picks.filter(id => locks.includes(id)).concat(picks.filter(id => !locks.includes(id)));
    if (picks.length > target) picks = picks.slice(0, Math.max(target, locks.length));
    else picks = picks.concat(draw(target - picks.length, picks, pool));
    store.set('picks', picks);
    sync.replace({ picks }, true);
  }
  return { picks, locks, size, pool };
}
function reroll(scrollTop = true) {
  const { picks, locks, size, pool } = currentPicks();
  const need = Math.max(0, Math.max(size, locks.length) - locks.length);
  const fresh = draw(need, picks, pool); // prioritize recipes not currently shown
  const extra = fresh.length < need ? draw(need - fresh.length, locks.concat(fresh), pool) : [];
  const drawn = fresh.concat(extra);
  const kept = picks.filter(id => locks.includes(id));
  const next = kept.concat(drawn);
  store.set('picks', next);
  sync.replace({ picks: next });
  renderPick();
  if (scrollTop) window.scrollTo(0, 0);
}

function tile(r, opts = {}) {
  const inWeek = week.get(r.id);
  const isFav = favs.has(r.id);
  const history = opts.history || null;
  const lastMs = history ? history[r.id] : 0;
  const ago = opts.showAgo ? (lastMs ? fmtAgo(lastMs) : (opts.hasHistory ? 'Not tried yet' : '')) : '';
  const meta = [
    r.source && r.source.brand,
    ago || (inWeek && r.time_minutes ? r.time_minutes + ' min' : (opts.wide && r.subtitle ? r.subtitle : '')),
  ].filter(Boolean).join(' · ');
  const badge = inWeek
    ? `<span class="tile-badge inweek">✓ ${inWeek.servings}p</span>`
    : (r.time_minutes ? `<span class="tile-badge glass-pill">${r.time_minutes}m</span>` : '');
  const favDot = isFav ? `<span class="tile-fav" aria-label="Favourite">${icon.star}</span>` : '';
  const topLeft = (badge || favDot) ? `<div class="tile-left">${badge}${favDot}</div>` : '<span></span>';
  return `<div class="tile${opts.locked ? ' locked' : ''}${opts.wide ? ' wide' : ''}" data-open="${r.id}" role="button" tabindex="0">
    <div class="ph"><img ${imgAttrs(r, opts.eager)} alt=""></div>
    <div class="scrim"></div>
    <div class="tile-top">
      ${topLeft}
      ${opts.lockable ? `<button class="lock" data-lock="${r.id}" aria-label="${opts.locked ? 'Unlock' : 'Lock'}">${opts.locked ? icon.lock : icon.unlock}</button>` : ''}
    </div>
    <div class="tile-meta">
      ${opts.wide ? '<div class="tile-eyebrow">Spotlight pick</div>' : ''}
      <div class="t">${esc(r.title)}</div>
      ${meta ? `<div class="sub">${esc(meta)}</div>` : ''}
    </div>
  </div>`;
}

function renderPick() {
  setTab('pick');
  if (!RECIPES.length) { $view.innerHTML = '<div class="page"><p class="empty">No recipes yet.</p></div>'; return; }
  const { picks, locks, size, pool } = currentPicks();
  const cap = maxPickSize();
  const minSize = Math.max(1, locks.length);
  const shownCount = Math.max(size, minSize);
  const odd = picks.length > 1 && picks.length % 2 === 1;
  const single = picks.length === 1;
  const history = store.get('history', {});
  const hasHistory = Object.keys(history).length > 0;
  const availFilters = PICK_FILTERS.filter(f => RECIPES.some(r => f.test(r)));
  const activeLabels = pickFilters.map(fid => PICK_FILTER_BY_ID[fid] && PICK_FILTER_BY_ID[fid].label).filter(Boolean);
  const rerollLabel = locks.length ? 'Reroll unlocked' : (activeLabels.length === 1 ? 'Reroll ' + activeLabels[0] : (activeLabels.length > 1 ? 'Reroll matching' : 'Reroll'));

  $view.innerHTML = `<div class="page">
    <div class="masthead">
      <div>
        <div class="eyebrow">Meal picker</div>
        <h1>What shall<br>we eat?</h1>
      </div>
      <div class="pick-ctrl">
        <span class="lbl">Meals</span>
        <div class="stepper compact elevated" role="group" aria-label="Number of meals to pick">
          <button id="pickMinus" ${shownCount <= minSize ? 'disabled' : ''} aria-label="Fewer meals">−</button>
          <output>${shownCount}</output>
          <button id="pickPlus" ${shownCount >= cap ? 'disabled' : ''} aria-label="More meals">+</button>
        </div>
      </div>
    </div>
    ${availFilters.length ? `<div class="chips pick-chips" id="pickChips" role="group" aria-label="Filter random picks">
      <button class="chip${!pickFilters.length ? ' on' : ''}" data-pf="" aria-pressed="${!pickFilters.length}">All</button>
      ${availFilters.map(f => `<button class="chip${pickFilters.includes(f.id) ? ' on' : ''}" data-pf="${f.id}" aria-pressed="${pickFilters.includes(f.id)}">${esc(f.label)}</button>`).join('')}
    </div>` : ''}
    ${pickFilters.length ? `<div class="pick-filter-meta">
      <span>${pool.length} ${pool.length === 1 ? 'recipe matches' : 'recipes match'} ${esc(activeLabels.join(' + '))}</span>
      <button id="clearPickFilters">Clear</button>
    </div>` : ''}
    ${syncBar()}
    ${picks.length
      ? `<div class="grid${single ? ' one' : ''}">${picks.map((id, i) => tile(BY_ID[id], { lockable: true, locked: locks.includes(id), wide: odd && i === 0, eager: true, showAgo: true, history, hasHistory })).join('')}</div>
         <div class="reroll-bar"><button class="btn" id="reroll">${icon.dice} ${esc(rerollLabel)}</button></div>`
      : `<div class="empty">No recipes match ${esc(activeLabels.join(' + '))}.<br><button class="btn" id="emptyClearFilters">Show all recipes</button></div>`}
  </div>`;

  const chipsEl = $view.querySelector('#pickChips');
  if (chipsEl) {
    chipsEl.scrollLeft = pickChipsScroll;
    chipsEl.addEventListener('scroll', () => { pickChipsScroll = chipsEl.scrollLeft; }, { passive: true });
  }
  const setSize = n => {
    const next = Math.min(cap, Math.max(minSize, n));
    store.set('pickSize', next);
    sync.replace({ pickSize: next });
    renderPick();
  };
  $view.querySelector('#pickMinus').onclick = () => setSize(shownCount - 1);
  $view.querySelector('#pickPlus').onclick = () => setSize(shownCount + 1);
  const rr = $view.querySelector('#reroll');
  if (rr) rr.onclick = () => reroll(true);

  const applyFilters = nextFilters => {
    if (chipsEl) pickChipsScroll = chipsEl.scrollLeft;
    pickFilters = nextFilters;
    reroll(false);
  };
  $view.querySelectorAll('[data-pf]').forEach(b => b.onclick = () => {
    const fid = b.dataset.pf;
    if (!fid) {
      if (!pickFilters.length) return;
      applyFilters([]);
      return;
    }
    const next = pickFilters.includes(fid) ? pickFilters.filter(x => x !== fid) : pickFilters.concat(fid);
    applyFilters(next);
  });
  const cf = $view.querySelector('#clearPickFilters') || $view.querySelector('#emptyClearFilters');
  if (cf) cf.onclick = () => applyFilters([]);

  $view.querySelectorAll('[data-lock]').forEach(b => b.onclick = e => {
    e.stopPropagation();
    const id = b.dataset.lock;
    let l = store.get('locks', []);
    const on = !l.includes(id);
    l = on ? l.concat(id) : l.filter(x => x !== id);
    store.set('locks', l);
    sync.merge({ locks: { [id]: on ? true : sync.DEL } });
    renderPick();
  });
  hydrateImages($view);
  bindSyncBar();
  bindTiles(renderPick);
}

function bindTiles(onChange) {
  $view.querySelectorAll('[data-open]').forEach(t => {
    const act = () => openSheet(t.dataset.open, onChange);
    t.onclick = act;
    t.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); } };
  });
}

/* ---------- bottom sheet ---------- */
function openSheet(id, onChange) {
  const r = BY_ID[id];
  const existing = week.get(id);
  let s = existing ? existing.servings : defaultServings(r);
  const sheet = document.getElementById('sheet'), bd = document.getElementById('sheetBackdrop');
  const draw = () => {
    const isFav = favs.has(id);
    sheet.innerHTML = `<div class="grab"></div>
      <div class="s-top"><img ${imgAttrs(r, true)} alt="">
        <div class="s-head"><h3>${esc(r.title)}</h3><div class="sub">${esc(r.source.brand || '')}${r.time_minutes ? ' · ' + r.time_minutes + ' min' : ''}</div></div>
        <button class="s-fav${isFav ? ' on' : ''}" id="sFav" aria-label="${isFav ? 'Remove favourite' : 'Add favourite'}" aria-pressed="${isFav}">${icon.star}</button>
      </div>
      <div class="serve-bar"><span class="lbl">Servings</span>${stepper(s)}</div>
      <div class="acts">
        <button class="btn block" id="sAdd">${existing ? 'Update this week' : 'Add to this week'}</button>
        ${existing ? '<button class="btn secondary block" id="sRemove">Remove from this week</button>' : ''}
        <a class="btn secondary block" href="#/r/${r.id}" id="sView">Open full recipe</a>
      </div>`;
    hydrateImages(sheet);
    bindStepper(sheet, v => { s = v; draw(); });
    sheet.querySelector('#sFav').onclick = () => {
      const on = favs.toggle(id);
      toast(on ? 'Added to favourites' : 'Removed from favourites');
      draw();
      onChange && onChange();
    };
    sheet.querySelector('#sAdd').onclick = () => { week.set(id, s); store.set('servings', s); close(); toast(existing ? 'Updated' : 'Added to this week'); onChange && onChange(); };
    const rm = sheet.querySelector('#sRemove');
    if (rm) rm.onclick = () => { week.remove(id); close(); toast('Removed'); onChange && onChange(); };
    sheet.querySelector('#sView').onclick = e => { e.preventDefault(); close('#/r/' + r.id); };
  };
  // Closing pops the history entry the sheet pushed; navigate (if asked) only after that pop lands.
  const close = goTo => {
    sheet.hidden = true; bd.hidden = true;
    if (history.state && history.state.sheet) { sheetGoTo = goTo || null; history.back(); }
    else if (goTo) location.hash = goTo;
  };
  bd.onclick = () => close();
  draw();
  sheet.hidden = false; bd.hidden = false;
  history.pushState({ sheet: true }, '');
}
let sheetGoTo = null;
window.addEventListener('popstate', () => {
  document.getElementById('sheet').hidden = true;
  document.getElementById('sheetBackdrop').hidden = true;
  if (sheetGoTo) { const h = sheetGoTo; sheetGoTo = null; location.hash = h; }
});

function stepper(v, mode) {
  const cls = mode === 'small' ? ' small' : (mode === 'compact' ? ' compact' : '');
  const label = mode === 'small' ? v + 'p' : (mode === 'compact' ? v + 'p' : v + (v === 1 ? ' person' : ' people'));
  return `<div class="stepper${cls}"><button data-step="-1" ${v <= 1 ? 'disabled' : ''} aria-label="Fewer">−</button><output>${label}</output><button data-step="1" ${v >= 12 ? 'disabled' : ''} aria-label="More">+</button></div>`;
}
function bindStepper(root, cb, getV) {
  root.querySelectorAll('[data-step]').forEach(b => b.onclick = e => {
    e.stopPropagation();
    const out = b.parentElement.querySelector('output');
    const cur = getV ? getV(b) : parseInt(out.textContent, 10);
    cb(Math.min(12, Math.max(1, cur + +b.dataset.step)), b);
  });
}

/* ---------- this week ---------- */
let showManualForm = false;
function renderWeek() {
  setTab('week');
  const w = week.all();
  const cm = customMeals.all();
  const totalMeals = w.length + cm.length;
  let manualServings = store.get('servings', 2) || 2;

  const manualFormHtml = showManualForm ? `<form class="manual-form" id="manualForm">
    <h2 class="mf-title">Add your own meal</h2>
    <input type="text" id="mfName" placeholder="Meal name (e.g. Steak &amp; chips, Takeaway)" required autocomplete="off">
    <input type="text" id="mfIngs" placeholder="Optional shopping items (comma-separated)" autocomplete="off">
    <div class="mf-row"><span class="mf-lbl">Servings</span>${stepper(manualServings, 'compact')}</div>
    <div class="mf-acts">
      <button type="button" class="btn secondary" id="mfCancel">Cancel</button>
      <button type="submit" class="btn">Add meal</button>
    </div>
  </form>` : '';

  const bindManualForm = () => {
    const addBtn = $view.querySelector('#openManual');
    if (addBtn) addBtn.onclick = () => {
      showManualForm = true;
      renderWeek();
      const inp = $view.querySelector('#mfName');
      if (inp) inp.focus();
    };
    const form = $view.querySelector('#manualForm');
    if (!form) return;
    bindStepper(form, v => {
      manualServings = v;
      const out = form.querySelector('output');
      if (out) out.textContent = v + 'p';
      form.querySelector('[data-step="-1"]').disabled = v <= 1;
      form.querySelector('[data-step="1"]').disabled = v >= 12;
    }, () => manualServings);
    form.querySelector('#mfCancel').onclick = () => { showManualForm = false; renderWeek(); };
    form.onsubmit = e => {
      e.preventDefault();
      const title = form.querySelector('#mfName').value.trim();
      if (!title) return;
      customMeals.add(title, manualServings);
      const rawIngs = form.querySelector('#mfIngs').value.trim();
      let addedItems = 0;
      if (rawIngs) {
        for (const part of rawIngs.split(',')) {
          if (extras.add(part)) addedItems++;
        }
      }
      showManualForm = false;
      toast(addedItems ? `Added meal + ${addedItems} shopping item${addedItems === 1 ? '' : 's'}` : 'Added to this week');
      renderWeek();
    };
  };

  if (!totalMeals) {
    $view.innerHTML = `<div class="page">
      <div class="masthead"><div><div class="eyebrow">Weekly plan</div><h1>This week</h1></div></div>
      ${syncBar()}
      <div class="empty">Nothing picked yet.<br><a class="btn" href="#/">Pick meals</a></div>
      ${showManualForm ? manualFormHtml : '<div class="stack"><button class="btn secondary block" id="openManual">' + icon.plus + ' Add your own meal</button></div>'}
      ${statusFooter()}
    </div>`;
    bindSyncBar();
    bindManualForm();
    return;
  }

  const combined = [
    ...w.map(x => ({ kind: 'recipe', t: x.t || 0, data: x })),
    ...cm.map(x => ({ kind: 'custom', t: x.t || 0, data: x })),
  ].sort((a, b) => a.t - b.t);
  const portions = w.reduce((a, x) => a + x.servings, 0) + cm.reduce((a, x) => a + (x.servings || 2), 0);
  const onList = w.filter(x => !x.skip).length;
  const subParts = [
    `${totalMeals} meal${totalMeals === 1 ? '' : 's'}`,
    `${portions} portion${portions === 1 ? '' : 's'}`,
    w.length ? `${onList} on shopping list` : '',
  ].filter(Boolean).join(' · ');

  $view.innerHTML = `<div class="page">
    <div class="masthead">
      <div>
        <div class="eyebrow">Weekly plan</div>
        <h1>This week</h1>
        <p class="lead">${subParts}</p>
      </div>
    </div>
    ${syncBar()}
    <div class="week-list">${combined.map(item => {
      if (item.kind === 'custom') {
        const m = item.data;
        return `<div class="week-card" data-cid="${esc(m.id)}">
          <div class="custom-thumb">${icon.plate}</div>
          <div class="grow">
            <div class="name">${esc(m.title)}</div>
            <div class="week-controls">
              ${stepper(m.servings || 2, 'small')}
              <span class="custom-tag">Own meal</span>
            </div>
          </div>
          <button class="icon-btn" data-crm="${esc(m.id)}" aria-label="Remove">${icon.x}</button>
        </div>`;
      }
      const x = item.data, r = BY_ID[x.id];
      return `<div class="week-card${x.skip ? ' skipped' : ''}" data-id="${r.id}">
        <a href="#/r/${r.id}"><img class="thumb" ${imgAttrs(r, true)} alt=""></a>
        <div class="grow">
          <a href="#/r/${r.id}"><div class="name">${esc(r.title)}</div></a>
          <div class="week-controls">
            ${stepper(x.servings, 'small')}
            <button class="bag-pill${x.skip ? ' off' : ''}" data-list="${r.id}" aria-pressed="${!x.skip}">${icon.bag}<span>${x.skip ? 'Skipped' : 'In list'}</span></button>
          </div>
        </div>
        <button class="icon-btn" data-rm="${r.id}" aria-label="Remove">${icon.x}</button>
      </div>`;
    }).join('')}</div>
    ${showManualForm ? manualFormHtml : ''}
    <div class="stack">
      ${!showManualForm ? `<button class="btn secondary block" id="openManual">${icon.plus} Add your own meal</button>` : ''}
      <a class="btn block" href="#/list">${icon.bag} Open shopping list</a>
      <button class="btn ghost" id="clearWeek">Clear the week</button>
    </div>
    ${statusFooter()}
  </div>`;
  hydrateImages($view);
  bindSyncBar();
  bindManualForm();
  $view.querySelectorAll('.week-card[data-id]').forEach(card => {
    bindStepper(card, v => { week.set(card.dataset.id, v); renderWeek(); });
  });
  $view.querySelectorAll('.week-card[data-cid]').forEach(card => {
    bindStepper(card, v => { customMeals.setServings(card.dataset.cid, v); renderWeek(); });
  });
  $view.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { week.remove(b.dataset.rm); renderWeek(); });
  $view.querySelectorAll('[data-crm]').forEach(b => b.onclick = () => { customMeals.remove(b.dataset.crm); renderWeek(); });
  $view.querySelectorAll('[data-list]').forEach(b => b.onclick = () => {
    const x = week.get(b.dataset.list);
    week.setSkip(b.dataset.list, !(x && x.skip));
    renderWeek();
  });
  $view.querySelector('#clearWeek').onclick = () => {
    if (confirm('Clear all meals and extras from this week?')) { showManualForm = false; week.clear(); renderWeek(); }
  };
}

/* ---------- shopping list ---------- */
const CAT_ORDER = ['fruit-veg', 'meat-fish', 'dairy-eggs', 'bakery', 'cupboard', 'herbs-spices', 'frozen', 'other'];
const CAT_NAME = { 'fruit-veg': 'Fruit & veg', 'meat-fish': 'Meat & fish', 'dairy-eggs': 'Dairy & eggs', bakery: 'Bakery', cupboard: 'Cupboard', 'herbs-spices': 'Herbs & spices', frozen: 'Frozen', other: 'Other' };
function unitKind(u) {
  if (u === 'g' || u === 'kg') return ['mass', u === 'kg' ? 1000 : 1];
  if (u === 'ml' || u === 'l') return ['vol', u === 'l' ? 1000 : 1];
  if (u === 'tsp' || u === 'tbsp') return ['spoon', u === 'tbsp' ? 3 : 1];
  return ['count:' + u, 1];
}
function buildList() {
  const items = {};
  for (const w of week.onList()) {
    const r = BY_ID[w.id];
    for (const ing of r.ingredients) {
      if (ing.staple) continue;
      const q = qtyFor(ing, w.servings);
      const [kind, mult] = q ? unitKind(q.unit) : ['none', 1];
      const key = ing.name + '|' + kind;
      let it = items[key];
      if (!it) {
        it = items[key] = {
          key, name: ing.name, kind, total: 0, cat: ing.category,
          cupboard: !!ing.cupboard, optional: true, from: [], estimated: false,
          metricKind: null, metricTotal: 0, metricOk: true,
        };
      } else {
        // If any recipe needs to buy this item fresh/non-cupboard, show it in the main aisle.
        it.cupboard = it.cupboard && !!ing.cupboard;
      }
      if (q) {
        it.total += q.amount * mult;
        if (q.metric && it.metricOk) {
          const [mk, mm] = unitKind(q.metric.unit);
          if (!it.metricKind) it.metricKind = mk;
          if (it.metricKind === mk) it.metricTotal += q.metric.amount * mm;
          else it.metricOk = false;
        } else {
          it.metricOk = false;
        }
      }
      it.optional = it.optional && !!ing.optional;
      it.estimated = it.estimated || !!ing.estimated;
      if (!it.from.includes(r.title)) it.from.push(r.title);
    }
  }
  return Object.values(items);
}
function fmtTotal(it) {
  if (it.kind === 'none') return '';
  let main;
  if (it.kind === 'mass') main = fmtMeasure(Math.round(it.total), 'g');
  else if (it.kind === 'vol') main = fmtMeasure(Math.round(it.total), 'ml');
  else if (it.kind === 'spoon') main = it.total >= 3 ? fmtMeasure(it.total / 3, 'tbsp') : fmtMeasure(it.total, 'tsp');
  else main = fmtMeasure(it.total, it.kind.slice(6));
  if (it.metricOk && it.metricKind && it.metricTotal > 0) {
    const m = it.metricKind === 'mass' ? fmtMeasure(Math.round(it.metricTotal), 'g')
      : it.metricKind === 'vol' ? fmtMeasure(Math.round(it.metricTotal), 'ml') : '';
    if (m) main += ' (' + m + ')';
  }
  return main;
}
function listGroups() {
  const items = buildList();
  const groups = [];
  const ex = extras.all();
  if (ex.length) {
    groups.push({
      title: 'Extras',
      items: ex.map(e => ({ key: 'extra|' + e.id, extraId: e.id, name: e.name, kind: 'none', total: 0, from: [], optional: false, estimated: false })),
    });
  }
  for (const c of CAT_ORDER) {
    const g = items.filter(i => !i.cupboard && (i.cat === c || (c === 'other' && !CAT_ORDER.includes(i.cat))));
    if (g.length) groups.push({ title: CAT_NAME[c], items: g.sort((a, b) => a.name.localeCompare(b.name)) });
  }
  const cup = items.filter(i => i.cupboard).sort((a, b) => a.name.localeCompare(b.name));
  if (cup.length) groups.push({ title: 'Check the cupboard', items: cup });
  return groups;
}
let basketOpen = false;
function renderList() {
  setTab('list');
  const all = week.all();
  const ex = extras.all();
  const addBarHtml = `<form class="add-bar" id="addExtraForm">
    <input type="text" id="extraInput" placeholder="Add item (e.g. milk, kitchen roll)" autocomplete="off">
    <button type="submit" class="btn">${icon.plus} Add</button>
  </form>`;
  const bindAddExtra = () => {
    const form = $view.querySelector('#addExtraForm');
    if (!form) return;
    form.onsubmit = e => {
      e.preventDefault();
      const inp = form.querySelector('#extraInput');
      const val = inp.value.trim();
      if (!val) return;
      extras.add(val);
      renderList();
      const nextInp = $view.querySelector('#extraInput');
      if (nextInp) nextInp.focus();
    };
  };

  if (!all.length && !ex.length) {
    $view.innerHTML = `<div class="page">
      <div class="masthead"><div><div class="eyebrow">Supermarket run</div><h1>Shopping list</h1></div></div>
      ${addBarHtml}
      <div class="empty">Add meals to this week or type any extra items above.<br><a class="btn" href="#/">Pick meals</a></div>
    </div>`;
    bindAddExtra();
    return;
  }
  const groups = listGroups();
  const n = week.onList().length;
  const allItems = groups.flatMap(g => g.items);
  const checks = store.get('checks', {});
  const tickedItems = allItems.filter(it => checks[it.key]);
  const todoGroups = groups.map(g => ({ title: g.title, items: g.items.filter(it => !checks[it.key]) })).filter(g => g.items.length);
  const tickedCount = tickedItems.length;
  const pct = allItems.length ? Math.round((tickedCount / allItems.length) * 100) : 0;

  // Tap a meal to leave its ingredients off the list (same setting as the toggle on This week).
  const meals = all.length ? `<div class="count">${n} of ${all.length} meal${all.length === 1 ? '' : 's'} on the list · tap to leave one off</div>
    <div class="meal-chips">${all.map(w => {
      const r = BY_ID[w.id];
      return `<button class="meal-chip${w.skip ? '' : ' on'}" data-meal="${w.id}" aria-pressed="${!w.skip}">
        <img ${imgAttrs(r, true)} alt=""><span>${esc(r.title)}</span>
      </button>`;
    }).join('')}</div>` : '';

  const bindMeals = () => $view.querySelectorAll('[data-meal]').forEach(b => b.onclick = () => {
    const x = week.all().find(w => w.id === b.dataset.meal);
    week.setSkip(b.dataset.meal, !(x && x.skip));
    renderList();
  });

  if (!groups.length) {
    $view.innerHTML = `<div class="page">
      <div class="masthead"><div><div class="eyebrow">Supermarket run</div><h1>Shopping list</h1></div></div>
      ${meals}
      ${addBarHtml}
      <div class="empty">Every meal is left off the list.</div>
    </div>`;
    hydrateImages($view);
    bindMeals();
    bindAddExtra();
    return;
  }

  const rowHtml = (it, done) => {
    const amt = fmtTotal(it);
    return `<label class="check${done ? ' done' : ''}">
      <input type="checkbox" data-key="${esc(it.key)}" ${done ? 'checked' : ''}>
      <div class="grow"><div><span class="item">${esc(it.name)}</span>${it.optional ? ' <span class="from">(optional)</span>' : ''}</div>
        ${it.from.length ? `<div class="from">${esc(it.from.join(', '))}</div>` : (it.extraId ? '<div class="from">Custom item</div>' : '')}</div>
      ${amt ? `<span class="amt">${esc(amt)}${it.estimated ? '*' : ''}</span>` : ''}
      ${it.extraId ? `<button type="button" class="extra-rm" data-xrm="${esc(it.extraId)}" aria-label="Remove item">${icon.x}</button>` : ''}
    </label>`;
  };

  $view.innerHTML = `<div class="page">
    <div class="masthead">
      <div>
        <div class="eyebrow">Supermarket run</div>
        <h1>Shopping list</h1>
      </div>
      <span class="prog-badge" id="shopProg">${tickedCount} of ${allItems.length}</span>
    </div>
    <div class="prog-track"><div class="prog-fill" id="shopFill" style="width:${pct}%"></div></div>
    ${meals}
    ${addBarHtml}
    <div class="list-actions">
      <button class="btn dark" id="share">${icon.share} Share</button>
      <button class="btn secondary" id="untick">Untick all</button>
    </div>
    ${todoGroups.length
      ? todoGroups.map(g => `<div class="section-h">${esc(g.title)}</div><div class="card rows">${g.items.map(it => rowHtml(it, false)).join('')}</div>`).join('')
      : '<div class="all-done">✓ Everything’s in the basket</div>'}
    ${tickedItems.length ? `<details class="basket-done" id="basketDone"${basketOpen ? ' open' : ''}>
      <summary>In basket (${tickedItems.length})</summary>
      <div class="card rows">${tickedItems.map(it => rowHtml(it, true)).join('')}</div>
    </details>` : ''}
    ${all.length ? '<p class="footnote">* approximate amount</p>' : ''}
  </div>`;

  const bd = $view.querySelector('#basketDone');
  if (bd) bd.ontoggle = () => { basketOpen = bd.open; };

  let sinkTimer = null;
  $view.querySelectorAll('input[data-key]').forEach(cb => cb.onchange = () => {
    const c = store.get('checks', {});
    if (cb.checked) c[cb.dataset.key] = true; else delete c[cb.dataset.key];
    store.set('checks', c);
    sync.merge({ checks: { [cb.dataset.key]: cb.checked ? true : sync.DEL } });
    cb.closest('.check').classList.toggle('done', cb.checked);
    const done = allItems.filter(it => c[it.key]).length;
    const pb = $view.querySelector('#shopProg');
    const pf = $view.querySelector('#shopFill');
    if (pb) pb.textContent = done + ' of ' + allItems.length;
    if (pf) pf.style.width = (allItems.length ? Math.round((done / allItems.length) * 100) : 0) + '%';
    // Brief visual confirmation before sinking the item into In basket (or restoring it to its aisle).
    clearTimeout(sinkTimer);
    sinkTimer = setTimeout(() => {
      if ((location.hash.replace(/^#/, '') || '/') !== '/list') return;
      const y = scrollY;
      renderList();
      scrollTo(0, y);
    }, 220);
  });
  $view.querySelectorAll('[data-xrm]').forEach(b => b.onclick = e => {
    e.preventDefault();
    e.stopPropagation();
    extras.remove(b.dataset.xrm);
    renderList();
  });
  $view.querySelector('#untick').onclick = () => { basketOpen = false; store.set('checks', {}); sync.replace({ checks: {} }); renderList(); };
  $view.querySelector('#share').onclick = shareList;
  hydrateImages($view);
  bindMeals();
  bindAddExtra();
}
async function shareList() {
  const checks = store.get('checks', {});
  const lines = ['Shopping list', ''];
  for (const g of listGroups()) {
    const todo = g.items.filter(i => !checks[i.key]);
    if (!todo.length) continue;
    lines.push(g.title.toUpperCase());
    for (const i of todo) { const t = fmtTotal(i); lines.push('- ' + i.name + (t ? ' ' + t : '')); }
    lines.push('');
  }
  const mealNames = [
    ...week.onList().map(w => BY_ID[w.id].title + ' (' + w.servings + ')'),
    ...customMeals.all().map(m => m.title + ' (' + (m.servings || 2) + ')'),
  ];
  if (mealNames.length) lines.push('Meals: ' + mealNames.join(', '));
  const text = lines.join('\n');
  if (navigator.share) {
    try { await navigator.share({ text }); } catch (e) { /* cancelled */ }
  } else {
    try { await navigator.clipboard.writeText(text); toast('Copied'); } catch (e) { toast('Could not share'); }
  }
}

/* ---------- all recipes ---------- */
let allFilter = { q: '', chip: '' };
const searchNorm = t => (t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’]/g, '')
  .replace(/[^a-z0-9]+/g, ' ').trim();
// Ranks recipes for a search: { names, others }, best match first. Ties keep the A–Z order.
// names = found in the title; others = found with the help of the subtitle, tags or ingredients.
function searchRecipes(list, query) {
  const q = searchNorm(query);
  if (!q) return { names: list, others: [] };
  // Drop plural endings so "beans" also finds "bean".
  const words = q.split(' ').map(w => w.length > 3 ? w.replace(/(oes|s)$/, m => m === 'oes' ? 'o' : '') : w);
  const phrase = new RegExp('\\b' + words.join('(?:e?s)? '));
  const starts = words.map(w => new RegExp('\\b' + w));
  const allStart = t => starts.every(re => re.test(t));
  const rank = r => {
    const title = searchNorm(r.title);
    if (title === q) return 0;
    const at = title.search(phrase);
    if (at === 0) return 1;
    if (at > 0) return 2;
    if (allStart(title)) return 3;
    if (title.includes(q)) return 4; // mid-word, e.g. "burger" in "cheeseburger"
    const about = searchNorm([r.title, r.subtitle, ...(r.tags || [])].join(' '));
    if (allStart(about)) return 5;
    const ings = r.ingredients.map(i => searchNorm(i.name));
    if (ings.some(n => phrase.test(n))) return 6;
    const all = about + ' ' + ings.join(' ');
    if (allStart(all)) return 7;
    return words.every(w => all.includes(w)) ? 8 : -1;
  };
  const hits = list.map(r => ({ r, n: rank(r) })).filter(h => h.n >= 0).sort((a, b) => a.n - b.n);
  return { names: hits.filter(h => h.n <= 4).map(h => h.r), others: hits.filter(h => h.n > 4).map(h => h.r) };
}
function renderAll() {
  setTab('all');
  const brands = [...new Set(RECIPES.map(r => r.source.brand).filter(Boolean))].sort();
  const tagCount = {};
  RECIPES.forEach(r => (r.tags || []).forEach(t => { tagCount[t] = (tagCount[t] || 0) + 1; }));
  const tags = Object.keys(tagCount).sort((a, b) => tagCount[b] - tagCount[a] || a.localeCompare(b));
  const hasFavs = favs.all().some(id => BY_ID[id]);
  if (allFilter.chip === 'f:fav' && !hasFavs) allFilter.chip = '';
  const chipList = ['', ...(hasFavs ? ['f:fav'] : []), ...brands.map(b => 'b:' + b), ...tags.map(t => 't:' + t)];
  $view.innerHTML = `<div class="page">
    <div class="masthead"><div><div class="eyebrow">Library</div><h1>All recipes</h1></div></div>
    <div class="search">${icon.search}
      <input type="search" id="q" placeholder="Search recipes or ingredients" value="${esc(allFilter.q)}" autocomplete="off">
      <button class="s-clr" id="qClr" aria-label="Clear search" ${allFilter.q ? '' : 'hidden'}>${icon.x}</button>
    </div>
    <div class="chips">${chipList.map(c =>
      `<button class="chip${allFilter.chip === c ? ' on' : ''}" data-chip="${esc(c)}">${esc(!c ? 'All' : (c === 'f:fav' ? '★ Favourites' : c.slice(2)))}</button>`).join('')}</div>
    <div class="count" id="count"></div>
    <div class="grid" id="allGrid"></div>
  </div>`;
  const qEl = $view.querySelector('#q');
  const qClr = $view.querySelector('#qClr');
  const draw = () => {
    qClr.hidden = !allFilter.q;
    const pool = RECIPES.filter(r => {
      if (allFilter.chip === 'f:fav' && !favs.has(r.id)) return false;
      if (allFilter.chip.startsWith('b:') && r.source.brand !== allFilter.chip.slice(2)) return false;
      if (allFilter.chip.startsWith('t:') && !(r.tags || []).includes(allFilter.chip.slice(2))) return false;
      return true;
    });
    const { names, others } = searchRecipes(pool, allFilter.q);
    const total = names.length + others.length;
    $view.querySelector('#count').textContent = total + ' recipe' + (total === 1 ? '' : 's');
    const grid = $view.querySelector('#allGrid');
    const tiles = rs => rs.map(r => tile(r).replace('data-open=', 'data-go=')).join('');
    grid.innerHTML = tiles(names)
      + (names.length && others.length ? '<h2 class="grid-head">Other matches</h2>' : '')
      + tiles(others);
    hydrateImages(grid);
    grid.querySelectorAll('[data-go]').forEach(t => {
      const go = () => { location.hash = '#/r/' + t.dataset.go; };
      t.onclick = go;
      t.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
    });
  };
  qEl.oninput = e => { allFilter.q = e.target.value; draw(); };
  qClr.onclick = () => { allFilter.q = ''; qEl.value = ''; qEl.focus(); draw(); };
  $view.querySelectorAll('[data-chip]').forEach(b => b.onclick = () => {
    allFilter.chip = allFilter.chip === b.dataset.chip ? '' : b.dataset.chip;
    $view.querySelectorAll('[data-chip]').forEach(x => x.classList.toggle('on', x.dataset.chip === allFilter.chip));
    draw();
  });
  draw();
}

/* ---------- recipe view ---------- */
let timers = {}; // key -> {end, int, el, sec, label, rang}
let recipeSection = 'all'; // 'all' | 'ings' | 'method'
function renderRecipe(id) {
  const r = BY_ID[id];
  if (!r) { location.hash = '#/all'; return; }
  setTab(null, true);
  recipeSection = 'all';
  const inWeekInit = week.get(id);
  let s = store.get('rs.' + id, inWeekInit ? inWeekInit.servings : defaultServings(r));
  let notesOpen = false;
  const doneKey = 'done.' + id;
  const prepKey = 'prep.' + id;

  const draw = () => {
    const prevNotes = $view.querySelector('details.notes');
    if (prevNotes) notesOpen = prevNotes.open;
    const inWeek = week.get(id);
    const isFav = favs.has(id);
    const done = store.get(doneKey, []);
    const prep = store.get(prepKey, []);
    const main = r.ingredients.filter(i => !i.staple || i.qty);
    const seen = new Set();
    const staples = r.ingredients.filter(i => i.staple && !i.qty && !seen.has(i.display) && seen.add(i.display));
    const nextIdx = r.steps.findIndex((_, k) => !done.includes(k));
    const pct = r.steps.length ? Math.round((done.length / r.steps.length) * 100) : 0;
    const showIngs = recipeSection === 'all' || recipeSection === 'ings';
    const showMethod = recipeSection === 'all' || recipeSection === 'method';
    const lastMs = store.get('history', {})[id];
    const subtitleParts = [r.source && r.source.brand, r.subtitle, lastMs ? 'Last picked ' + fmtAgo(lastMs).toLowerCase() : ''].filter(Boolean).join(' · ');

    $view.innerHTML = `<div class="recipe-shell" id="recipeShell">
      <div class="r-hero">
        <img ${imgAttrs(r, true)} alt="" id="rHeroImg">
        <div class="r-hero-top-scrim"></div>
        <div class="r-hero-melt"></div>
        <div class="r-floatbar">
          <button class="r-back glass-pill" id="rBack" aria-label="Back">${icon.back}</button>
          <div class="r-float-right">
            <span class="r-awake glass-pill" id="awake" hidden>Screen on</span>
            <button class="r-fav glass-pill${isFav ? ' on' : ''}" id="rFav" aria-label="${isFav ? 'Remove favourite' : 'Add favourite'}" aria-pressed="${isFav}">${icon.star}</button>
          </div>
        </div>
      </div>

      <div class="r-banner">
        <h1>${esc(r.title)}</h1>
        ${subtitleParts ? `<div class="subt">${esc(subtitleParts)}</div>` : ''}
        <div class="r-stats">
          <div class="r-stat"><div class="k">Cook Time</div><div class="v">${r.time_minutes ? r.time_minutes + ' min' : '—'}</div></div>
          <div class="r-stat"><div class="k">Servings</div><div class="v">${s} ${s === 1 ? 'person' : 'people'}</div></div>
          <div class="r-stat"><div class="k">Progress</div><div class="v">${done.length}/${r.steps.length} steps</div></div>
        </div>
        <div class="r-tiles">
          <button class="glass-tile" id="rCook">${icon.cook}<span>Cook mode</span></button>
          <button class="glass-tile${inWeek ? ' on' : ''}" id="rWeek">${inWeek ? icon.check : icon.plus}<span>${inWeek ? 'In week' : 'Add week'}</span></button>
          <button class="glass-tile" id="rServeTile">${icon.users}<span>${s} servings</span></button>
        </div>
      </div>

      <div class="r-sheet">
        <div class="r-seg" role="tablist" aria-label="Recipe sections">
          <button data-rsec="all" class="${recipeSection === 'all' ? 'on' : ''}">All</button>
          <button data-rsec="ings" class="${recipeSection === 'ings' ? 'on' : ''}">Ingredients (${main.length})</button>
          <button data-rsec="method" class="${recipeSection === 'method' ? 'on' : ''}">Method (${r.steps.length})</button>
        </div>

        ${showIngs ? `
          <div id="ingsSec" style="margin-bottom:26px">
            <div class="r-sec-head">
              <div>
                <h2>Ingredients</h2>
                <div class="hint">Tap items as you prep</div>
              </div>
              ${stepper(s, 'compact')}
            </div>
            <div class="card"><ul class="ings">
              ${main.map(i => {
                const q = qtyFor(i, s);
                const qs = q ? fmtMeasure(q.amount, q.unit) + (q.metric ? ' (' + fmtMeasure(q.metric.amount, q.metric.unit) + ')' : '') : '';
                const nm = q && q.unit === '' ? plural(i.display, q.amount) : i.display;
                const isPrepped = prep.includes(i.id);
                return `<li data-prep="${esc(i.id)}" class="${isPrepped ? 'prepped' : ''}">
                  <span class="pdot">${isPrepped ? '✓' : ''}</span>
                  <span class="q">${esc(qs)}</span>
                  <span class="n">${esc(nm)}${i.optional ? ' <span class="tag">optional</span>' : ''}${i.estimated ? ' <span class="tag">approx.</span>' : ''}</span>
                </li>`;
              }).join('')}
              ${staples.length ? `<li class="staple-row">Plus ${esc(staples.map(i => i.display).join(', '))}</li>` : ''}
            </ul></div>
            ${prep.length ? '<div style="text-align:right;margin-top:6px"><button class="btn ghost" id="resetPrep">Reset prep ticks</button></div>' : ''}
          </div>
        ` : ''}

        ${showMethod ? `
          <div id="methodSec">
            <div class="r-sec-head">
              <h2>Method</h2>
              <span class="r-sec-pct">${pct}% complete</span>
            </div>
            <div class="prog-track"><div class="prog-fill" style="width:${pct}%"></div></div>
            <ol class="steps">${r.steps.map((st, k) => {
              const isDone = done.includes(k);
              const isActive = k === nextIdx;
              const label = st.title || ('Step ' + st.n);
              return `<li class="step${isDone ? ' done' : ''}${isActive ? ' active' : ''}" data-k="${k}">
                <span class="num">${st.n}</span>
                <div class="body">
                  ${(st.title || isActive) ? `<div class="step-top"><span class="st">${esc(st.title || ('Step ' + st.n))}</span>${isActive ? '<span class="step-next">Up next</span>' : ''}</div>` : ''}
                  <div class="tx">${renderStep(st.text, r, s)}</div>
                  ${st.timer_seconds ? `<button class="timer" data-timer="${id}:${k}" data-sec="${st.timer_seconds}" data-label="${esc(label)}">${icon.timer}<span>${fmtTime(st.timer_seconds)}</span></button>` : ''}
                </div>
              </li>`;
            }).join('')}</ol>
            ${done.length ? '<div class="stack"><button class="btn ghost" id="resetSteps">Reset steps</button></div>' : ''}
          </div>
        ` : ''}

        ${(r.notes && r.notes.length) || (r.source && r.source.url) ? `<details class="notes"${notesOpen ? ' open' : ''}><summary>Notes</summary><ul>
          ${(r.notes || []).map(n => `<li>${esc(n.text.replace(/^CHECK:\s*/, ''))}</li>`).join('')}
          ${r.source && r.source.url ? `<li><a href="${esc(r.source.url)}" target="_blank" rel="noopener">Open original recipe ↗</a></li>` : ''}
        </ul></details>` : ''}
      </div>
    </div>`;

    const shell = $view.querySelector('#recipeShell');
    const heroImg = $view.querySelector('#rHeroImg');
    if (TINT_CACHE[id]) applyTint(shell, TINT_CACHE[id]);
    resolveImage(r).then(url => {
      if (!document.body.contains(heroImg)) return;
      if (heroImg.src !== url) heroImg.src = url;
      delete heroImg.dataset.imgId;
      sampleDishTint(id, heroImg, shell);
    });
    wake.show();
    const det = $view.querySelector('details.notes');
    if (det) det.ontoggle = () => { notesOpen = det.open; };

    $view.querySelector('#rBack').onclick = () => { if (history.length > 1) history.back(); else location.hash = '#/'; };
    $view.querySelector('#rFav').onclick = () => {
      const on = favs.toggle(id);
      toast(on ? 'Added to favourites' : 'Removed from favourites');
      const y = scrollY; draw(); scrollTo(0, y);
    };
    $view.querySelector('#rCook').onclick = () => {
      recipeSection = 'method';
      draw();
      const ms = $view.querySelector('#methodSec');
      if (ms) ms.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    $view.querySelector('#rWeek').onclick = () => {
      if (week.has(id)) { week.remove(id); toast('Removed from this week'); }
      else { week.set(id, s); toast('Added to this week'); }
      const y = scrollY; draw(); scrollTo(0, y);
    };
    $view.querySelector('#rServeTile').onclick = () => {
      const cycle = [2, 3, 4, 6, 1];
      const idx = cycle.indexOf(s);
      s = idx >= 0 ? cycle[(idx + 1) % cycle.length] : 2;
      store.set('rs.' + id, s);
      const y = scrollY; draw(); scrollTo(0, y);
      toast(s + (s === 1 ? ' serving' : ' servings'));
    };

    $view.querySelectorAll('[data-rsec]').forEach(b => b.onclick = () => {
      recipeSection = b.dataset.rsec;
      const y = scrollY; draw(); scrollTo(0, y);
    });

    bindStepper($view, v => { s = v; store.set('rs.' + id, s); const y = scrollY; draw(); scrollTo(0, y); }, () => s);

    $view.querySelectorAll('[data-prep]').forEach(el => el.onclick = () => {
      const pid = el.dataset.prep;
      let p = store.get(prepKey, []);
      p = p.includes(pid) ? p.filter(x => x !== pid) : p.concat(pid);
      store.set(prepKey, p);
      const y = scrollY; draw(); scrollTo(0, y);
    });
    const rp = $view.querySelector('#resetPrep');
    if (rp) rp.onclick = () => { store.set(prepKey, []); const y = scrollY; draw(); scrollTo(0, y); };

    $view.querySelectorAll('.step').forEach(el => el.onclick = e => {
      if (e.target.closest('.timer')) return;
      const k = +el.dataset.k;
      let d = store.get(doneKey, []);
      d = d.includes(k) ? d.filter(x => x !== k) : d.concat(k);
      store.set(doneKey, d);
      const y = scrollY; draw(); scrollTo(0, y);
    });
    const rs = $view.querySelector('#resetSteps');
    if (rs) rs.onclick = () => { store.set(doneKey, []); const y = scrollY; draw(); scrollTo(0, y); };

    $view.querySelectorAll('[data-timer]').forEach(b => {
      const key = b.dataset.timer;
      if (timers[key]) { timers[key].el = b; tickTimer(key); }
      b.onclick = e => { e.stopPropagation(); toggleTimer(key, +b.dataset.sec, b, b.dataset.label); };
    });
  };
  draw();
  wake.on();
}

function fmtTime(sec) {
  sec = Math.max(0, Math.round(sec));
  const m = Math.floor(sec / 60), s = sec % 60;
  return m + ':' + String(s).padStart(2, '0');
}
function toggleTimer(key, sec, el, label) {
  const t = timers[key];
  if (t) {
    clearInterval(t.int); delete timers[key];
    if (el) { el.className = 'timer'; el.querySelector('span').textContent = fmtTime(sec); }
    updateFloatTimer();
    return;
  }
  timers[key] = { end: Date.now() + sec * 1000, el, sec, label: label || 'Timer', int: setInterval(() => tickTimer(key), 250) };
  unlockAudio();
  tickTimer(key);
}
function tickTimer(key) {
  const t = timers[key];
  if (!t) return;
  const left = (t.end - Date.now()) / 1000;
  if (t.el && document.body.contains(t.el)) {
    const span = t.el.querySelector('span');
    if (left <= 0) {
      t.el.className = 'timer finished'; span.textContent = 'Done – tap to reset';
    } else {
      t.el.className = 'timer running'; span.textContent = fmtTime(Math.ceil(left));
    }
  }
  if (left <= 0 && !t.rang) { t.rang = true; ring(); }
  updateFloatTimer();
}
function updateFloatTimer() {
  const keys = Object.keys(timers);
  if (!keys.length) { $floatTimer.hidden = true; $floatTimer.dataset.sig = ''; return; }
  // Show the timer closest to finishing (or already finished).
  keys.sort((a, b) => timers[a].end - timers[b].end);
  const key = keys[0], t = timers[key];
  const left = (t.end - Date.now()) / 1000;
  const finished = left <= 0;
  const clock = finished ? 'Done!' : fmtTime(Math.ceil(left));
  const sig = `${key}|${keys.length}|${finished ? 1 : 0}`;
  $floatTimer.hidden = false;
  if ($floatTimer.dataset.sig === sig) {
    const c = $floatTimer.querySelector('.ft-clock');
    if (c && c.textContent !== clock) c.textContent = clock;
    return;
  }
  $floatTimer.dataset.sig = sig;
  $floatTimer.className = 'float-timer' + (finished ? ' finished' : '');
  const extra = keys.length > 1 ? ` (+${keys.length - 1})` : '';
  $floatTimer.innerHTML = `<div class="ft-left">${icon.timer}<span>${esc(t.label + extra)}</span></div>
    <div class="ft-right">
      <span class="ft-clock">${clock}</span>
      <button class="ft-stop" id="ftStop">${finished ? 'Dismiss' : 'Stop'}</button>
    </div>`;
  $floatTimer.querySelector('#ftStop').onclick = () => toggleTimer(key, t.sec, t.el, t.label);
}
let audioCtx;
function unlockAudio() { try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume(); } catch (e) { /* ignore */ } }
function ring() {
  if (navigator.vibrate) navigator.vibrate([400, 200, 400, 200, 400]);
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime;
  for (let i = 0; i < 6; i++) {
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.frequency.value = 880; o.connect(g); g.connect(audioCtx.destination);
    g.gain.setValueAtTime(0.0001, t0 + i * 0.5);
    g.gain.exponentialRampToValueAtTime(0.4, t0 + i * 0.5 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.5 + 0.35);
    o.start(t0 + i * 0.5); o.stop(t0 + i * 0.5 + 0.4);
  }
}

/* ---------- wake lock ---------- */
const wake = {
  lock: null, want: false,
  async on() {
    this.want = true;
    if (!('wakeLock' in navigator)) return;
    try {
      if (!this.lock) {
        this.lock = await navigator.wakeLock.request('screen');
        this.lock.addEventListener('release', () => { this.lock = null; this.show(); });
      }
    } catch (e) { this.lock = null; }
    this.show();
  },
  off() { this.want = false; if (this.lock) { this.lock.release(); this.lock = null; } this.show(); },
  show() {
    const el = document.getElementById('awake');
    if (el) el.hidden = !(this.want && this.lock);
  },
};
document.addEventListener('click', () => { if (wake.want && !wake.lock) wake.on(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && wake.want) wake.on();
});

/* ---------- routing ---------- */
function setTab(tab, inRecipe) {
  document.body.classList.toggle('in-recipe', !!inRecipe);
  document.querySelectorAll('.tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === tab));
  updateFloatTimer();
}

function route() {
  if (!RECIPES.length && document.body.classList.contains('locked-app')) return;
  const h = location.hash.replace(/^#/, '') || '/';
  if (!h.startsWith('/r/')) wake.off();
  const sheet = document.getElementById('sheet');
  sheet.hidden = true; document.getElementById('sheetBackdrop').hidden = true;
  if (h.startsWith('/r/')) renderRecipe(decodeURIComponent(h.slice(3)));
  else if (h === '/week') renderWeek();
  else if (h === '/list') renderList();
  else if (h === '/all') renderAll();
  else renderPick();
  if (!h.startsWith('/r/') || !route.last || route.last !== h) window.scrollTo(0, 0);
  route.last = h;
}
window.addEventListener('hashchange', route);

/* ---------- vault (encrypted data) ---------- */
// The published files are AES-GCM encrypted; see tools/build.py for the format.
const b64 = { enc: u => btoa(String.fromCharCode(...new Uint8Array(u))), dec: s => Uint8Array.from(atob(s), c => c.charCodeAt(0)) };
async function deriveKey(pass, meta) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: b64.dec(meta.salt), iterations: meta.iter }, base, 256);
}
async function aesKey(raw) { return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']); }
async function openBin(key, buf) {
  const u = new Uint8Array(buf);
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, key, u.slice(12));
}
async function fetchBin(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error('fetch ' + path);
  return res.arrayBuffer();
}
// Decrypts the recipes with the saved key; throws 'nokey' or 'badkey' if it needs the passphrase.
async function loadVault() {
  const meta = await (await fetch('vault/meta.json', { cache: 'no-cache' })).json();
  const saved = store.get('key', null);
  if (!saved || saved.salt !== meta.salt) throw new Error('nokey');
  const key = await aesKey(b64.dec(saved.k));
  let data;
  try { data = JSON.parse(new TextDecoder().decode(await openBin(key, await fetchBin('vault/recipes.bin')))); }
  catch (e) { if (e.name === 'OperationError') throw new Error('badkey'); throw e; }
  // Keep key in memory and decrypt images lazily on demand (see resolveImage / hydrateImages).
  VAULT_KEY = key;
  for (const r of data.recipes) {
    r._encImage = r.image;
    r.image = IMG_URLS[r.id] || BLANK_IMG;
  }
  return data;
}
function showUnlock(wrong) {
  document.body.classList.add('locked-app');
  setTab(null, false);
  $view.innerHTML = `<div class="unlock-wrap"><form class="unlock" id="unlock">
      <div class="unlock-mark">${icon.key}</div>
      <h1>Recipes</h1>
      <p>Enter the password to open the recipes.</p>
      <input type="password" id="pw" autocomplete="current-password" placeholder="Password" required>
      ${wrong ? '<p class="err">Wrong password.</p>' : ''}
      <button class="btn block" type="submit">Open</button>
    </form></div>`;
  const pw = $view.querySelector('#pw');
  pw.focus();
  $view.querySelector('#unlock').onsubmit = async e => {
    e.preventDefault();
    const btn = $view.querySelector('button[type=submit]');
    btn.disabled = true; btn.textContent = 'Opening…';
    try {
      const meta = await (await fetch('vault/meta.json', { cache: 'no-cache' })).json();
      const raw = await deriveKey(pw.value, meta);
      store.set('key', { salt: meta.salt, k: b64.enc(raw) });
      boot();
    } catch (err) { showUnlock(true); }
  };
}

/* ---------- boot ---------- */
async function boot() {
  let data;
  try {
    data = await loadVault();
  } catch (e) {
    if (e.message === 'nokey') return showUnlock(false);
    if (e.message === 'badkey') { store.set('key', null); return showUnlock(true); }
    $view.innerHTML = '<div class="page"><p class="empty">Could not load recipes.</p></div>';
    return;
  }
  document.body.classList.remove('locked-app');
  RECIPES = data.recipes;
  BY_ID = Object.fromEntries(RECIPES.map(r => [r.id, r]));
  updateBadge();
  route();
}
boot();

if ('caches' in window) {
  caches.keys().then(ks => {
    const latest = ks.filter(k => k.startsWith('recipes-v')).sort().pop();
    if (latest) {
      LIVE_VERSION = latest.slice('recipes-'.length);
      if ((location.hash.replace(/^#/, '') || '/') === '/week') {
        const v = $view.querySelector('.status-ver');
        if (v) v.textContent = 'Build ' + LIVE_VERSION;
      }
    }
  }).catch(() => {});
}

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  // Check for a new version on open, whenever the app comes back to the front, and every 30 min.
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    SW_REG = reg;
    const check = () => reg.update().catch(() => {});
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    setInterval(check, 30 * 60 * 1000);
  }).catch(() => {}));
  // When a new version takes over, reload into it. Wait while a cooking timer is running.
  if (navigator.serviceWorker.controller) {
    let pending = false;
    const reloadWhenIdle = () => {
      if (Object.keys(timers).length) return setTimeout(reloadWhenIdle, 5000);
      location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!pending) { pending = true; reloadWhenIdle(); } });
  }
}
