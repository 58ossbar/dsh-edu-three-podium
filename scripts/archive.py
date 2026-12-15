"""Pack or unpack the 三尺讲台 data directory.

Usage:
  python scripts/archive.py pack <dataRoot> <out.zip> [--skip-media] [--skip-exports]
  python scripts/archive.py unpack <zip> <destDir>

Prints one JSON line: {"ok": true, "files": N, "bytes": M, "path": "..."}.
"""
import json
import os
import sys
import time
import zipfile

APP = "dsh-edu-three-podium"
MANIFEST = "manifest.json"

# Directories that never belong in a transport bundle.
SKIP_ALWAYS = {"backups", "trash"}


def pack(root, out, skip_media=False, skip_exports=False):
    skip = set(SKIP_ALWAYS)
    if skip_media:
        skip.add("media")
    if skip_exports:
        skip.add("exports")

    files = 0
    total = 0
    os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
    provided = os.path.exists(os.path.join(root, MANIFEST))
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        # A caller may stage its own manifest (e.g. course-package/v1); keep it.
        if not provided:
            manifest = {
                "app": APP,
                "version": 1,
                "createdAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                "includeMedia": not skip_media,
                "includeExports": not skip_exports,
            }
            zf.writestr(MANIFEST, json.dumps(manifest, ensure_ascii=False, indent=2))
        for base, dirs, names in os.walk(root):
            rel = os.path.relpath(base, root)
            if rel == ".":
                top = ""
            else:
                top = rel.split(os.sep)[0]
            if top in skip:
                dirs[:] = []
                continue
            dirs[:] = [d for d in dirs if d not in skip]
            for name in names:
                full = os.path.join(base, name)
                relpath = os.path.relpath(full, root).replace(os.sep, "/")
                if relpath == MANIFEST and not provided:
                    continue
                try:
                    zf.write(full, relpath)
                except OSError:
                    continue
                files += 1
                total += os.path.getsize(full)
    return {"ok": True, "files": files, "bytes": os.path.getsize(out), "path": out, "raw": total}


def unpack(archive, dest):
    os.makedirs(dest, exist_ok=True)
    root = os.path.abspath(dest)
    files = 0
    with zipfile.ZipFile(archive) as zf:
        for info in zf.infolist():
            if info.is_dir():
                continue
            target = os.path.abspath(os.path.join(dest, info.filename))
            # Never write outside the destination, even with a hostile archive.
            if not target.startswith(root + os.sep) and target != root:
                continue
            os.makedirs(os.path.dirname(target), exist_ok=True)
            with zf.open(info) as src, open(target, "wb") as out:
                while True:
                    chunk = src.read(1 << 20)
                    if not chunk:
                        break
                    out.write(chunk)
            files += 1
    return {"ok": True, "files": files, "path": dest}


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    if len(sys.argv) < 4:
        print(json.dumps({"ok": False, "message": "usage: pack|unpack <a> <b> [flags]"}, ensure_ascii=False))
        sys.exit(2)
    action, first, second = sys.argv[1], sys.argv[2], sys.argv[3]
    flags = set(sys.argv[4:])
    try:
        if action == "pack":
            result = pack(first, second, "--skip-media" in flags, "--skip-exports" in flags)
        elif action == "unpack":
            result = unpack(first, second)
        else:
            result = {"ok": False, "message": f"unknown action {action}"}
    except Exception as error:  # noqa: BLE001 - report the reason to the caller
        result = {"ok": False, "message": str(error)}
    print(json.dumps(result, ensure_ascii=False))
    if not result.get("ok"):
        sys.exit(1)


if __name__ == "__main__":
    main()
