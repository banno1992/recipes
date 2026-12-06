"""Move new recipes from a cloud session to the PC without committing plaintext.

  python tools/bundle.py pack <name> <id> [<id> ...]   (cloud) -> incoming/<name>.bin, prints a key
  python tools/bundle.py unpack incoming/<name>.bin <key>   (PC)

The bundle holds recipes/<id>.json, images/<id>.jpg, transcripts/<id>.md and an
optional incoming/<name>-review.md, encrypted with AES-256-GCM under a random key
that is given to the human in chat (never committed). Unpack skips any recipe whose
id, title or source URL is already in recipes/, appends the review notes to
REVIEW.md, and lists what it added. Then validate, build and deploy as usual, and
delete the .bin.
"""
import base64, glob, io, json, os, re, sys, zipfile

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def norm(t):
    return re.sub(r"[^a-z0-9]+", " ", (t or "").lower()).strip()


def pack(name, ids):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for i in ids:
            for rel in ("recipes/%s.json" % i, "images/%s.jpg" % i):
                z.write(os.path.join(ROOT, rel), rel)
            tr = "transcripts/%s.md" % i
            if os.path.exists(os.path.join(ROOT, tr)):
                z.write(os.path.join(ROOT, tr), tr)
        rv = os.path.join(ROOT, "incoming", name + "-review.md")
        if os.path.exists(rv):
            z.write(rv, "review.md")
    key = AESGCM.generate_key(256)
    iv = os.urandom(12)
    os.makedirs(os.path.join(ROOT, "incoming"), exist_ok=True)
    out = os.path.join(ROOT, "incoming", name + ".bin")
    open(out, "wb").write(iv + AESGCM(key).encrypt(iv, buf.getvalue(), None))
    if os.path.exists(rv):
        os.remove(rv)
    print("wrote", os.path.relpath(out, ROOT), "(%d recipes)" % len(ids))
    print("key:", base64.urlsafe_b64encode(key).decode())


def unpack(path, key):
    blob = open(path, "rb").read()
    data = AESGCM(base64.urlsafe_b64decode(key)).decrypt(blob[:12], blob[12:], None)
    have_titles, have_urls = set(), set()
    for p in glob.glob(os.path.join(ROOT, "recipes", "*.json")):
        r = json.load(open(p, encoding="utf-8"))
        have_titles.add(norm(r.get("title")))
        u = (r.get("source") or {}).get("url")
        if u:
            have_urls.add(u.split("?")[0])
    added, skipped = [], []
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        names = set(z.namelist())
        for n in z.namelist():
            if not n.startswith("recipes/"):
                continue
            r = json.loads(z.read(n).decode("utf-8"))
            rid, url = r["id"], ((r.get("source") or {}).get("url") or "").split("?")[0]
            if os.path.exists(os.path.join(ROOT, n)) or norm(r["title"]) in have_titles or (url and url in have_urls):
                skipped.append(rid)
                continue
            rels = [n, "images/%s.jpg" % rid]
            tr = "transcripts/%s.md" % rid
            if tr in names:
                rels.append(tr)
            for rel in rels:
                os.makedirs(os.path.dirname(os.path.join(ROOT, rel)), exist_ok=True)
                open(os.path.join(ROOT, rel), "wb").write(z.read(rel))
            added.append(rid)
        if "review.md" in z.namelist():
            note = z.read("review.md").decode("utf-8")
            if skipped:
                note += "\nSkipped as already in the app: " + ", ".join(skipped) + "\n"
            with open(os.path.join(ROOT, "REVIEW.md"), "a", encoding="utf-8") as f:
                f.write("\n" + note)
    print("added %d: %s" % (len(added), " ".join(added)))
    print("skipped %d (already in recipes/): %s" % (len(skipped), " ".join(skipped)))


if __name__ == "__main__":
    a = sys.argv[1:]
    if len(a) >= 3 and a[0] == "pack":
        pack(a[1], a[2:])
    elif len(a) == 3 and a[0] == "unpack":
        unpack(a[1], a[2])
    else:
        print(__doc__)
