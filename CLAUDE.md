# Recipe App — Build Spec

A personal offline web app (PWA) holding ~50–100 favourite meal-kit recipes (Gousto, HelloFresh etc.), rewritten into one consistent format. Used by two people on Android phones. Static site on GitHub Pages; the two phones share their picks and shopping list through Firebase (see Sync).

Core jobs:
1. Remind us of recipes we like but have forgotten (random meal picker).
2. Turn a week's picks into one combined shopping list with amounts.
3. Be easy to cook from (inline amounts, serving scaling, screen stays awake).

## Working style

- Solve problems yourself where a sensible person would. Only flag what genuinely needs a human decision.
- Don't make up or change recipe content beyond formatting, except for the substitutions, fixes and estimated gaps allowed below, and any change the human asks for. Record every one of those.

### Standing rules for new recipes

The human set these on 2026-12-31. They apply whenever they send a recipe (link, social media post, photo or text), on the PC or in a cloud session.
- **Always add it and publish it** to the live app without checking first. This covers recipes and their photos, not changes to the app, the tools or this guide. The sync, build and leak checks below still apply.
- **Video and caption disagree:** use the caption, and mention the difference in the recipe's `notes`.
- **Missing amounts, times or other details:** compare similar recipes online and fill the gap with a best guess. Don't leave it blank or ask. Mark it as estimated (see "Gaps" under Rewriting rules) and tell the human what was guessed.
- **Changes written next to the link**, such as "with chicken" or "serves 2": apply them and record them in `notes`.
- **Photo:** the human always generates it themselves. Every time, reply with a ready-to-paste Gemini prompt in a code block that matches the finished recipe. Publish with the original photo in the meantime, then swap theirs in when they send it.
  - The prompt asks for: a realistic photo from directly overhead; the dish as this recipe makes it, showing only its own visible ingredients; a plain wooden table; soft daylight; square 1:1 with the whole dish inside the middle 60% (the app crops to 4:5 and 16:10); no extra garnish, hands, steam, text or logos.
  - To swap: resize to 800px, overwrite `images/<id>.jpg`, update the recipe's "Photo:" note if it has one, then build and publish.
- Plain, no-fluff UI copy. No blog-style text anywhere.

## Folder structure

```
recipe-app/
  CLAUDE.md
  inbox/          # raw photos dropped here (gitignored)
  archive/        # raw photos moved here after processing (gitignored)
  transcripts/    # verbatim text of each card, one .md per recipe (gitignored)
  recipes/        # one JSON per recipe — the source of truth
  images/         # cropped, resized hero image per recipe
  data/recipes.json   # built from recipes/*.json by tools/build.py
  tools/          # build.py, validate.py, crop/resize helpers
  index.html, app.js, styles.css, manifest.json, sw.js
  REVIEW.md       # flags for the human after each batch
```

Raw photos and transcripts must never be committed. GitHub Pages publishes the whole repo.

### Privacy (password lock)

The site is public but its content is encrypted. `tools/build.py` encrypts all recipe data and images with AES-GCM, using a key derived from the passphrase in `.passphrase`. That file is gitignored and the human writes it. Never read it, print it or ask for it. A cloud session gets the same passphrase from the `RX_PASSPHRASE` environment variable, which the human sets in the cloud environment's settings; never print that either (no bare `env`/`printenv`/`set`, no `echo`), and only test whether it is set. The output goes to `vault/` (recipes.bin, i/<hash>.bin, meta.json). The app asks for the password once per phone and decrypts in the browser.

- **Only `vault/` and the app shell are committed.** `recipes/`, `images/`, `data/`, `transcripts/`, `work/` and `REVIEW.md` are gitignored and are never pushed. Never commit plaintext recipe content or photos.
- **Two places can publish** (the PC and cloud sessions), and the published `vault/` on `main` is the shared copy. On either one, before changing or building anything: pull `main`, then run `python tools/unvault.py`.
  - It applies additions, edits and deliberate removals made elsewhere, and keeps recipes and edits made here that aren't published yet.
  - If the same recipe or image changed on both sides it stops and lists them. Ask the human which version to keep, then use `--prefer local` or `--prefer published`.
  - Anything it replaces or removes is copied to `work/replaced/` first. `data/sync.json` records the last sync; don't edit or delete it.
