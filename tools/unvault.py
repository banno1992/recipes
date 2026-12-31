"""Bring recipes/*.json and images/*.jpg up to date with the encrypted vault/.
Run it after every git pull and before editing, on the PC and in cloud sessions.
On a new computer or a fresh cloud session it restores everything.

Usage: python tools/unvault.py [--prefer local|published]
Passphrase from RX_PASSPHRASE or .passphrase.

- Additions, edits and deliberate removals made elsewhere are applied here.
- Recipes and edits made here that aren't published yet are kept.
- If the same file changed on both sides, nothing is touched and the clashes are
  listed; --prefer says which side wins for those.
- Anything replaced or removed is first copied to work/replaced/<time>/.
"""
import argparse, hashlib, json, os, shutil, subprocess, time

from cryptography.exceptions import InvalidTag

import build


def git(*args):
    try:
        r = subprocess.run(["git", *args], cwd=build.ROOT, capture_output=True, text=True)
        return r.stdout.strip() if r.returncode == 0 else ""
    except OSError:
        return ""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--prefer", choices=["local", "published"])
    prefer = ap.parse_args().prefer

    # Turn on the pre-push check in this clone.
    if git("rev-parse", "--git-dir") and not git("config", "core.hooksPath"):
        git("config", "core.hooksPath", "tools/hooks")

    try:
        vault = build.open_vault(build.passphrase())
    except InvalidTag:
        raise SystemExit("The passphrase doesn't open the vault. Nothing changed.")
    if not vault:
        raise SystemExit("No vault/ here to restore from.")
    key, _, data = vault
    aliases = build.load_aliases()
    canon = lambda r: json.dumps(build.apply_aliases(r, aliases), sort_keys=True)
    sha = lambda b: hashlib.sha256(b).hexdigest()

    # What this copy last built only counts as published once it is on main.
    state = build.read_state()
    base, built = state.get("synced"), state.get("built")
    if built and git("log", "origin/main", "-1", "--format=%H", "--find-object=" + built["vault"], "--", "vault/recipes.bin"):
        base = built
    elif built and built["vault"] == build.vault_id():
        print("vault/ is this copy's own build and isn't on main yet, so there is nothing to sync.")
        return

    pub, pub_fp, hashes = {}, {}, {}
    for r in data["recipes"]:
        rid, img, rel = r["id"], "images/%s.jpg" % r["id"], "recipes/%s.json" % r["id"]
        pub[img] = build.unseal(key, open(os.path.join(build.ROOT, r["image"]), "rb").read())
        pub_fp[img] = hashes[rid] = sha(pub[img])
        r["image"] = img
        pub[rel] = json.dumps(r, ensure_ascii=False, indent=2).encode("utf-8")
        pub_fp[rel] = canon(r)
    removed = data.get("removed", [])
    gone = {f % i for i in removed for f in ("recipes/%s.json", "images/%s.jpg")}
    base_fp = {}
    if base:
        base_fp = {"recipes/%s.json" % r["id"]: canon(r) for r in base["recipes"]}
        base_fp.update({"images/%s.jpg" % i: h for i, h in base["images"].items()})

    def local_fp(rel):
        path = os.path.join(build.ROOT, rel)
        if not os.path.exists(path):
            return None
        raw = open(path, "rb").read()
        return canon(json.loads(raw.decode("utf-8"))) if rel.endswith(".json") else sha(raw)

    write, delete, clash = [], [], []
    for rel in sorted(set(pub_fp) | gone):
        here, there, was = local_fp(rel), pub_fp.get(rel), base_fp.get(rel)
        if here == there:
            continue
        if there is None:
            if here == was:
                delete.append(rel)
            elif was or not base:
                clash.append(rel)
            # else: the id was removed earlier and has been created again here
        elif here is None or here == was:
            write.append(rel)
        elif there != was:
            clash.append(rel)
    if clash and not prefer:
        raise SystemExit("Changed both here and in the vault, so nothing was touched:\n  %s\n"
                         "Run again with --prefer local or --prefer published." % "\n  ".join(clash))
    if prefer == "published":
        for rel in clash:
            (write if rel in pub else delete).append(rel)

    backup = os.path.join(build.ROOT, "work", "replaced", time.strftime("%Y%m%d-%H%M%S"))
    for d in ("recipes", "images"):
        os.makedirs(os.path.join(build.ROOT, d), exist_ok=True)
    for rel in write + delete:
        path = os.path.join(build.ROOT, rel)
        if os.path.exists(path):
            os.makedirs(os.path.dirname(os.path.join(backup, rel)), exist_ok=True)
            shutil.copy2(path, os.path.join(backup, rel))
        if rel in pub:
            with open(path, "wb") as f:
                f.write(pub[rel])
        else:
            os.remove(path)
    build.write_state({"synced": build.snapshot(data["recipes"], hashes, removed)})

    print("%d published recipes. Updated %d files, removed %d." % (len(data["recipes"]), len(write), len(delete)))
    for rel in delete:
        print("  removed " + rel)
    ids = {r["id"] for r in data["recipes"]}
    extra = sorted(f[:-5] for f in os.listdir(os.path.join(build.ROOT, "recipes"))
                   if f.endswith(".json") and f[:-5] not in ids)
    if extra:
        print("Only here, not published yet: " + ", ".join(extra))


if __name__ == "__main__":
    main()
