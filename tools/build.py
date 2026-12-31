"""Build the app's encrypted data from recipes/*.json and images/, apply the
ingredient alias map, and bump the service worker cache version.

Usage: python tools/build.py [--remove <id> ...] [--new-password]

Recipes can be published from the PC or from a cloud session, so the build stops
if vault/ has changed since this copy last built or synced (run tools/unvault.py),
if a published recipe is missing here (--remove <id> to delete it on purpose), or
if the passphrase doesn't open the vault (--new-password to change it on purpose).

The passphrase comes from the RX_PASSPHRASE environment variable, or else from
the file .passphrase in the repo root (gitignored, never committed).

Outputs (these are what get published):
  vault/meta.json        salt and KDF settings (not secret)
  vault/recipes.bin      all recipe data, encrypted
  vault/i/<hash>.bin     each hero image, encrypted; names don't reveal titles
Also writes data/recipes.json (plaintext, gitignored) for local checks.

Format of each .bin: 12-byte IV followed by AES-256-GCM ciphertext+tag.
Key: PBKDF2-HMAC-SHA256(passphrase, salt, ITER) -> 32 bytes.
Image IVs are derived from the content (HMAC), so unchanged images produce
identical files and git doesn't churn.
"""
import argparse, json, os, glob, re, time, hashlib, hmac, base64

from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.exceptions import InvalidTag

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VAULT = os.path.join(ROOT, "vault")
ITER = 310000


def passphrase():
    p = os.environ.get("RX_PASSPHRASE")
    if not p:
        f = os.path.join(ROOT, ".passphrase")
        if os.path.exists(f):
            p = open(f, encoding="utf-8").read().strip()
    if not p:
        raise SystemExit("No passphrase. Put it in .passphrase in the repo root (one line).")
    if len(p) < 8:
        raise SystemExit("Passphrase is too short. Use at least 3 or 4 words.")
    return p


def derive(p, salt):
    return hashlib.pbkdf2_hmac("sha256", p.encode("utf-8"), salt, ITER, 32)


def seal(key, data):
    iv = hmac.new(key, data, hashlib.sha256).digest()[:12]
    return iv + AESGCM(key).encrypt(iv, data, None)


def unseal(key, blob):
    return AESGCM(key).decrypt(blob[:12], blob[12:], None)


def open_vault(p):
    """Return (key, meta, payload) for the published vault, None if there is no
    vault yet, or raise InvalidTag if the passphrase doesn't open it."""
    meta_p = os.path.join(VAULT, "meta.json")
    data_p = os.path.join(VAULT, "recipes.bin")
    if not (os.path.exists(meta_p) and os.path.exists(data_p)):
        return None
    meta = json.load(open(meta_p))
    key = derive(p, base64.b64decode(meta["salt"]))
    return key, meta, json.loads(unseal(key, open(data_p, "rb").read()))


def new_key(p):
    salt = os.urandom(16)
    meta = {"v": 1, "kdf": "PBKDF2-SHA256", "iter": ITER, "salt": base64.b64encode(salt).decode()}
    return derive(p, salt), meta


def load_aliases():
    return json.load(open(os.path.join(ROOT, "tools", "ingredients.json"), encoding="utf-8")).get("aliases", {})


def apply_aliases(r, aliases):
    for ing in r["ingredients"]:
        k = (ing.get("name") or "").strip().lower()
        ing["name"] = aliases.get(k, k)
    return r


def read_base():
    """data/recipes.json: the published state this copy last built or synced."""
    f = os.path.join(ROOT, "data", "recipes.json")
    return json.load(open(f, encoding="utf-8")) if os.path.exists(f) else {}


def vault_id():
    """Fingerprint of the published recipes.bin, None if there isn't one."""
    f = os.path.join(VAULT, "recipes.bin")
    return hashlib.sha256(open(f, "rb").read()).hexdigest() if os.path.exists(f) else None


def write_base(built, recipes, images):
    """images maps recipe id -> sha256 of its plain image, so a sync can tell which side changed."""
    os.makedirs(os.path.join(ROOT, "data"), exist_ok=True)
    with open(os.path.join(ROOT, "data", "recipes.json"), "w", encoding="utf-8") as f:
        json.dump({"built": built, "recipes": recipes, "images": images, "vault": vault_id()}, f, ensure_ascii=False, separators=(",", ":"))


