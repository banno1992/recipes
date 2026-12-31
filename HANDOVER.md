# Handover for Claude — UI Redesign (2026-12-06)

Summary of the PWA UI upgrade shipped to `main` so future sessions know what changed and what stayed untouched.

## What was NOT changed
- **Vault & recipes (`vault/`):** Completely untouched. No passphrase was read or rotated, and `vault/meta.json`, `vault/recipes.bin`, and `vault/i/*.bin` are unchanged.
- **Build & import tooling (`tools/`):** Untouched. `sw.js` still uses the exact `const VERSION = '...';` and `const IMAGES = [...];` format expected by `tools/build.py`.
- **Firebase sync (`sync.js` & Firestore schema):** `sync.js` is untouched, and the `shared/home` Firestore document shape (`week`, `picks`, `locks`, `checks`, `history`, `pickSize`) is unchanged.
- **Core recipe/shopping math:** Quantity scaling, metric conversions, inline `{iN}` step token rendering, shopping list aggregation, WhatsApp plain-text sharing, Wake Lock, audio/vibration timer alarm, and SW auto-reload deferral while timers run are all preserved.

## Files modified
1. **`index.html`**
   - Removed the old sticky `.topbar` (`#back`, `#title`, `#awake`). Main screens now render per-screen editorial `.masthead` headers, and `#awake` lives inside the Recipe View's floating glass overlay bar (`.r-floatbar`).
   - Added `#floatTimer` (`.float-timer`) for the persistent floating live timer bar.
   - Wrapped `<nav class="tabs">` in `.dock-wrap` for the floating frosted-glass capsule bottom dock (labels shortened to `Pick`, `Week`, `Shop`, `All`).
   - Updated `<meta name="theme-color">` to `#f7f4ee` (locked to Light Mode).

2. **`manifest.json`**
   - Updated `background_color` and `theme_color` from `#fbf8f4` to `#f7f4ee` to match the Botanical Olive light canvas.

3. **`styles.css`**
   - Switched palette from orange/cream to **Botanical Olive (Light Mode locked, `color-scheme: light`)**:
     - `--bg: #f7f4ee`, `--surface: #ffffff`, `--surface-2: #ede8df`, `--accent: #2c5545`, `--accent-soft: #e4efe9`, `--ok: #2c6e49`.
     - Removed `@media (prefers-color-scheme: dark)` so the app stays bright warm-linen even on phones set to system dark mode.
   - Added `--font-editorial` (`Georgia, "Iowan Old Style", ...`) for mastheads, card titles, recipe titles, and section headings; sans-serif + `tabular-nums` for UI/quantities/timers.
   - Full-bleed `4:5` photographic `.tile` cards with bottom gradient scrim, frosted glass badges, and `.tile.wide` (`grid-column: 1 / -1; aspect-ratio: 16 / 10`) for odd-count spotlight picks.
   - Recipe cooking view styles (`.recipe-shell`, `.r-hero`, `.r-banner`, `.r-stats`, `.r-tiles`, `.r-sheet`, `.r-seg`, prep-checkable `.ings`, active `.step.active` highlight, tinted pill inline amounts `.step .tx b`, `.float-timer`).
   - Refreshed `.week-card` + `.bag-pill` toggle, `.meal-chip` with circular dish thumbnails, `.prog-track`/`.prog-fill` progress bars, floating `.tabs` glass dock, `.sheet` bottom sheet, and `.unlock` card.

