"""Check that nothing private is about to be published. The repo is public.

Usage: python tools/check_safe.py [<base commit>]     (default: origin/main)

Runs before every push (tools/hooks/pre-push) and on GitHub. Fails if:
  - private folders, photos or the passphrase are tracked, or were added in any
    commit since the base (a later delete doesn't remove them from the history);
  - a vault file isn't encrypted, or sw.js and vault/i/ list different images;
  - the salt changed, unless a commit message since the base has [rotate-key];
  - the number of images dropped, unless one has [allow-shrink].
It never needs the passphrase.
"""
import json, os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PRIVATE_DIRS = {"recipes", "images", "data", "transcripts", "work", "inbox", "archive"}
PHOTO = re.compile(r"\.(jpe?g|jfif|png|webp|heic|heif|gif|tiff?|bmp|pdf)$")


def git(*args):
    r = subprocess.run(["git", *args], cwd=ROOT, capture_output=True)
    if r.returncode:
        raise SystemExit("git %s failed: %s" % (" ".join(args), r.stderr.decode("utf-8", "replace").strip()))
    return r.stdout


def paths(out):
    return {p for p in out.decode("utf-8", "replace").split("\0") if p.strip()}


def private(path):
    parts = path.lower().split("/")
    name = parts[-1]
    return (bool(PRIVATE_DIRS & set(parts[:-1])) or name == "review.md"
            or name.startswith((".passphrase", ".env"))
            or (parts[0] == "incoming" and not name.endswith(".bin"))
            or (bool(PHOTO.search(name)) and parts[0] != "icons"))


def images(sw):
    m = re.search(r"const IMAGES = (\[[^\]]*\]);", sw.decode("utf-8"))
    if not m:
        raise SystemExit("FAIL: sw.js has no IMAGES list")
    return json.loads(m.group(1))


def main():
    base = git("rev-parse", "--verify", (sys.argv[1] if len(sys.argv) > 1 else "origin/main") + "^{commit}").decode().strip()
    span = base + "..HEAD"
    bad = []

    tracked = paths(git("ls-tree", "-r", "-z", "--name-only", "HEAD"))
    added = paths(git("log", "-m", "-z", "--format=", "--name-only", "--diff-filter=d", span))
    for p in sorted(p for p in tracked | added if private(p)):
        bad.append("private file: %s%s" % (p, "" if p in tracked else " (deleted later, but still in the history)"))

    imgs = images(git("show", "HEAD:sw.js"))
    vault = {p for p in tracked if p.startswith("vault/i/")}
    if set(imgs) != vault or len(imgs) != len(set(imgs)):
        bad.append("sw.js lists %d images but vault/i/ has %d, or they differ" % (len(imgs), len(vault)))
    for p in sorted(vault | {"vault/recipes.bin"}):
        blob = git("show", "HEAD:" + p)
        try:
            blob.decode("utf-8")
            plain = True
        except UnicodeDecodeError:
            plain = blob[:3] == b"\xff\xd8\xff" or blob[:4] in (b"\x89PNG", b"RIFF", b"PK\x03\x04")
        if plain:
            bad.append("not encrypted: " + p)

    notes = git("log", "--format=%B", span).decode("utf-8", "replace")
    salt = lambda ref: json.loads(git("show", ref + ":vault/meta.json"))["salt"]
    if salt(base) != salt("HEAD") and "[rotate-key]" not in notes:
        bad.append("the vault's salt changed, so both phones would ask for the password again")
    was = len(images(git("show", base + ":sw.js")))
    if len(imgs) < was and "[allow-shrink]" not in notes:
        bad.append("images dropped from %d to %d" % (was, len(imgs)))

    for b in bad:
        print("FAIL: " + b)
    if bad:
        sys.exit(1)
    print("Safe: %d images, all encrypted, nothing private tracked." % len(imgs))


if __name__ == "__main__":
    main()
