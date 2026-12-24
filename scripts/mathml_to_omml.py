"""Convert KaTeX's MathML into Word OMML (native, editable equations).

Only depends on lxml, which python-docx already requires. No Office install or
external XSLT needed. Unsupported constructs degrade to their text content so
an export never fails because of an exotic LaTeX command.
"""
from lxml import etree

M = "http://schemas.openxmlformats.org/officeDocument/2006/math"
XML_SPACE = "{http://www.w3.org/XML/1998/namespace}space"
NARY = {"∑": "∑", "∏": "∏", "∫": "∫", "∬": "∬", "⋃": "⋃", "⋂": "⋂"}
BIG_OPS = set(NARY)


def m(tag, **attrs):
    el = etree.Element(f"{{{M}}}{tag}", nsmap={"m": M})
    for key, value in attrs.items():
        el.set(f"{{{M}}}{key}", value)
    return el


def local(node):
    return etree.QName(node).localname if isinstance(node.tag, str) else ""


def text_of(node):
    return "".join(node.itertext())


def append_child(parent, tag):
    child = m(tag)
    parent.append(child)
    return child


def container(parent, tag, children):
    box = append_child(parent, tag)
    for child in children:
        emit(box, child)
    return box


def emit(parent, node):
    """Append one MathML node's OMML equivalent into `parent`."""
    tag = local(node)
    kids = list(node)
    if tag in ("semantics", "mrow", "mstyle", "maction", "mphantom", "math"):
        for child in kids:
            if local(child) != "annotation":
                emit(parent, child)
        return
    if tag in ("mi", "mn", "mo", "mtext", "ms"):
        run = append_child(parent, "r")
        if tag == "mo" and text_of(node).strip() in ("+", "-", "=", "±", "×", "÷", "<", ">", "≤", "≥"):
            rpr = append_child(run, "rPr")
            append_child(rpr, "sty").set(f"{{{M}}}val", "p")
        t = append_child(run, "t")
        t.set(XML_SPACE, "preserve")
        t.text = text_of(node)
        return
    if tag == "mspace":
        return
    if tag == "mfrac":
        box = container(parent, "f", [])
        fpr = etree.Element(f"{{{M}}}fPr")
        append_child(fpr, "type").set(f"{{{M}}}val", "bar")
        box.insert(0, fpr)
        container(box, "num", kids[:1])
        container(box, "den", kids[1:2])
        return
    if tag == "msqrt":
        box = append_child(parent, "rad")
        radpr = append_child(box, "radPr")
        append_child(radpr, "degHide").set(f"{{{M}}}val", "1")
        append_child(box, "deg")
        container(box, "e", kids)
        return
    if tag == "mroot":
        box = append_child(parent, "rad")
        container(box, "deg", kids[1:2])
        container(box, "e", kids[:1])
        return
    if tag in ("msup", "msub", "msubsup"):
        base = text_of(kids[0]) if kids else ""
        if base.strip() in BIG_OPS:
            box = append_child(parent, "nary")
            npr = append_child(box, "naryPr")
            append_child(npr, "chr").set(f"{{{M}}}val", base.strip())
            append_child(npr, "limLoc").set(f"{{{M}}}val", "undOvr")
            if tag == "msub":
                append_child(npr, "supHide").set(f"{{{M}}}val", "1")
            elif tag == "msup":
                append_child(npr, "subHide").set(f"{{{M}}}val", "1")
            if tag in ("msub", "msubsup") and len(kids) > 1:
                container(box, "sub", [kids[1]])
            else:
                append_child(box, "sub")
            if tag in ("msup", "msubsup") and len(kids) > 2:
                container(box, "sup", [kids[2]])
            else:
                append_child(box, "sup")
            container(box, "e", [])
            return
        if tag == "msup":
            box = append_child(parent, "sSup")
            container(box, "e", kids[:1])
            container(box, "sup", kids[1:2])
            return
        if tag == "msub":
            box = append_child(parent, "sSub")
            container(box, "e", kids[:1])
            container(box, "sub", kids[1:2])
            return
        box = append_child(parent, "sSubSup")
        container(box, "e", kids[:1])
        container(box, "sub", kids[1:2])
        container(box, "sup", kids[2:3])
        return
    if tag in ("munderover", "munder", "mover"):
        base = text_of(kids[0]) if kids else ""
        if base.strip() in BIG_OPS:
            box = append_child(parent, "nary")
            npr = append_child(box, "naryPr")
            append_child(npr, "chr").set(f"{{{M}}}val", base.strip())
            append_child(npr, "limLoc").set(f"{{{M}}}val", "undOvr")
            if tag != "munderover":
                append_child(npr, "supHide" if tag == "munder" else "subHide").set(f"{{{M}}}val", "1")
            if tag in ("munderover", "munder") and len(kids) > 1:
                container(box, "sub", [kids[1]])
            else:
                append_child(box, "sub")
            if tag in ("munderover", "mover") and len(kids) > 2:
                container(box, "sup", [kids[2]])
            else:
                append_child(box, "sup")
            container(box, "e", [])
            return
        if tag == "munder":
            box = append_child(parent, "limLow")
            container(box, "e", kids[:1])
            container(box, "lim", kids[1:2])
            return
        if tag == "mover":
            box = append_child(parent, "limUpp")
            container(box, "e", kids[:1])
            container(box, "lim", kids[1:2])
            return
    if tag == "mfenced":
        box = append_child(parent, "d")
        dpr = append_child(box, "dPr")
        append_child(dpr, "begChr").set(f"{{{M}}}val", node.get("open", "("))
        append_child(dpr, "endChr").set(f"{{{M}}}val", node.get("close", ")"))
        container(box, "e", kids)
        return
    if tag == "mtable":
        box = append_child(parent, "m")
        for row in kids:
            if local(row) != "mtr":
                continue
            mr = append_child(box, "mr")
            for cell in row:
                if local(cell) in ("mtd", "mlabeledtr"):
                    container(mr, "e", list(cell))
        return
    # Degrade gracefully: emit whatever text this subtree holds.
    text = text_of(node)
    if text:
        run = append_child(parent, "r")
        t = append_child(run, "t")
        t.set(XML_SPACE, "preserve")
        t.text = text


def append_omml(paragraph, mathml):
    """Parse a MathML string and append an `<m:oMath>` to a python-docx paragraph."""
    try:
        root = etree.fromstring(mathml.encode("utf8"))
    except etree.XMLSyntaxError:
        return False
    omath = m("oMath")
    emit(omath, root)
    if len(omath) == 0:
        return False
    paragraph._p.append(omath)
    return True