4. **`app.js`**
   - **Custom pick count:** Replaced the 5/10 toggle with a `− N +` stepper (`1` to `min(20, RECIPES.length)`), changing `DEFAULT_PICK_SIZE` from `5` to `6`. Still reads/writes `pickSize` in `localStorage` and syncs via `sync.replace({ pickSize })`.
   - **Smart odd-count Picker grid:** When `picks.length > 1 && picks.length % 2 === 1`, the first tile gets `.wide` (`16:10` spotlight) so there is never an orphan grid slot.
   - **Adaptive dish tint (`sampleDishTint` / `applyTint`):** Samples the lower half of each decrypted `blob:` hero image on a `24×24` offscreen `<canvas>`, clamps luminance into a rich dark velvet tone for guaranteed white-text contrast, caches per recipe ID in `TINT_CACHE`, and sets `--tint-r/g/b`, `--tint-base`, and `--tint-deep` on `#recipeShell` (fallback `#2c483a` / `#1c2f26`).
   - **Recipe View upgrades:**
     - Floating frosted Back (`#rBack`) & Wake Lock (`#awake`) buttons over the hero.
     - 3-column metadata strip + 3 frosted quick-action tiles (`Cook mode`, `Add week`/`In week`, quick `Servings` cycle `[2, 3, 4, 6, 1]`).
     - Segmented `All | Ingredients | Method` view switcher (`recipeSection`, in-memory).
     - Tap-to-tick prep ingredients persisted per-phone under `rx.prep.<id>` (alongside `rx.done.<id>`).
     - Cooking progress bar + `"Up next"` active highlight on the first uncompleted step.
     - Optional `Open original recipe ↗` link inside `Notes` when `r.source.url` is present.
     - Persistent floating live timer bar (`updateFloatTimer`) showing the soonest-finishing active timer across scrolls/tabs without rebuilding DOM on every 250ms tick.
   - **This week & Shopping:**
     - `This week` shows total meals/portions/on-list summary and replaces the plain checkbox with a `.bag-pill` toggle (`week.setSkip` unchanged).
     - `Shopping` adds a live ticked progress badge + bar and circular dish thumbnails inside each meal toggle chip.
   - **All recipes:** Added a quick clear (`#qClr`) button inside the search input.
   - **Routing:** Replaced `setHeader()` with `setTab(tab, inRecipe)`, which toggles `body.in-recipe` (hiding the floating dock and adjusting toast/timer bottom offsets).

5. **`sw.js`**
   - Bumped `VERSION` to `'v20261231-161000'` so phones fetch the updated shell and new Botanical Olive icons immediately.
   - Changed `install` image precaching from an unbounded `Promise.all` to **batches of 8** with per-image error handling so a single flaky mobile fetch can never abort an app shell update (any missed image falls back to runtime cache-first).

