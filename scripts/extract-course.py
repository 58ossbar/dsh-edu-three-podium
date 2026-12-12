"""Extract the C-language course skeleton from the school's lesson-plan docx files.

Usage: python scripts/extract-course.py <教案目录> <输出 json>
"""
import codecs
import json
import os
import re
import sys

import docx


def cell_lines(cell):
    return [c.strip() for c in cell.text.split("\n") if c.strip()]


def unique(seq):
    seen = set()
    out = []
    for item in seq:
        if item in seen:
            continue
        seen.add(item)
        out.append(item)
    return out


def table_value(document, label):
    """First value cell of the row whose label matches, skipping repeats."""
    for table in document.tables:
        for row in table.rows:
            cells = list(row.cells)
            if not any(label in cell.text for cell in cells):
                continue
            for cell in cells:
                text = " ".join(cell_lines(cell))
                if label in text:
                    continue
                if text:
                    return text
    return None


def parse_plan(path):
    document = docx.Document(path)
    text = "\n".join(p.text for p in document.paragraphs)

    # The table's 教学项目 row names the project; the paragraph scan is a fallback.
    project = table_value(document, "教学项目")
    if not project:
        for paragraph in document.paragraphs:
            raw = paragraph.text.strip()
            if re.match(r"^(教案|项目)\s*\d+", raw):
                project = raw
                break

    # Hours live in a table row labelled 授课课时. Merged cells repeat across
    # columns, so scan every cell of a row rather than assuming the label leads.
    hours = None
    for table in document.tables:
        for row in table.rows:
            cells = list(row.cells)
            if not any("授课课时" in cell.text for cell in cells):
                continue
            for cell in cells:
                match = re.search(r"(\d+)\s*课时", cell.text)
                if match:
                    hours = int(match.group(1))
                    break
            if hours is not None:
                break
        if hours is not None:
            break
    if hours is None:
        match = re.search(r"(\d+)\s*课时", text)
        if match:
            hours = int(match.group(1))

    objectives = []
    tasks = []
    for table in document.tables:
        for row in table.rows:
            cells = unique(cell_lines(row.cells[0]) + cell_lines(row.cells[-1]))
            joined = " ".join(cells)
            for cell in row.cells:
                for line in cell_lines(cell):
                    if re.match(r"^任务\s*[一二三四五六七八九十\d]", line):
                        tasks.append(line)
            if "教学目标" in joined:
                for cell in row.cells:
                    for line in cell_lines(cell):
                        if re.match(r"^[0-9]+[、.．]", line):
                            objectives.append(line)

    for paragraph in document.paragraphs:
        raw = paragraph.text.strip()
        if re.match(r"^任务\s*[一二三四五六七八九十\d]", raw):
            tasks.append(raw)

    return {
        "file": os.path.basename(path),
        "project": project,
        "hours": hours,
        "tasks": unique(tasks),
        "objectives": unique(objectives)[:8],
    }


def main():
    src = sys.argv[1]
    out = sys.argv[2]
    plans = []
    for name in sorted(os.listdir(src)):
        if not name.endswith(".docx") or name.startswith("~$"):
            continue
        if "教案" not in name:
            continue
        try:
            plans.append(parse_plan(os.path.join(src, name)))
        except Exception as exc:  # noqa: BLE001 - report and continue
            plans.append({"file": name, "error": str(exc)})

    with codecs.open(out, "w", "utf-8") as handle:
        json.dump(plans, handle, ensure_ascii=False, indent=2)
    print(f"wrote {len(plans)} plans to {out}")


if __name__ == "__main__":
    main()
