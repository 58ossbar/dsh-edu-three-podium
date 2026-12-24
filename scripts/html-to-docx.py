"""Convert the workbench's rich-text HTML into a .docx.

Usage: python scripts/html-to-docx.py <input.html> <output.docx> <title>
"""
import os
import re
import sys
from html.parser import HTMLParser

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import docx
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor
from mathml_to_omml import append_omml

BODY_FONT = "宋体"
HEAD_FONT = "黑体"
HEX_COLOR = re.compile(r"^#[0-9a-fA-F]{6}$")


def parse_style(attrs):
    """Read safe inline CSS properties that map to Word paragraph styling."""
    style = dict(attrs).get("style") or ""
    props = {}
    for chunk in style.split(";"):
        key, sep, value = chunk.partition(":")
        if sep:
            props[key.strip().lower()] = value.strip()
    return props


def hex_rgb(value):
    return value[1:] if value and HEX_COLOR.match(value) else None


def shade_paragraph(para, fill):
    pPr = para._p.get_or_add_pPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), fill)
    pPr.append(shd)


def border_paragraph_left(para, color):
    pPr = para._p.get_or_add_pPr()
    pBdr = pPr.find(qn("w:pBdr"))
    if pBdr is None:
        pBdr = OxmlElement("w:pBdr")
        pPr.append(pBdr)
    left = OxmlElement("w:left")
    left.set(qn("w:val"), "single")
    left.set(qn("w:sz"), "18")
    left.set(qn("w:space"), "4")
    left.set(qn("w:color"), color)
    pBdr.append(left)


