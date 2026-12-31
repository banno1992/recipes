"""Bring recipes/*.json and images/*.jpg up to date with the encrypted vault/.
Run it after every git pull and before editing, on the PC and in cloud sessions.
On a new computer or a fresh cloud session it restores everything.

Usage: python tools/unvault.py [--prefer local|published]
Passphrase from RX_PASSPHRASE or .passphrase.

Local edits that aren't published yet are kept. If a recipe or image changed both
here and in the vault, nothing is touched and the clashes are listed: --prefer says
which side wins for those."""
import argparse, hashlib, json, os

from cryptography.exceptions import InvalidTag

import build


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--prefer", choices=["local", "published"])
    prefer = ap.parse_args().prefer

    try:
        vault = build.open_vault(build.passphrase())
    except InvalidTag:
        raise SystemExit("The passphrase doesn't open the vault. Nothing changed.")
    if not vault:
        raise SystemExit("No vault/ here to restore from.")
    key, _, data = vault
    aliases = build.load_aliases()
    base = build.read_base()
    dump = lambda r: json.dumps(r, ensure_ascii=False, indent=2).encode("utf-8")
    canon = lambda r: json.dumps(build.apply_aliases(r, aliases), sort_keys=True)
    sha = lambda b: hashlib.sha256(b).hexdigest()

    # rel path -> (published bytes, fingerprint); None fingerprint = not there.
    pub, pub_fp, hashes = {}, {}, {}
    for r in data["recipes"]:
        rid = r["id"]
        img = "images/%s.jpg" % rid
        pub[img] = build.unseal(key, open(os.path.join(build.ROOT, r["image"]), "rb").read())
        pub_fp[img] = hashes[rid] = sha(pub[img])
        r["image"] = img
        rel = "recipes/%s.json" % rid
        pub[rel] = dump(r)
        pub_fp[rel] = canon(r)
    base_fp = {}
    for r in base.get("recipes", []):
        base_fp["recipes/%s.json" % r["id"]] = canon(r)
    for rid, h in base.get("images", {}).items():
        base_fp["images/%s.jpg" % rid] = h

    def local_fp(rel):
        path = os.path.join(build.ROOT, rel)
        if not os.path.exists(path):
            return None
        raw = open(path, "rb").read()
        return canon(json.loads(raw.decode("utf-8"))) if rel.endswith(".json") else sha(raw)

    write, delete, clash = [], [], []
    for rel in sorted(set(pub_fp) | set(base_fp)):
        here, there, was = local_fp(rel), pub_fp.get(rel), base_fp.get(rel)
        if here == there or there == was and here is not None:
            continue  # same, or only edited here
        if here is None or here == was:
            (write if there else delete).append(rel)
        else:
            clash.append(rel)
    if clash and not prefer:
        raise SystemExit("Changed both here and in the vault, so nothing was touched:\n  %s\n"
                         "Run again with --prefer local or --prefer published." % "\n  ".join(clash))
    if prefer == "published":
        for rel in clash:
            (write if rel in pub else delete).append(rel)

    for d in ("recipes", "images"):
        os.makedirs(os.path.join(build.ROOT, d), exist_ok=True)
    for rel in write:
        with open(os.path.join(build.ROOT, rel), "wb") as f:
            f.write(pub[rel])
    for rel in delete:
        os.remove(os.path.join(build.ROOT, rel))
    build.write_base(data["built"], data["recipes"], hashes)
    print("%d published recipes. Updated %d files, removed %d." % (len(data["recipes"]), len(write), len(delete)))
    for rel in delete:
        print("  removed " + rel)


if __name__ == "__main__":
    main()