- **`build.py` stops without changing anything** if this copy hasn't synced with the current vault, the passphrase doesn't open the vault, or a published recipe is missing here. Work out why; don't reach for a flag to get past it.
- **Deleting a recipe:** `python tools/build.py --remove <id>`, only when the human asked. The other copy removes it on its next sync. Put `[allow-shrink]` in the commit message. (`--allow-shrink` on build.py drops every missing recipe at once.)
- **Leak check:** `tools/check_safe.py` runs before every push (`tools/hooks/pre-push`, which unvault.py turns on) and on GitHub (`.github/workflows/safety.yml`). It fails if private files are tracked or in the pushed history, a vault file isn't encrypted, the salt changed without `[rotate-key]` in a commit message, or images dropped without `[allow-shrink]`. Never push with `--no-verify`. If it fails on GitHub, the content is already public: tell the human straight away.
- **Recovery:** on a new machine, clone the repo, write `.passphrase`, then run `python tools/unvault.py`. That rebuilds `recipes/` and `images/`.
- **Changing the password:** sync first with the old one, then edit `.passphrase` and run `build.py --rotate-key` and put `[rotate-key]` in the commit message. Ask the human to update `RX_PASSPHRASE` in the cloud environment too. It makes a new key, and both phones will need the new password.
- **Testing locally:** don't build this repo with a test passphrase. Test the tools on a dummy collection in a temp folder. To test locally, ask the human to unlock the preview themselves, or just check that `data/recipes.json` is correct.

## Photo intake

- The photos come from a Pixel phone via a Google Photos download, as JPEGs (convert HEIC/other formats if any appear). Each card is shot front first, then back, in sequence.
- Order the photos by EXIF DateTimeOriginal, falling back to the filename. Pair them consecutively as (front, back).
- Verify each pair by content. The front has the title, hero photo and ingredients. The back has the method, usually with the title repeated. If a pair doesn't match (a missing shot, a duplicate, a single-sided card), fix it if the fix is obvious, otherwise flag it in REVIEW.md. A missing shot is not a gap to guess: ask for the photo.
- Hero image: find the dish photo on the front and crop it with Pillow. Resize to 800px on the long edge and save as JPEG at quality 80 or WebP in `images/<id>.jpg`. Straighten or perspective-correct only if it's easy. Otherwise a clean crop is fine.

## Processing pipeline (per recipe)

1. **Transcribe** verbatim into `transcripts/<id>.md`, including both serving columns if present.
2. **Structure** the transcript into `recipes/<id>.json` using the schema below.
3. **Validate** with `tools/validate.py`:
   - every `{ref}` in a step exists in the ingredients;
   - every non-staple ingredient is used in at least one step (warn only);
   - every ingredient has a quantity, or is marked `to_taste`/staple;
   - every non-metric quantity has a metric equivalent;
   - the image file exists.
4. **Review** (orchestrator): check the JSON against the photos and resolve what can be resolved. Add anything that remains to REVIEW.md.

### Agents

- The main session (Opus) owns the schema, the pairing, the validation and the review.
- Spawn subagents using the **Sonnet** model for steps 1–2 and the hero crop, in batches of about 5 recipes each, all launched in parallel. Each agent's whole instruction is `tools/AGENT_BRIEF.md` plus its list of inputs. Keep that brief up to date when conventions change.
- After all batches finish:
  - run validate.py;
  - review the agents' reports and a contact sheet of the new hero images;
  - fix or flag anything wrong;
  - add new aliases to tools/ingredients.json;
  - update REVIEW.md;
  - move the photos from inbox/ to archive/.

### Card photo intake (tools)

