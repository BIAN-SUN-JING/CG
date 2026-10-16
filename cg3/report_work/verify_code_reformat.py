from __future__ import annotations

import hashlib
import zipfile
from pathlib import Path

from lxml import etree


BEFORE = Path(r"D:\CG\cg3\report_work\before_code_reformat.docx")
AFTER = Path(r"D:\CG\cg3\实验2_WebGL层级Cube与弯曲控制_实验报告.docx")
W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
NS = {"w": W_NS}


def attr(name: str) -> str:
    return f"{{{W_NS}}}{name}"


def paragraph_text(paragraph: etree._Element) -> str:
    return "".join(paragraph.xpath(".//w:t/text()", namespaces=NS))


def original_lines(paragraph: etree._Element) -> list[str]:
    lines = [""]
    for element in paragraph.iter():
        if element.tag == f"{{{W_NS}}}t":
            lines[-1] += element.text or ""
        elif element.tag == f"{{{W_NS}}}tab":
            lines[-1] += "\t"
        elif element.tag in {f"{{{W_NS}}}br", f"{{{W_NS}}}cr"}:
            lines.append("")
    return lines


with zipfile.ZipFile(BEFORE) as old_zip, zipfile.ZipFile(AFTER) as new_zip:
    old_names = set(old_zip.namelist())
    new_names = set(new_zip.namelist())
    assert old_names == new_names
    changed_parts = [
        name
        for name in sorted(old_names)
        if old_zip.read(name) != new_zip.read(name)
    ]
    assert changed_parts == ["word/document.xml"], changed_parts

    old_root = etree.fromstring(old_zip.read("word/document.xml"))
    new_root = etree.fromstring(new_zip.read("word/document.xml"))

assert not new_root.xpath("//w:br | //w:cr", namespaces=NS)

old_blocks = old_root.xpath("//w:p[w:pPr/w:shd]", namespaces=NS)
expected_lines = [line for block in old_blocks for line in original_lines(block)]
new_code_paragraphs = new_root.xpath("//w:p[w:pPr/w:shd]", namespaces=NS)
actual_lines = [paragraph_text(paragraph) for paragraph in new_code_paragraphs]
assert actual_lines == expected_lines

top_borders = new_root.xpath(
    "//w:p[w:pPr/w:shd]/w:pPr/w:pBdr/w:top", namespaces=NS
)
bottom_borders = new_root.xpath(
    "//w:p[w:pPr/w:shd]/w:pPr/w:pBdr/w:bottom", namespaces=NS
)
side_borders = new_root.xpath(
    "//w:p[w:pPr/w:shd and w:pPr/w:pBdr/w:left and w:pPr/w:pBdr/w:right]",
    namespaces=NS,
)
assert len(top_borders) == len(old_blocks)
assert len(bottom_borders) == len(old_blocks)
assert len(side_borders) == len(new_code_paragraphs)

expected_fonts = {
    "ascii": "Times New Roman",
    "hAnsi": "Times New Roman",
    "eastAsia": "宋体",
    "cs": "Times New Roman",
}
for fonts in new_root.xpath("//w:p[w:pPr/w:shd]//w:rFonts", namespaces=NS):
    for key, value in expected_fonts.items():
        assert fonts.get(attr(key)) == value, (key, fonts.get(attr(key)))

paragraphs = new_root.xpath("//w:body/w:p", namespaces=NS)
texts = [paragraph_text(paragraph) for paragraph in paragraphs]
result_index = next(i for i, text in enumerate(texts) if "实验结果截图" in text)
assert texts[result_index + 1] == ""

for forbidden in ("请插入截图", "此处插入", "提示：", "提示:"):
    assert forbidden not in "\n".join(texts)

print(f"Changed package parts: {changed_parts}")
print(f"Code blocks: {len(old_blocks)}")
print(f"Code paragraphs: {len(new_code_paragraphs)}")
print("Manual line breaks: 0")
print("Font mapping: 宋体 + Times New Roman")
print(f"Bordered code blocks: {len(top_borders)}")
print("Experiment-results placeholder paragraph: blank")
print(f"SHA-256: {hashlib.sha256(AFTER.read_bytes()).hexdigest().upper()}")
