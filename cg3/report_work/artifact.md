# 实验报告模板执行约定

## Reference

- Path: `C:\Users\10296\Downloads\实验1_WebGL绘制直线_实验报告.docx`
- SHA-256: `12F26848E1B891EB4F6E24AFCB2E60A93A3840FEACCD5657F3615471306C5952`
- Pages: 8
- Sections: 1
- Reference render: `D:\CG\cg3\report_work\template-reference-render-word`
- Style evidence: `D:\CG\cg3\report_work\template-style-evidence.json`

## Page system

- A4 portrait, 8.27 × 11.69 inches.
- Margins: top 1.00 in, bottom 1.00 in, left 1.25 in, right 1.25 in.
- One section, one column, no distinct first-page header/footer behavior.
- No visible header, footer, page number, table, drawing, field, footnote, endnote, or content control.

## Typography and paragraph roles

- Title: centered, 黑体 18 pt, bold, black; 12 pt space after.
- Metadata: 宋体 11 pt, 1.5 line spacing; first row 4 pt after, second row 10 pt after.
- Major section heading: 黑体 14 pt, bold, black; 8 pt before and 5 pt after.
- Numbered subsection: 黑体 12 pt, bold, black; 5 pt before and 5 pt after.
- Body: 宋体 11 pt, black, 1.5 line spacing, first-line indent 22 pt, 4 pt after.
- Purpose list and API labels: 宋体 11 pt, black, 1.5 line spacing; no first-line indent.
- API descriptions: 宋体 11 pt, black, 1.5 line spacing, first-line indent 22 pt, 3 pt after.
- Code block: Consolas 10 pt, single spacing, left indent 16 pt, 5 pt after, paragraph shading `F2F2F2`.
- Appendix code: Consolas 9 pt, 0.85 line spacing, left indent 16 pt, no space after, paragraph shading `F2F2F2`.
- All template paragraphs use the Normal style with direct formatting; those run and paragraph properties are design-authoritative.

## Components and content flow

1. Title and two metadata rows.
2. 实验目的 with four numbered statements.
3. 实验步骤 with nine implementation steps. Each step uses a subsection heading, explanatory paragraph, shaded code paragraph, and explanatory paragraph.
4. 实验涉及 API 调用 with seventeen API labels and seventeen indented descriptions.
5. 核心算法和技术细节 with four subsections and four shaded code examples.
6. 实验结果截图 section.
7. 附录 核心代码 with one long shaded code paragraph.

## Slot map

- `word/document.xml / w:document/w:body/w:p[1]`: rewrite title.
- Paragraphs 2–3: rewrite course/date metadata; preserve blank class/name/student-number fields.
- Paragraphs 4–8: rewrite experiment-purpose section and four numbered objectives.
- Paragraphs 9–45: rewrite experiment-steps section and nine four-paragraph implementation patterns.
- Paragraphs 46–80: rewrite API section and seventeen label/description pairs.
- Paragraphs 81–97: rewrite technical-details section and four documented subsection patterns.
- Paragraph 98: preserve section heading `五、实验结果截图`.
- Paragraph 99: intentionally blank so the user can add experimental results; do not add prompt or hint text.
- Paragraphs 100–101: preserve appendix heading role and rewrite the core-code paragraph.
- Preserve the final section properties and all paragraph/run properties while replacing only visible text content.

## Package preservation

- Editable part: `word/document.xml` only.
- Preserve-only parts and relationships: `[Content_Types].xml`, `_rels/.rels`, `docProps/core.xml`, `docProps/app.xml`, `word/_rels/document.xml.rels`, `word/styles.xml`, `word/stylesWithEffects.xml`, `word/settings.xml`, `word/webSettings.xml`, `word/fontTable.xml`, `word/theme/theme1.xml`, all `customXml` parts and relationships, `word/numbering.xml`, and `docProps/thumbnail.jpeg`.
- Baseline package inventory and hashes were recorded before authoring. Every preserve-only entry must remain byte-identical.

## Fidelity gates

- The reference DOCX must retain the recorded SHA-256 after authoring.
- A4 geometry, margins, one-section structure, fonts, font sizes, paragraph rhythm, gray code blocks, and title/heading hierarchy must remain source-derived.
- No hint text, small instructional text, comments, tracked changes, or placeholder prompt may be introduced.
- The experimental-results heading remains available, and its following paragraph remains blank for manual editing.
- Render every final page and inspect at full resolution for clipping, awkward page breaks, code overflow, and font substitution.