def img_name(rid):
    return "vault/i/" + hashlib.sha256(("img:" + rid).encode()).hexdigest()[:20] + ".bin"


def write_if_changed(path, data):
    if os.path.exists(path) and open(path, "rb").read() == data:
        return
    open(path, "wb").write(data)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--remove", nargs="+", default=[], metavar="ID")
    ap.add_argument("--new-password", action="store_true")
    args = ap.parse_args()

    p = passphrase()
    aliases = load_aliases()
    recipes = []
    for path in sorted(glob.glob(os.path.join(ROOT, "recipes", "*.json"))):
        r = json.load(open(path, encoding="utf-8"))
        if r["id"] not in args.remove:
            recipes.append(apply_aliases(r, aliases))
    recipes.sort(key=lambda r: r["title"].lower())
    if not recipes:
        raise SystemExit("No recipes in recipes/. Run tools/unvault.py first. Nothing changed.")

    base = read_base()
    if vault_id() and vault_id() != base.get("vault"):
        raise SystemExit("vault/ has changed since this copy last synced. Nothing changed. "
                         "Run tools/unvault.py (with the current passphrase), then build again.")
    try:
        published = open_vault(p)
    except InvalidTag:
        if not args.new_password:
            raise SystemExit("The passphrase doesn't open the current vault. Nothing changed. "
                             "Check for a typo, or use --new-password to change it on purpose.")
        published = None
    ids = {r["id"] for r in base.get("recipes", [])} if vault_id() else set()
    missing = sorted(ids - {r["id"] for r in recipes} - set(args.remove))
    if missing:
        raise SystemExit("Published recipes missing from recipes/: %s. Nothing changed. "
                         "Use --remove <id> to delete them on purpose." % ", ".join(missing))
    for r in recipes:
        if not os.path.exists(os.path.join(ROOT, r["image"])):
            raise SystemExit("Missing image for %s: %s. Nothing changed." % (r["id"], r["image"]))

    for rid in args.remove:
        for rel in ("recipes/%s.json" % rid, "images/%s.jpg" % rid):
            if os.path.exists(os.path.join(ROOT, rel)):
                os.remove(os.path.join(ROOT, rel))

    fresh = published is None or args.new_password
    key, meta = new_key(p) if fresh else published[:2]
    built = int(time.time())
    plain = json.loads(json.dumps(recipes))
    hashes = {}

    os.makedirs(os.path.join(VAULT, "i"), exist_ok=True)
    if fresh:
        for old in glob.glob(os.path.join(VAULT, "i", "*.bin")):
            os.remove(old)

    # Encrypt images; point each recipe at its encrypted file.
    images, keep = [], set()
    for r in recipes:
        src = os.path.join(ROOT, r["image"])
        blob = open(src, "rb").read()
        hashes[r["id"]] = hashlib.sha256(blob).hexdigest()
        out = img_name(r["id"])
        write_if_changed(os.path.join(ROOT, out), seal(key, blob))
        r["image"] = out
        images.append(out)
        keep.add(os.path.normcase(os.path.join(ROOT, out)))
    for old in glob.glob(os.path.join(VAULT, "i", "*.bin")):
        if os.path.normcase(old) not in keep:
            os.remove(old)

    payload = json.dumps({"built": built, "recipes": recipes}, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    open(os.path.join(VAULT, "recipes.bin"), "wb").write(seal(key, payload))
    json.dump(meta, open(os.path.join(VAULT, "meta.json"), "w"), indent=1)
    # Plaintext copy for local checks and the next sync (gitignored).
    write_base(built, plain, hashes)

    # Bump service worker cache version and refresh the image list.
    sw = os.path.join(ROOT, "sw.js")
    src = open(sw, encoding="utf-8").read()
    version = time.strftime("v%Y%m%d-%H%M%S")
    src = re.sub(r"const VERSION = '[^']*';", "const VERSION = '%s';" % version, src)
    src = re.sub(r"const IMAGES = \[[^\]]*\];", "const IMAGES = %s;" % json.dumps(images), src)
    open(sw, "w", encoding="utf-8", newline="\n").write(src)
    print("Built %d recipes, cache %s%s" % (len(recipes), version, " (new key)" if fresh else ""))


if __name__ == "__main__":
    main()
