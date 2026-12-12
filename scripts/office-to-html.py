"""Convert .docx / .pptx to simple HTML for the workbench importer.

Usage: python scripts/office-to-html.py <file> <docx|pptx>
Prints {"ok": true, "html": "..."} as UTF-8 JSON.
"""
import json
import sys

import docx
from docx.table import Table
from docx.text.paragraph import Paragraph


def esc(text):
    return (text or "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def iter_blocks(document):
    from docx.oxml.table import CT_Tbl
    from docx.oxml.text.paragraph import CT_P

    for child in document.element.body.iterchildren():
        if isinstance(child, CT_P):
            yield Paragraph(child, document)
        elif isinstance(child, CT_Tbl):
            yield Table(child, document)


def docx_to_html(path):
    document = docx.Document(path)
    out = []
    for block in iter_blocks(document):
        if isinstance(block, Paragraph):
            text = block.text.strip()
            if not text:
                continue
            style = (block.style.name if block.style is not None else "") or ""
            lowered = style.lower()
            if lowered.startswith("heading") or lowered.startswith("标题"):
                digits = "".join(ch for ch in style if ch.isdigit())
                level = digits if digits in ("1", "2", "3") else "2"
                out.append(f"<h{level}>{esc(text)}</h{level}>")
            else:
                out.append(f"<p>{esc(text)}</p>")
        else:
            rows = []
            for row in block.rows:
                cells = "".join(f"<td>{esc(cell.text.strip())}</td>" for cell in row.cells)
                rows.append(f"<tr>{cells}</tr>")
            if rows:
                out.append(f"<table><tbody>{''.join(rows)}</tbody></table>")
    return "\n".join(out)


def pptx_to_html(path):
    from pptx import Presentation

    presentation = Presentation(path)
    out = []
    for index, slide in enumerate(presentation.slides, 1):
        title = None
        body = []
        for shape in slide.shapes:
            if not getattr(shape, "has_text_frame", False):
                continue
            text = shape.text_frame.text.strip()
            if not text:
                continue
            if title is None and shape == slide.shapes.title:
                title = text
            else:
                body.append(text)
        out.append(f"<h2>{esc(title or f'第 {index} 页')}</h2>")
        for chunk in body:
            for line in chunk.split("\n"):
                line = line.strip()
                if line:
                    out.append(f"<p>{esc(line)}</p>")
    return "\n".join(out)


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    path, kind = sys.argv[1], sys.argv[2].lower()
    try:
        html = pptx_to_html(path) if kind == "pptx" else docx_to_html(path)
        print(json.dumps({"ok": True, "html": html}, ensure_ascii=False))
    except Exception as error:  # noqa: BLE001 - report the reason to the caller
        print(json.dumps({"ok": False, "message": str(error)}, ensure_ascii=False))
        sys.exit(1)


if __name__ == "__main__":
    main()
