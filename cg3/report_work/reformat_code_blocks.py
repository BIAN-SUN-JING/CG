from __future__ import annotations

import copy
import shutil
import tempfile
import zipfile
from pathlib import Path

from lxml import etree


REPORT = Path(r"D:\CG\cg3\实验2_WebGL层级Cube与弯曲控制_实验报告.docx")
BACKUP = Path(r"D:\CG\cg3\report_work\before_code_reformat.docx")

W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
XML_NS = "http://www.w3.org/XML/1998/namespace"
NS = {"w": W_NS}


def w(tag: str) -> str:
    return f"{{{W_NS}}}{tag}"


def set_attr(element: etree._Element, name: str, value: str) -> None:
    element.set(w(name), value)


def replace_child(parent: etree._Element, tag: str, child: etree._Element) -> None:
    existing = parent.find(w(tag))
    if existing is not None:
        parent.remove(existing)
    parent.append(child)


def extract_code_lines(paragraph: etree._Element) -> list[str]:
    lines = [""]
    for child in paragraph.iter():
        if child.tag == w("t"):
            lines[-1] += child.text or ""
        elif child.tag == w("tab"):
            lines[-1] += "\t"
        elif child.tag in {w("br"), w("cr")}:
            lines.append("")
    return lines


def code_font_size(paragraph: etree._Element) -> str:
    sizes = paragraph.xpath(".//w:rPr/w:sz/@w:val", namespaces=NS)
    return sizes[0] if sizes else "20"


def make_border(edge: str) -> etree._Element:
    element = etree.Element(w(edge))
    set_attr(element, "val", "single")
    set_attr(element, "sz", "4")
    set_attr(element, "space", "4")
    set_attr(element, "color", "B7B7B7")
    return element


def style_code_paragraph(
    base_ppr: etree._Element | None,
    *,
    first: bool,
    last: bool,
    size: str,
) -> etree._Element:
    ppr = copy.deepcopy(base_ppr) if base_ppr is not None else etree.Element(w("pPr"))

    shading = ppr.find(w("shd"))
    if shading is None:
        shading = etree.Element(w("shd"))
        ppr.append(shading)
    set_attr(shading, "val", "clear")
    set_attr(shading, "color", "auto")
    set_attr(shading, "fill", "F7F7F7")

    spacing = etree.Element(w("spacing"))
    set_attr(spacing, "before", "40" if first else "0")
    set_attr(spacing, "after", "60" if last else "0")
    set_attr(spacing, "line", "200" if int(size) <= 18 else "220")
    set_attr(spacing, "lineRule", "exact")
    replace_child(ppr, "spacing", spacing)

    indent = ppr.find(w("ind"))
    if indent is None:
        indent = etree.Element(w("ind"))
        ppr.append(indent)
    if indent.get(w("left")) is None:
        set_attr(indent, "left", "160")
    set_attr(indent, "right", "160")

    borders = etree.Element(w("pBdr"))
    if first:
        borders.append(make_border("top"))
    borders.append(make_border("left"))
    borders.append(make_border("right"))
    if last:
        borders.append(make_border("bottom"))
    replace_child(ppr, "pBdr", borders)

    return ppr


def make_code_run(text: str, size: str) -> etree._Element:
    run = etree.Element(w("r"))
    rpr = etree.SubElement(run, w("rPr"))
    fonts = etree.SubElement(rpr, w("rFonts"))
    set_attr(fonts, "ascii", "Times New Roman")
    set_attr(fonts, "hAnsi", "Times New Roman")
    set_attr(fonts, "eastAsia", "宋体")
    set_attr(fonts, "cs", "Times New Roman")
    sz = etree.SubElement(rpr, w("sz"))
    set_attr(sz, "val", size)
    sz_cs = etree.SubElement(rpr, w("szCs"))
    set_attr(sz_cs, "val", size)

    text_element = etree.SubElement(run, w("t"))
    text_element.set(f"{{{XML_NS}}}space", "preserve")
    text_element.text = text
    return run


def rewrite_document(document_xml: bytes) -> tuple[bytes, dict[str, int]]:
    parser = etree.XMLParser(remove_blank_text=False)
    root = etree.fromstring(document_xml, parser)
    body = root.find("w:body", namespaces=NS)
    if body is None:
        raise RuntimeError("word/document.xml does not contain w:body")

    code_blocks = 0
    code_lines = 0
    for paragraph in list(body.findall(w("p"))):
        shades = paragraph.xpath("./w:pPr/w:shd/@w:fill", namespaces=NS)
        breaks = paragraph.xpath(".//w:br | .//w:cr", namespaces=NS)
        if not breaks:
            continue
        if not shades:
            raise RuntimeError("A manual line break was found outside a shaded code block")

        lines = extract_code_lines(paragraph)
        size = code_font_size(paragraph)
        base_ppr = paragraph.find(w("pPr"))
        insert_at = body.index(paragraph)

        for line_number, line in enumerate(lines):
            replacement = etree.Element(w("p"))
            replacement.append(
                style_code_paragraph(
                    base_ppr,
                    first=line_number == 0,
                    last=line_number == len(lines) - 1,
                    size=size,
                )
            )
            replacement.append(make_code_run(line, size))
            body.insert(insert_at + line_number, replacement)

        body.remove(paragraph)
        code_blocks += 1
        code_lines += len(lines)

    remaining_breaks = root.xpath("//w:br | //w:cr", namespaces=NS)
    if remaining_breaks:
        raise RuntimeError(f"Manual line breaks remain after rewrite: {len(remaining_breaks)}")

    code_paragraphs = root.xpath("//w:p[w:pPr/w:shd]", namespaces=NS)
    for paragraph in code_paragraphs:
        for fonts in paragraph.xpath(".//w:rFonts", namespaces=NS):
            expected = {
                "ascii": "Times New Roman",
                "hAnsi": "Times New Roman",
                "eastAsia": "宋体",
                "cs": "Times New Roman",
            }
            for key, value in expected.items():
                if fonts.get(w(key)) != value:
                    raise RuntimeError(f"Unexpected code font mapping: {key}")

    output = etree.tostring(root, xml_declaration=True, encoding="UTF-8", standalone=True)
    return output, {
        "code_blocks": code_blocks,
        "code_lines": code_lines,
        "manual_breaks": len(remaining_breaks),
    }


def main() -> None:
    if not REPORT.exists():
        raise FileNotFoundError(REPORT)
    if not BACKUP.exists():
        shutil.copy2(REPORT, BACKUP)

    source_path = BACKUP

    with zipfile.ZipFile(source_path, "r") as source:
        infos = source.infolist()
        entries = {info.filename: source.read(info.filename) for info in infos}

    new_document_xml, stats = rewrite_document(entries["word/document.xml"])
    entries["word/document.xml"] = new_document_xml

    with tempfile.NamedTemporaryFile(
        prefix="code-reformat-", suffix=".docx", dir=REPORT.parent, delete=False
    ) as handle:
        temporary = Path(handle.name)

    try:
        with zipfile.ZipFile(temporary, "w") as destination:
            for info in infos:
                destination.writestr(info, entries[info.filename])
        temporary.replace(REPORT)
    finally:
        if temporary.exists():
            temporary.unlink()

    print(f"Updated: {REPORT}")
    print(f"Source backup: {source_path}")
    print(f"Code blocks: {stats['code_blocks']}")
    print(f"Code paragraphs: {stats['code_lines']}")
    print(f"Manual breaks remaining: {stats['manual_breaks']}")


if __name__ == "__main__":
    main()