1. `python tools/prep_photos.py sheets` orders inbox/ by EXIF time and writes numbered contact sheets to `work/sheets/`. Look at them to confirm the front/back pairs, spot duplicate shots, and choose each photo's rotation. PIL rotates counter-clockwise; the sheets show raw pixels.
2. Write `work/plan.json` as `[{"id":"card-NNN","front":N,"back":N+1,"rot_front":-90,"rot_back":90}, ...]`. Then run `python tools/prep_photos.py upright work/plan.json`, which writes `work/card-NNN/` with upright fronts and backs plus their halves.
3. Give the card folders to Sonnet agents in fives.
- The second batch (Nov 2026) had 134 photos. They were mostly portrait HelloFresh (front −90, back +90), but some were landscape: some shot upright (0), some upside down (180). Gousto fronts were +90 and Gousto backs either +90 or 0. The front and back of the same card can differ: for some landscape cards the front was upside down but the back was upright. Check each photo on the sheets rather than assuming.

### Importing from HelloFresh online

On request ("import 20 more chicken recipes", etc.):
1. Run `python tools/hf_pick.py --n 20 [--match "chicken|beef"] [--min-ratings 250]`. It reads HelloFresh UK category pages and ranks the recipes by average rating, requiring at least that many ratings. It skips anything already in recipes/ (by URL or title) and writes `work/hf_picks.json`. Show the human the list if they asked for a specific selection.
2. Spawn Sonnet agents in batches of 5 URLs, using `tools/AGENT_BRIEF.md` ("Web inputs"). They read only the page's schema.org Recipe JSON-LD and download the main image.
3. Review, validate, build and deploy as for cards. Web recipes have `source.type: "web"` and keep the URL so the original can be opened.
- "Mince" means beef or pork mince. Meat-free and sausage meatballs are excluded by default.
- Fetch politely: one page at a time per agent, and no crawling beyond the listed recipes.
- `--match` is tested against the title plus the "with …" headline, because sides like rice are often only in the headline. `--pages` adds category slugs (e.g. `pasta-recipes,thai-recipes`); `rice-recipes` and `chicken-pasta-recipes` don't carry listings.

### Adding recipes in a cloud session (from the phone, PC off)

