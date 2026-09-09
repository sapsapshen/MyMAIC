from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
import re

from docx import Document
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor


OUT_DIR = Path("outputs") / "MyMAIC-AI课堂专利交底书"
MAIN_MD = OUT_DIR / "一种基于可追踪多智能体协同与教学质量聚合的AI课堂生成与个性化辅导方法及系统_技术交底书.md"
INNOVATION_MD = OUT_DIR / "创新点归纳清单.md"
OUT_PATH = OUT_DIR / "一种基于可追踪多智能体协同与教学质量聚合的AI课堂生成与个性化辅导方法及系统_中国发明专利技术交底书.docx"

FONT_CN = "Microsoft YaHei"
FONT_BODY = "Calibri"
MONO = "Consolas"
BLUE = RGBColor(46, 116, 181)
DARK_BLUE = RGBColor(31, 77, 120)
INK = RGBColor(20, 31, 44)
MUTED = RGBColor(92, 105, 117)
LIGHT_FILL = "F2F4F7"
CALLOUT_FILL = "F4F6F9"


@dataclass
class FenceBlock:
    language: str
    lines: list[str]


def set_run_font(run, name=FONT_CN, size=None, color=None, bold=None, italic=None):
    run.font.name = name
    run._element.rPr.rFonts.set(qn("w:ascii"), FONT_BODY if name == FONT_CN else name)
    run._element.rPr.rFonts.set(qn("w:hAnsi"), FONT_BODY if name == FONT_CN else name)
    run._element.rPr.rFonts.set(qn("w:eastAsia"), name if name != MONO else FONT_CN)
    if size is not None:
        run.font.size = Pt(size)
    if color is not None:
        run.font.color.rgb = color
    if bold is not None:
        run.bold = bold
    if italic is not None:
        run.italic = italic