class Converter(HTMLParser):
    def __init__(self, document):
        super().__init__(convert_charrefs=True)
        self.doc = document
        self.para = None
        self.bold = 0
        self.italic = 0
        self.underline = 0
        self.list_style = None
        self.li_depth = 0
        self.pre = 0
        self.rows = None
        self.row = None
        self.cell = None
        self.para_color = None
        self.skip_math = 0

    # -- helpers ---------------------------------------------------------
    def _flush(self):
        self.para = None
        self.para_color = None

    def _style_para(self, attrs):
        props = parse_style(attrs)
        fill = hex_rgb(props.get("background-color"))
        if fill:
            shade_paragraph(self.para, fill)
        border = hex_rgb(props.get("border-left-color"))
        if border:
            border_paragraph_left(self.para, border)
        self.para_color = hex_rgb(props.get("color"))

    def _add_run(self, text):
        if not text:
            return
        if not self.para:
            self.para = self.doc.add_paragraph()
        run = self.para.add_run(text)
        run.bold = self.bold > 0
        run.italic = self.italic > 0
        run.underline = self.underline > 0
        if self.para_color:
            run.font.color.rgb = RGBColor.from_string(self.para_color)
        if self.pre:
            run.font.name = "Consolas"
            run.font.size = Pt(9.5)
        return run

    # -- parsing ---------------------------------------------------------
    def handle_starttag(self, tag, attrs):
        if tag in ("h1", "h2", "h3", "h4"):
            self._flush()
            self.para = self.doc.add_heading("", level=int(tag[1]))
        elif tag == "p":
            # TipTap wraps list text in <li><p>…</p></li>; that inner paragraph
            # belongs to the list item, not to a new body paragraph.
            if self.li_depth > 0:
                return
            self._flush()
            self.para = self.doc.add_paragraph()
            self._style_para(attrs)
        elif tag == "ul":
            self.list_style = "List Bullet"
        elif tag == "ol":
            self.list_style = "List Number"
        elif tag == "li":
            self._flush()
            self.para = self.doc.add_paragraph(style=self.list_style or "List Bullet")
            self.li_depth += 1
            if dict(attrs).get("data-checked") in ("true", "false"):
                self._add_run("☑ " if dict(attrs)["data-checked"] == "true" else "☐ ")
        elif tag == "img":
            self._add_image(dict(attrs).get("src") or "")
        elif tag == "blockquote":
            self._flush()
            self.para = self.doc.add_paragraph()
            self.para.paragraph_format.left_indent = Pt(18)
        elif tag in ("strong", "b"):
            self.bold += 1
        elif tag in ("em", "i"):
            self.italic += 1
        elif tag == "u":
            self.underline += 1
        elif tag in ("pre", "code"):
            self.pre += 1
            if tag == "pre":
                self._flush()
                self.para = self.doc.add_paragraph()
        elif tag == "br":
            if self.para:
                self.para.add_run().add_break()
        elif tag == "hr":
            self._flush()
            self.doc.add_paragraph("—" * 24)
        elif tag == "table":
            self.rows = []
        elif tag == "tr":
            self.row = []
        elif tag in ("td", "th"):
            self.cell = []
        elif tag == "span":
            mathml = dict(attrs).get("data-math")
            if mathml:
                if not self.para:
                    self.para = self.doc.add_paragraph()
                if not append_omml(self.para, mathml):
                    self._add_run(dict(attrs).get("data-latex", ""))
                self.skip_math += 1

    def handle_endtag(self, tag):
        if tag in ("strong", "b"):
            self.bold = max(0, self.bold - 1)
        elif tag in ("em", "i"):
            self.italic = max(0, self.italic - 1)
        elif tag == "u":
            self.underline = max(0, self.underline - 1)
        elif tag in ("pre", "code"):
            self.pre = max(0, self.pre - 1)
        elif tag in ("h1", "h2", "h3", "h4", "p", "li", "blockquote"):
            if tag == "p" and self.li_depth > 0:
                return
            if tag == "li":
                self.li_depth = max(0, self.li_depth - 1)
            self._flush()
        elif tag in ("td", "th"):
            if self.row is not None and self.cell is not None:
                self.row.append("".join(self.cell).strip())
            self.cell = None
        elif tag == "tr":
            if self.rows is not None and self.row is not None:
                self.rows.append(self.row)
            self.row = None
        elif tag == "table":
            self._write_table()
            self.rows = None
        elif tag in ("ul", "ol"):
            self.list_style = None
        elif tag == "span":
            if self.skip_math > 0:
                self.skip_math -= 1

    def handle_data(self, data):
        if self.skip_math > 0:
            return
        if self.cell is not None:
            self.cell.append(data)
            return
        # Indentation between tags is not content; inline spaces still are.
        if not self.pre and not data.strip() and ("\n" in data or "\t" in data):
            return
        self._add_run(data)

    def _add_image(self, src):
        """Embed a local image; remote or data URLs are left out of the document."""
        if not src or src.startswith(("http://", "https://", "data:")):
            return
        try:
            path = src[8:] if src.startswith("file:///") else src
            if not os.path.exists(path):
                return
            if not self.para:
                self.para = self.doc.add_paragraph()
            self.para.add_run().add_picture(path, width=Cm(14))
        except Exception:  # noqa: BLE001 - a broken image must not fail the export
            return

    def _write_table(self):
        rows = [row for row in (self.rows or []) if any(cell for cell in row)]
        if not rows:
            return
        width = max(len(row) for row in rows)
        table = self.doc.add_table(rows=len(rows), cols=width)
        table.style = "Table Grid"
        for r, row in enumerate(rows):
            for c in range(width):
                text = row[c] if c < len(row) else ""
                table.cell(r, c).text = text
        self._flush()


def tune_styles(document):
    normal = document.styles["Normal"]
    normal.font.name = BODY_FONT
    normal.font.size = Pt(10.5)
    normal.element.rPr.rFonts.set(qn("w:eastAsia"), BODY_FONT)
    for name in ("Heading 1", "Heading 2", "Heading 3", "Heading 4"):
        try:
            style = document.styles[name]
            style.font.name = HEAD_FONT
            style.element.rPr.rFonts.set(qn("w:eastAsia"), HEAD_FONT)
        except KeyError:
            continue


def main():
    source, target, title = sys.argv[1], sys.argv[2], sys.argv[3]
    with open(source, encoding="utf-8-sig") as handle:
        html = handle.read()

    document = docx.Document()
    tune_styles(document)
    document.add_heading(title, level=0)

    converter = Converter(document)
    converter.feed(html)
    converter.close()

    document.save(target)
    print(f"written {target}")


if __name__ == "__main__":
    main()