6. **Performance, reliability & UX features (2026-12-06 / 2026-12-31)**
   - **iOS install polish & dismissible sync bar (`index.html`, `app.js`, `styles.css`):** Pointed `apple-touch-icon` to full-bleed `icons/icon-maskable-512.png` (avoids black corners on iPhone) and added `apple-mobile-web-app-*` standalone meta tags. Added an `×` dismiss button on the signed-out sync prompt (saved per-phone as `rx.hideSyncBar`) with a fallback `Sign in` link in the `This week` status footer; signed-in phones are unaffected.
   - **Custom shopping items (`extras`, synced via Firestore):** Added `+ Add item` bar at the top of `Shop` (usable even with 0 meals planned). Items appear in an `Extras` group at the top, auto-sink into `In basket (N)` when ticked (under `checks['extra|' + id]`), have a quick `×` delete button, and appear under `EXTRAS` in WhatsApp share text.
   - **Manual meals on `This week` (`customMeals`, synced via Firestore):** Added `+ Add your own meal` inline form on `This week` for ad-hoc meals not in the vault (name, servings stepper, plus optional comma-separated shopping items that auto-add to `extras`). Displayed chronologically alongside recipe meals with a plate monogram badge, counted in the `Week` dock badge and WhatsApp share `Meals:` line, and cleared on `Clear the week`.
   - **Favourites (`favs`, synced via Firestore) & Last-picked hints:** Star button added to both the Recipe View floating bar (`#rFav`) and Picker Bottom Sheet (`#sFav`); golden `★` badge shown on tiles; `★ Favourites` filter chip added to both Picker and `All` (auto-hidden when 0 favourites). Pick cards show `fmtAgo(history[id])` (e.g. `5 wks ago`, `Not tried yet`) and Recipe View subtitle notes when last picked.
   - **Subtle Sync / Offline / Version status footer (`This week`):** Shows live green/amber/muted dot (`Synced · <Name>`, `Offline · saved on phone`, `Local only`), active build version auto-detected from `caches.keys()` (`recipes-v*`, so future `tools/build.py` bumps reflect automatically), `Sign out`, and a manual `Check for update` button (`SW_REG.update()`).
   - **Picker filters (`app.js`, `styles.css`):** Added multi-select horizontal filter chips (`PICK_FILTERS`: `★ Favourites`, `Pasta`, `Rice`, `Potato`, `Noodles`, `Wraps & Bread`, `≤ 30 min`, `Curry`, `Chicken`, `Beef`, `Pork`, `Fish`, `Veggie`) matching across cached `recipeHay(r)` (`title`, `subtitle`, `tags`, `ingredients`). Filter state is local per phone (`pickFilters`), preserves locked meals when switching filters or rerolling, prioritizes unseen matching dishes on reroll, and hides any chip with 0 matches in the vault.
   - **Lazy on-demand image decryption (`app.js`):** `loadVault()` now keeps `VAULT_KEY` (`CryptoKey`) in memory and stores each recipe's encrypted path on `r._encImage` instead of decrypting all ~151 images at boot. Visible cards decrypt immediately (`data-eager="1"`) via `resolveImage()` / `hydrateImages()`, and `All` tiles decrypt via `IntersectionObserver` (`rootMargin: '280px 0px'`).
   - **Auto-sinking Shopping items (`app.js`, `styles.css`):** Ticked items briefly confirm in place (220ms) then sink into a collapsible `<details class="basket-done">` (`In basket (N)`) at the bottom so remaining aisle items stay at the top (finished aisles hide automatically; `"✓ Everything's in the basket"` appears when all items are ticked).
   - **Botanical Olive app icons (`tools/make_icons.py`, `icons/*.png`):** Updated icon colors to `#2c5545` / `#f7f4ee` and regenerated `icon-192.png`, `icon-512.png`, and `icon-maskable-512.png`.
   - **Orphaned `locks` & picker min bound (`app.js`):** `week.clear()` now also clears `locks` locally and in Firestore (`locks: {}`). Picker `−` stepper disables at `Math.max(1, locks.length)` so the displayed count never disagrees with locked meals.
   - **Week timestamp safety (`app.js`):** `sync.apply()` preserves `t` on local `week` entries and `week.set()` always writes `{ servings, t }` so concurrent edits never drop ordering timestamps.
   - **Shopping list merge fixes (`app.js`):** `buildList()` now prefers non-cupboard when the same canonical ingredient appears as both cupboard and non-cupboard (`it.cupboard = it.cupboard && !!ing.cupboard`), and aggregates `q.metric` equivalents (e.g. `2 tins (800g)`) in both UI and WhatsApp `shareList()`.
   - **Recipe notes state (`app.js`):** `<details class="notes">` stays open across step/prep redraws.
   - **Tooling polish (`tools/build.py`, `tools/bundle.py`):** `build.py` strips/lowercases ingredient names before alias lookup; `bundle.py` treats `transcripts/<id>.md` as optional so `home` recipes without card transcripts pack/unpack cleanly.

## Things to keep in mind for future edits
- `tools/build.py` will naturally overwrite `VERSION` and `IMAGES` in `sw.js` on the next PC build — no special handling needed, and `LIVE_VERSION` reads the active `recipes-v*` cache name dynamically.
- **New shared Firestore fields** in `shared/home` (additive, backwards-compatible, handled through `sync.localState()` / `sync.apply()` with zero changes to `sync.js`): `customMeals` (`{id: {title, servings, t}}`), `extras` (`{id: {name, t}}`), `favs` (`{id: true}`).
- **New per-phone `localStorage` key:** `rx.prep.<recipeId>` (array of ingredient IDs). Not synced to Firestore.
- Because images are now lazy-decrypted, new UI views rendering recipe photos should use `imgAttrs(r, eager)` and call `hydrateImages(container)` (instead of reading `r.image` directly before decryption).
- Because `.topbar` was removed, `#awake` only exists in the DOM while `#/r/<id>` is mounted; `wake.show()` null-checks `document.getElementById('awake')` and is called after every recipe redraw.