def normalize_text(text: str) -> str:
    text = text.replace("`", "")
    text = text.replace(r"\[", "").replace(r"\]", "")
    text = text.replace(r"\(", "").replace(r"\)", "")
    text = text.replace(r"\times", "x")
    text = text.replace(r"\cdot", "·")
    text = text.replace(r"\ge", ">=")
    text = text.replace(r"\le", "<=")
    text = text.replace(r"\forall", "forall")
    text = text.replace(r"\exists", "exists")
    text = text.replace(r"\cup", "U")
    text = text.replace(r"\wedge", "and")
    text = text.replace(r"\Delta", "Delta")
    text = text.replace(r"\lambda", "lambda")
    text = text.replace(r"\alpha", "alpha")
    text = text.replace(r"\beta", "beta")
    text = re.sub(r"\\mathrm\{([^}]*)\}", r"\1", text)
    text = re.sub(r"\\mathcal\{([^}]*)\}", r"\1", text)
    text = re.sub(r"\\text\{([^}]*)\}", r"\1", text)
    text = re.sub(r"\\frac\{([^}]*)\}\{([^}]*)\}", r"(\1)/(\2)", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def set_cell_shading(cell, fill: str) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = tc_pr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tc_pr.append(shd)
    shd.set(qn("w:fill"), fill)


def set_cell_margins(cell, top=80, start=120, bottom=80, end=120) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    tc_mar = tc_pr.first_child_found_in("w:tcMar")
    if tc_mar is None:
        tc_mar = OxmlElement("w:tcMar")
        tc_pr.append(tc_mar)
    for margin_name, value in (("top", top), ("start", start), ("bottom", bottom), ("end", end)):
        node = tc_mar.find(qn(f"w:{margin_name}"))
        if node is None:
            node = OxmlElement(f"w:{margin_name}")
            tc_mar.append(node)
        node.set(qn("w:w"), str(value))
        node.set(qn("w:type"), "dxa")


def set_table_width(table, widths):
    table.autofit = False
    table.alignment = WD_TABLE_ALIGNMENT.LEFT
    tbl = table._tbl
    tbl_pr = tbl.tblPr
    tbl_w = tbl_pr.find(qn("w:tblW"))
    if tbl_w is None:
        tbl_w = OxmlElement("w:tblW")
        tbl_pr.append(tbl_w)
    tbl_w.set(qn("w:w"), str(sum(widths)))
    tbl_w.set(qn("w:type"), "dxa")

    tbl_ind = tbl_pr.find(qn("w:tblInd"))
    if tbl_ind is None:
        tbl_ind = OxmlElement("w:tblInd")
        tbl_pr.append(tbl_ind)
    tbl_ind.set(qn("w:w"), "120")
    tbl_ind.set(qn("w:type"), "dxa")

    grid = tbl.find(qn("w:tblGrid"))
    if grid is None:
        grid = OxmlElement("w:tblGrid")
        tbl.insert(0, grid)
    for child in list(grid):
        grid.remove(child)
    for width in widths:
        col = OxmlElement("w:gridCol")
        col.set(qn("w:w"), str(width))
        grid.append(col)

    for row in table.rows:
        for idx, cell in enumerate(row.cells):
            width = widths[idx]
            cell.width = Inches(width / 1440)
            tc_pr = cell._tc.get_or_add_tcPr()
            tc_w = tc_pr.find(qn("w:tcW"))
            if tc_w is None:
                tc_w = OxmlElement("w:tcW")
                tc_pr.append(tc_w)
            tc_w.set(qn("w:w"), str(width))
            tc_w.set(qn("w:type"), "dxa")
            set_cell_margins(cell)
            cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER


def style_doc(doc: Document) -> None:
    sec = doc.sections[0]
    sec.top_margin = Inches(1)
    sec.bottom_margin = Inches(1)
    sec.left_margin = Inches(1)
    sec.right_margin = Inches(1)
    sec.header_distance = Inches(0.492)
    sec.footer_distance = Inches(0.492)

    normal = doc.styles["Normal"]
    normal.font.name = FONT_CN
    normal._element.rPr.rFonts.set(qn("w:eastAsia"), FONT_CN)
    normal.font.size = Pt(11)
    normal.font.color.rgb = INK
    normal.paragraph_format.space_after = Pt(6)
    normal.paragraph_format.line_spacing = 1.1

    for style_name, size, color, before, after in [
        ("Heading 1", 16, BLUE, 16, 8),
        ("Heading 2", 13, BLUE, 12, 6),
        ("Heading 3", 12, DARK_BLUE, 8, 4),
    ]:
        st = doc.styles[style_name]
        st.font.name = FONT_CN
        st._element.rPr.rFonts.set(qn("w:eastAsia"), FONT_CN)
        st.font.size = Pt(size)
        st.font.color.rgb = color
        st.font.bold = True
        st.paragraph_format.space_before = Pt(before)
        st.paragraph_format.space_after = Pt(after)
        st.paragraph_format.line_spacing = 1.1


def add_footer(section):
    footer = section.footer
    p = footer.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    r = p.add_run("MyMAIC 专利申请技术交底材料")
    set_run_font(r, size=9, color=MUTED)


def parse_table_row(line: str) -> list[str]:
    cells = [normalize_text(cell.strip()) for cell in line.strip().strip("|").split("|")]
    return cells


def is_table_separator(line: str) -> bool:
    stripped = line.strip()
    if not (stripped.startswith("|") and stripped.endswith("|")):
        return False
    cells = parse_table_row(stripped)
    return all(re.fullmatch(r":?-{3,}:?", cell) for cell in cells)


def column_widths(rows: list[list[str]]) -> list[int]:
    count = max(len(row) for row in rows)
    presets = {
        2: [1900, 7460],
        3: [1200, 3000, 5160],
        4: [900, 1200, 3500, 3760],
        5: [700, 900, 1800, 2800, 3160],
    }
    if count in presets:
        return presets[count]
    base = 9360 // count
    widths = [base] * count
    widths[-1] += 9360 - sum(widths)
    return widths


def add_styled_table(doc: Document, rows: list[list[str]]) -> None:
    if not rows:
        return
    widths = column_widths(rows)
    table = doc.add_table(rows=1, cols=len(rows[0]))
    table.style = "Table Grid"
    set_table_width(table, widths)
    for i, text in enumerate(rows[0]):
        cell = table.rows[0].cells[i]
        set_cell_shading(cell, LIGHT_FILL)
        p = cell.paragraphs[0]
        p.paragraph_format.space_after = Pt(0)
        r = p.add_run(text)
        set_run_font(r, size=10.5, bold=True)
    for row in rows[1:]:
        cells = table.add_row().cells
        for i, text in enumerate(row):
            p = cells[i].paragraphs[0]
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.1
            r = p.add_run(text)
            set_run_font(r, size=10)
    set_table_width(table, widths)
    doc.add_paragraph()


def add_callout(doc: Document, title: str, lines: list[str]) -> None:
    table = doc.add_table(rows=1, cols=1)
    set_table_width(table, [9360])
    cell = table.cell(0, 0)
    set_cell_shading(cell, CALLOUT_FILL)
    p = cell.paragraphs[0]
    p.paragraph_format.space_after = Pt(4)
    r = p.add_run(title)
    set_run_font(r, size=11, color=DARK_BLUE, bold=True)
    for line in lines:
        pp = cell.add_paragraph()
        pp.paragraph_format.space_after = Pt(2)
        rr = pp.add_run(line)
        set_run_font(rr, size=10.5)
    doc.add_paragraph()


def add_plain_paragraph(doc: Document, text: str, *, center: bool = False, mono: bool = False) -> None:
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(6)
    p.paragraph_format.line_spacing = 1.1
    if center:
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run(normalize_text(text))
    set_run_font(r, name=MONO if mono else FONT_CN, size=10.5 if mono else 11)


def add_bullet(doc: Document, text: str) -> None:
    p = doc.add_paragraph(style="List Bullet")
    p.paragraph_format.left_indent = Inches(0.5)
    p.paragraph_format.first_line_indent = Inches(-0.25)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.line_spacing = 1.15
    r = p.add_run(normalize_text(text))
    set_run_font(r)


def add_numbered(doc: Document, label: str, text: str) -> None:
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Inches(0.25)
    p.paragraph_format.first_line_indent = Inches(0)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.line_spacing = 1.15
    rr = p.add_run(f"{label}. ")
    set_run_font(rr, bold=True)
    r = p.add_run(normalize_text(text))
    set_run_font(r)


def add_blockquote(doc: Document, text: str) -> None:
    table = doc.add_table(rows=1, cols=1)
    set_table_width(table, [9360])
    cell = table.cell(0, 0)
    set_cell_shading(cell, "FAFBFC")
    p = cell.paragraphs[0]
    r = p.add_run(normalize_text(text))
    set_run_font(r, size=10.5, color=MUTED, italic=True)
    doc.add_paragraph()


def split_fences(lines: list[str]) -> list[str | FenceBlock]:
    blocks: list[str | FenceBlock] = []
    in_fence = False
    fence_language = ""
    fence_lines: list[str] = []
    for line in lines:
        if line.startswith("```"):
            if not in_fence:
                in_fence = True
                fence_language = line[3:].strip().lower()
                fence_lines = []
            else:
                blocks.append(FenceBlock(fence_language, fence_lines[:]))
                in_fence = False
                fence_language = ""
                fence_lines = []
            continue
        if in_fence:
            fence_lines.append(line.rstrip("\n"))
        else:
            blocks.append(line.rstrip("\n"))
    if in_fence and fence_lines:
        blocks.append(FenceBlock(fence_language, fence_lines[:]))
    return blocks


def render_markdown(doc: Document, text: str, *, heading_offset: int = 0, section_callout: str | None = None) -> None:
    if section_callout:
        add_callout(doc, section_callout, ["本节内容根据项目现有技术资料整理生成，用于中国发明专利申请前的技术交底与撰稿准备。"])

    blocks = split_fences(text.splitlines())
    i = 0
    while i < len(blocks):
        block = blocks[i]
        if isinstance(block, FenceBlock):
            if block.language == "mermaid":
                add_callout(doc, "附图草案说明", ["检测到 Mermaid 流程/架构图源代码；正式申请时建议代理师据此绘制专利附图。"])
            elif block.language:
                add_callout(doc, f"{block.language.upper()} 内容", block.lines[:12] + (["..."] if len(block.lines) > 12 else []))
            else:
                for line in block.lines:
                    if line.strip():
                        add_plain_paragraph(doc, line, mono=True)
            i += 1
            continue

        line = block.strip()
        if not line or line == "---" or line.startswith("<!--"):
            i += 1
            continue

        if line.startswith("#"):
            level = len(line) - len(line.lstrip("#"))
            text_value = line[level:].strip()
            p = doc.add_heading(text_value, level=min(level + heading_offset, 3))
            for run in p.runs:
                set_run_font(
                    run,
                    size={1: 16, 2: 13, 3: 12}.get(min(level + heading_offset, 3), 11),
                    color=BLUE if min(level + heading_offset, 3) < 3 else DARK_BLUE,
                    bold=True,
                )
            i += 1
            continue

        if line.startswith(">"):
            add_blockquote(doc, line.lstrip(">").strip())
            i += 1
            continue

        if re.match(r"^\d+\.\s+", line):
            match = re.match(r"^(\d+)\.\s+(.*)$", line)
            assert match is not None
            add_numbered(doc, match.group(1), match.group(2))
            i += 1
            continue

        if line.startswith("- "):
            add_bullet(doc, line[2:].strip())
            i += 1
            continue

        if line.startswith("|") and line.endswith("|") and i + 1 < len(blocks):
            next_block = blocks[i + 1]
            if isinstance(next_block, str) and is_table_separator(next_block):
                rows = [parse_table_row(line)]
                i += 2
                while i < len(blocks):
                    candidate = blocks[i]
                    if not isinstance(candidate, str):
                        break
                    candidate_line = candidate.strip()
                    if not (candidate_line.startswith("|") and candidate_line.endswith("|")):
                        break
                    rows.append(parse_table_row(candidate_line))
                    i += 1
                add_styled_table(doc, rows)
                continue

        if line.startswith("**") and "**：" in line:
            add_plain_paragraph(doc, line.replace("**", ""))
            i += 1
            continue

        if line.startswith(r"\["):
            formula_lines = [line]
            i += 1
            while i < len(blocks):
                candidate = blocks[i]
                if not isinstance(candidate, str):
                    break
                formula_lines.append(candidate.strip())
                if candidate.strip().endswith(r"\]"):
                    i += 1
                    break
                i += 1
            add_plain_paragraph(doc, " ".join(formula_lines), center=True, mono=True)
            continue

        add_plain_paragraph(doc, line)
        i += 1


def build_doc() -> Path:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    doc = Document()
    style_doc(doc)
    add_footer(doc.sections[0])

    title = doc.add_paragraph()
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    title.paragraph_format.space_after = Pt(4)
    r = title.add_run("中国发明专利申请技术交底书")
    set_run_font(r, size=22, color=INK, bold=True)

    subtitle = doc.add_paragraph()
    subtitle.alignment = WD_ALIGN_PARAGRAPH.CENTER
    subtitle.paragraph_format.space_after = Pt(14)
    r = subtitle.add_run("MyMAIC / aristAI AI 原生课堂生成与个性化辅导系统")
    set_run_font(r, size=13, color=MUTED)

    render_markdown(
        doc,
        MAIN_MD.read_text(encoding="utf-8"),
        heading_offset=0,
        section_callout="主文档",
    )

    doc.add_page_break()
    appendix = doc.add_heading("附录：创新点归纳清单", level=1)
    for run in appendix.runs:
        set_run_font(run, size=16, color=BLUE, bold=True)
    render_markdown(doc, INNOVATION_MD.read_text(encoding="utf-8"), heading_offset=1)

    doc.save(OUT_PATH)
    return OUT_PATH.resolve()


if __name__ == "__main__":
    print(build_doc())
