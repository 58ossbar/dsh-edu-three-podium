"""Convert the chapter markdown files to one UTF-8 JSON map.

The course library's `.md` files are GBK-encoded; reading them as UTF-8 is what
produced the mojibake in the e-book body.

Usage: python scripts/md-to-json.py <md dir> <out json>
"""
import codecs
import json
import os
import re
import sys


def decode(raw):
    for codec in ("utf-8", "gb18030", "gbk"):
        try:
            return raw.decode(codec)
        except UnicodeDecodeError:
            continue
    return raw.decode("gbk", errors="replace")


def main():
    src, out = sys.argv[1], sys.argv[2]
    chapters = {}
    for name in sorted(os.listdir(src)):
        if not name.endswith(".md"):
            continue
        match = re.match(r"^第(\d+)章\s*(.+)\.md$", name)
        if not match:
            continue
        if "答案" in match.group(2):
            continue  # answer keys are not book prose
        number = int(match.group(1))
        with open(os.path.join(src, name), "rb") as handle:
            text = decode(handle.read())
        text = text.replace("\r\n", "\n")
        text = re.sub(r"^!\[[^\]]*\]\([^)]*\)\s*$", "", text, flags=re.MULTILINE)
        text = re.sub(r"\n{3,}", "\n\n", text).strip()[:6000]
        chapters[str(number)] = {"title": match.group(2), "text": text}

    with codecs.open(out, "w", "utf-8") as handle:
        json.dump(chapters, handle, ensure_ascii=False, indent=2)
    total = sum(len(item["text"]) for item in chapters.values())
    print(f"chapters: {len(chapters)}, characters: {total}, -> {out}")


if __name__ == "__main__":
    main()
