from docx import Document
from docx.oxml.ns import qn


REFERENCE = r"C:\Users\10296\Downloads\实验1_WebGL绘制直线_实验报告.docx"
INDICES = [0, 1, 2, 3, 4, 9, 10, 11, 12, 45, 46, 47, 80, 81, 82, 84, 97, 98, 99, 100]


def value(obj, name):
    item = getattr(obj, name, None)
    return str(item) if item is not None else "None"


doc = Document(REFERENCE)
for index in INDICES:
    paragraph = doc.paragraphs[index]
    fmt = paragraph.paragraph_format
    shading = paragraph._p.pPr.find(qn("w:shd")) if paragraph._p.pPr is not None else None
    print(f"\nP{index} text={paragraph.text[:70]!r}")
    print(
        " paragraph",
        f"align={paragraph.alignment}",
        f"left={value(fmt, 'left_indent')}",
        f"first={value(fmt, 'first_line_indent')}",
        f"before={value(fmt, 'space_before')}",
        f"after={value(fmt, 'space_after')}",
        f"line={value(fmt, 'line_spacing')}",
        f"keep_next={value(fmt, 'keep_with_next')}",
        f"shading={shading.get(qn('w:fill')) if shading is not None else None}",
    )
    for run_index, run in enumerate(paragraph.runs[:6]):
        fonts = run._r.rPr.rFonts if run._r.rPr is not None else None
        print(
            f"  R{run_index} text={run.text[:35]!r}",
            f"name={run.font.name}",
            f"eastAsia={fonts.get(qn('w:eastAsia')) if fonts is not None else None}",
            f"ascii={fonts.get(qn('w:ascii')) if fonts is not None else None}",
            f"size={run.font.size.pt if run.font.size else None}",
            f"bold={run.bold}",
            f"italic={run.italic}",
            f"color={run.font.color.rgb if run.font.color and run.font.color.rgb else None}",
        )