Needs `RX_PASSPHRASE`. Check with `[ -n "$RX_PASSPHRASE" ] && echo set`. If it isn't set, tell the human to add it in the cloud environment's settings and start a new thread (running sessions don't pick it up). Never take the passphrase in chat.
1. Start from the latest `main`, then `python3 tools/unvault.py`. This restores every recipe, so duplicates can be checked and existing recipes edited.
2. Add or edit the recipe as usual (card photo, URL or home recipe). Resize the hero image to 800px. Run `validate.py`, then `build.py`.
3. Check `git status` before committing. It should show only `vault/`, `sw.js` and any intended tool changes. Commit, run `python3 tools/check_safe.py`, push the session's branch and open a PR. Neither the commit message nor the PR may contain recipe content or photos.
4. Merging the PR publishes it. If it contains only recipes and their photos, merge it yourself once the checks pass, without asking (see the standing rules). If it also changes the app, the tools or this guide, give the human the link and let them decide.
5. If another publish landed first, the encrypted files conflict and can't be merged by hand. Keep your new recipe files, reset the branch to the latest `main` (this leaves the gitignored recipe files alone), run `unvault.py`, then build again.
- The cloud environment "recipes" allows www.hellofresh.co.uk and img.hellofresh.com. Other sites must be added to its allowed hosts first.
- Transcripts and REVIEW.md aren't in the vault. In a cloud session, put the FYIs (substitutions, estimates) and the image prompt in the reply instead.
- **Fallback without the passphrase:** `python3 tools/bundle.py pack <name> <ids…>` writes an encrypted `incoming/<name>.bin` and prints a one-time key for the human. On the PC, `bundle.py unpack` it after syncing, then build, delete the .bin and deploy.

### Pilot first

Before any bulk run, process only the pilot cards in inbox/ (a handful across different brands). Build the app far enough to show them. Then stop and ask the human to review. Update this spec with anything learned, and only then run the rest.

## Rewriting rules

- **Inline amounts:** steps reference ingredients by id, e.g. `"Add {i3} and stir"`. The app renders this as "Add 200g plain flour and stir". If a step uses only part of an ingredient, use `{i3:half}` or write the amount explicitly in a `{i3:100g}` form, and the renderer scales it.
- **Units:** keep the original measurement and add a metric equivalent if the original isn't metric.
  - Solids go to g, liquids to ml.
  - Leave tsp and tbsp as they are.
  - Countable items stay as counts ("1 red onion"). Add a gram weight if the card gives one.
  - Packs keep their stated weight, e.g. "1 pack chicken thighs (280g)".
  - Use standard conversions. Mark estimates with `"estimated": true`.
- **Branded sachets and pastes** ("Gousto spice blend", "stock paste sachet", "Bengali curry paste") get swapped for a logical real-world equivalent you can buy at a UK supermarket. Do this without asking. Examples: a stock paste sachet becomes "1 chicken stock pot"; a spice blend becomes "1 tsp ground cumin, ½ tsp smoked paprika" based on the dish and what the card says the blend contains. Store the original text in `original` and set `substitution: true`. List every substitution in REVIEW.md as an FYI, not as a question.
- **Staples:** oil, salt, pepper and water are `staple: true`. They show in the recipe but never in the shopping list.
- **Cupboard items** such as sugar, soy sauce, flour, butter and honey (often listed as "from your cupboard") are `cupboard: true`. They go in a "Check the cupboard" section of the shopping list.
- **Fixes:** fill a genuinely missing detail (oven temp, missing amount) from the card itself where it is unambiguous there, and record it in `notes` with `fixed: true`.
- **Gaps:** if the source doesn't settle a missing amount, time or other detail, compare a few similar recipes online and use a best guess. Set `"estimated": true` on the ingredient if it's an amount. Always add a note, e.g. `{"text":"Estimated: simmer for 20 minutes (not given in the original)","fixed":false}`. List every guess in REVIEW.md and in the reply, as an FYI, not as a question.
- **Steps:** keep the card's wording and order. You may split a long step or tidy the grammar. Add `timer_seconds` where a step has an explicit time.

## Schema (`recipes/<id>.json`)

```json
{
  "id": "chicken-katsu-curry",
  "title": "Chicken Katsu Curry",
  "source": { "type": "card", "brand": "Gousto", "url": null },
  "image": "images/chicken-katsu-curry.jpg",
  "time_minutes": 35,
  "tags": ["chicken", "curry"],
  "servings": { "base": 2, "available": [2, 4] },
  "ingredients": [
    {
      "id": "i1",
      "name": "chicken thigh",
      "display": "chicken thigh fillets",
      "qty": {
        "2": { "amount": 280, "unit": "g" },
        "4": { "amount": 560, "unit": "g" }
      },
      "original": "1 pack chicken thighs (280g)",
      "category": "meat-fish",
      "staple": false,
      "cupboard": false,
      "substitution": false,
      "estimated": false,
      "optional": false
    }
  ],
  "steps": [
    { "n": 1, "text": "Slice {i1} into strips.", "timer_seconds": null }
  ],
  "notes": [{ "text": "...", "fixed": false }]
}
```

- `name` is the canonical shopping name: lowercase, singular, with no prep words ("red onion", not "red onions, finely diced"). Consistent canonical names are what make the shopping list aggregation, and the future Ocado ordering, work. Keep a `tools/ingredients.json` alias map, e.g. "spring onions" → "spring onion" and "scallion" → "spring onion".
- `category` is one of: `fruit-veg`, `meat-fish`, `dairy-eggs`, `bakery`, `cupboard`, `herbs-spices`, `frozen`, `other`.
- Scaling: use the matching serving column if there is one. Otherwise scale linearly from the nearest available column. Round sensibly: whole counts for countable items, and 5g/5ml steps for weights.

### Conventions settled in the pilot

- **Photos** arrive sideways (Pixel EXIF orientation is 1, but the cards are shot landscape). Rotate them upright before transcribing and split them into left/right halves so the small text is readable. HelloFresh fronts rotate −90° and backs +90°. Both Gousto sides rotate +90°.
- **Gousto** puts the ingredient quantities on the front ("for 2 [double for 4]"), so `available` is `[2, 4]`. Gousto steps have no headings, so `title` is `null`. HelloFresh has a 2P/3P/4P table on the back.
- **Extra fields:** `subtitle` (the card's "with …" line), `steps[].title`, and `ingredients[].to_taste`.
- **Step tokens:** `{iN}` gives the full amount and name. `{iN:half}`, `{iN:third}` and `{iN:quarter}` give a fraction of the amount. `{iN:rest}` gives "the remaining X". `{iN:name}` gives the name only. `{iN:100g}` gives an explicit amount scaled from base servings.
- **Units:** countable items use `unit: ""` with a singular `display`, and the app pluralises it. Bunches use `"bunch"`. A non-metric unit carries `metric: {amount, unit}`.
- **Staples** have `qty: null`, unless the card prints an amount (water for orzo or couscous, olive oil for a dressing). Then they keep the qty, show in the ingredient list, and still stay off the shopping list.
- **Fresh herbs** go in `fruit-veg`. `herbs-spices` is for dried spices and seeds.
- **Standard swaps** (all `estimated: true`):
  - Soy sauce sachet → 1 tbsp soy sauce
  - Ketjap manis sachet → 1½ tbsp ketjap manis
  - Honey sachet → 1 tsp honey
  - Easy Ginger sachet → 2 tsp ginger paste
  - Chicken stock powder sachet → ½ chicken stock pot
  - Harissa sachet → 1 tbsp harissa paste
  - Turmeric sachet → 2 tsp ground turmeric
- **Batches:** run `tools/build.py` after every change. It applies `tools/ingredients.json` aliases, writes `data/recipes.json`, and bumps the `sw.js` cache version and image list.
- **Local preview:** `python -m http.server 8765` from the repo root (`.claude/launch.json`).

## App

Plain HTML/CSS/JS with no framework and no build step beyond `tools/build.py`, which writes `data/recipes.json`. Mobile-first, fully offline, Botanical Olive editorial theme locked to Light Mode (`#f7f4ee` / `#2c5545`, `color-scheme: light`, Georgia/system serif display headings, floating frosted-glass capsule dock). See `HANDOVER.md` for full UI redesign notes from 2026-12-06.

- **Picker (home):** shows a custom number of random full-bleed `4:5` photo tiles (stepper in masthead, 1–20, default **6**). Odd counts (>1) automatically promote the 1st tile to a full-width `16:10` spotlight card so there is no orphan slot.
  - Multi-select filter strip (`★ Favourites`, `Pasta`, `Rice`, `Potato`, `Noodles`, `Wraps & Bread`, `≤ 30 min`, `Curry`, `Chicken`, `Beef`, `Pork`, `Fish`, `Veggie`) matches across `tags`, `title`, `subtitle`, and `ingredients` (hiding any chip with 0 recipes). Toggling filters or hitting Reroll keeps locked meals intact while filling unlocked slots from the matching pool.
  - Shows a subtle "last picked" cue (`5 wks ago`, `Not tried yet`) on tiles and a golden star badge on favourited dishes.
  - Tap the frosted lock on a tile to keep it, and Reroll to replace the unlocked ones.
  - Tap a tile to open the bottom sheet, star/unstar it, add it to "This week", and set its servings.
  - Weight the random draw towards recipes not picked recently. Keep the pick history (shared between phones, see Sync), since the main goal is surfacing forgotten favourites.
- **This week:** elevated meal cards with thumbnails, inline serving steppers, and a tactile shopping-bag toggle (`In list` / `Skipped`) to leave a meal's ingredients off the shopping list while keeping the meal in the week, plus an **"Add your own meal"** form for ad-hoc meals not in the vault (with optional comma-separated shopping items that auto-add to `Extras`), an "Open shopping list" button, and a subtle Sync/Offline/Build version status footer with manual "Check for update".
- **Shopping list:** combines all chosen meals plus custom non-recipe **Extras** (`+ Add item` bar at the top; works even with 0 meals planned).
  - Starts with a ticked-item progress badge/bar and photo-badged meal chips that toggle each meal on/off the list (left-off meals are struck through).
  - Merge items by canonical `name`, converting g↔kg and ml↔l. Keep counts separate from weights.
  - Group by category in supermarket order (`Extras` at top, then aisles).
  - Leave staples out. Put cupboard items in a separate "Check the cupboard" section.
  - Make each item a tickable checkbox; ticks are shared between phones. Ticked items automatically sink into a collapsible "In basket (N)" section at the bottom so remaining aisle items stay at the top.
  - Add a Share button using the Web Share API with plain text, so it works on WhatsApp.
- **All recipes:** a searchable full-bleed photo grid (with clear button) and `★ Favourites`/brand/tag filter chips. Search ranks title matches first (exact, starts with, phrase, all words), then subtitle and tags, then ingredients, under an "Other matches" heading. It ignores plurals, accents and punctuation.
- **Recipe view:** full-bleed hero image with floating frosted Back button, Wake Lock (`Screen on`) pill, and Favourite (`★`) toggle, dissolving into an adaptive dish-sampled dark backdrop (`sampleDishTint` via local `<canvas>`), hairline stats strip, and 3 frosted quick-action tiles (`Cook mode`, `Add week`/`In week`, `Servings`). Below sits a rounded cooking sheet with an `All | Ingredients | Method` switcher, servings stepper, tap-to-tick prep ingredients, progress bar, active "Up next" step highlight, pill-highlighted inline scaled amounts, and timers that also dock into a persistent floating live timer bar (`#floatTimer`) across scrolls and tabs.
  - The screen stays awake while it's open, using the Wake Lock API. Re-acquire the lock on `visibilitychange` and show the floating indicator.
  - Tap a step to mark it done, and tap a timer to start it.
- **PWA:** `manifest.json` and `sw.js` cache the app, the data and the images, so the whole app works offline after the first load. Installable to the Android home screen. Bump `VERSION` in `sw.js` on every deploy.
  - The app checks for a new version on open, whenever it comes back to the front, and every 30 minutes. When one installs, the page reloads into it, but not while a cooking timer is running. The install fetches app files past the HTTP cache and reuses already-cached images.

## Sync

Both phones share one Firestore document (`shared/home`) in the Firebase project `recipes-6a608` (Spark free plan, europe-west2). `sync.js` holds the Firebase config and talks to Firestore; `app.js` keeps localStorage as its working copy and pushes each change through `sync.merge()`/`sync.replace()`.

- **Shared:** `week` (`{id: {servings, t, skip?}}`, ordered by `t`; `skip: true` = left off the shopping list), `customMeals` (`{id: {title, servings, t}}`), `extras` (`{id: {name, t}}`), `favs` (`{id: true}`), `picks`, `locks` (`{id: true}`), `checks` (`{key: true}`), `history` (`{id: ms}`), `pickSize` (number 1–20, default 6).
- **Per phone:** the vault key, default servings, per-recipe servings (`rs.*`), ticked steps (`done.*`), and prep-ticked ingredients (`prep.*`).
- **Merging:** item-level. Locks, ticks, week items and history merge key by key; `picks` and whole-field clears replace the field. The last write to the same item wins.
- **Sign-in:** Google, once per phone (popup, redirect fallback). Signing in is optional; signed out, the app works locally as before.
- **First sign-in:** if the shared doc doesn't exist yet the phone uploads its local state; otherwise the shared state replaces the phone's, except that newer local pick history is merged in. The phone waits for the server before deciding, so an empty offline cache can't overwrite the shared state.
- **Offline:** Firestore's persistent cache queues writes and sends them when back online. The service worker caches the Firebase SDK files from gstatic.
- **Access:** Firestore security rules allow `shared/home` only for verified Google accounts in an email allow-list. Everything else is denied. Edit the list in the Firebase console → Firestore → Rules. Recipe content and photos never go to Firebase; they stay in the encrypted vault.
- The Firebase web config in `sync.js` is public by design. Authorized domains for sign-in: `localhost`, `banno1992.github.io`.

## Hosting

- Use a public GitHub repo with GitHub Pages serving from the root of `main`.
- The human is new to git. Do the git and `gh` work for them, explaining only what they must do themselves (e.g. `gh auth login` in the browser).
- Deploying means: pull `main`, `unvault.py`, validate, build, commit, push. Then give them the live URL.
- Git and gh live in `C:\Program Files\Git\cmd` and `C:\Program Files\GitHub CLI`, which aren't on the tool shell's PATH, so add them to `$env:Path` in each call. Write commit messages to a file without a BOM and use `git commit -F`.

### Home recipes (written from scratch)

The human can list dishes they cook without a recipe and ask for them to be written. This is the only case where a whole recipe is made up; anything else follows its source.
- Agents follow "Home inputs" in `tools/AGENT_BRIEF.md`.
- They use `source.type: "home"` and brand "Home", and the recipe's first note says it was written by Claude as a starting point.
- Photos: the human generates them from the prompt you give (see the standing rules). There is no original photo, so publish with a `tools/title_tile.py` stand-in. When theirs arrives, swap it in and add a note `{"text":"Photo: generated with Gemini","fixed":false}`. Existing Wikimedia photos (credited in the notes) can stay.
- A recipe the human says exists somewhere (a note, a PDF) is never written from scratch. Ask for it, or transcribe the source.

### Cleaning up card hero photos (Gemini)

Card hero photos are often washed out. The human chose to regenerate them with Nano Banana in the Gemini web app (their Google AI Pro plan, not the API), a few per day as their usage allows. Only `source.type: "card"` images are in the queue.
- `python tools/gemini_thumbs.py next N` lists the next images, most washed out first. In Claude in Chrome, open a new Gemini chat for each one, pick the image model, upload the image with the text of `tools/gemini_prompt.txt`, and download the result.
- Browser details:
  - Choose "Create image" from the + menu.
  - Gemini only creates its file input when Upload is clicked, and that opens a native picker. First patch `HTMLInputElement.prototype.click` in the page so file inputs are caught instead of opened, then click "Upload files" and use `file_upload` on the caught input.
  - The download icon on the result saves `Downloads/Gemini_Generated_Image_*.jfif`, a JPEG at about 2300px. Move it to `work/gemini/in/<id>.jpg`.
  - The human approved these downloads on 2026-11-24.
- Compare the result to the original before accepting. Reject it if any food, garnish or plate has changed. Then run `gemini_thumbs.py accept <id> <file>` or `reject <id> <why>`. Accepting backs up the original to `images/originals/` and centre-crops the result to the original's size.
- After each day's batch, run `gemini_thumbs.py sheet` and show the human, then build and deploy.
- `revert <id>` restores an original. `status` shows progress. The state is in `work/gemini/state.json`.

## Adding recipes later

The standing rules for new recipes (under Working style) apply to all of these.

- **Photo:** drop it in inbox/ and run the same pipeline.
- **URL:** fetch the page and prefer its embedded schema.org `Recipe` JSON-LD. Take only the title, ingredients, method, servings, time and main image, and ignore all blog content. Apply the same rewriting rules and schema, with `source.type: "web"` and the URL.
- **Social media post:** take the recipe from the caption, and check the video against it. Use `source.type: "web"` and the post's URL.

## Future (do not build yet)

Ocado ordering. The workflow would be: generate the shopping list, the human approves it, then Claude adds the items to the Ocado basket in a browser. Nothing is ever checked out without approval. Keep the canonical names clean so this stays possible.
