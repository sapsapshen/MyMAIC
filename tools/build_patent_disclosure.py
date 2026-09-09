from __future__ import annotations

import re
import shutil
from pathlib import Path

from docx import Document
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor


REPO_ROOT = Path(__file__).resolve().parents[1]

def _resolve_source_dir() -> Path:
    outputs = REPO_ROOT / 'outputs'
    matches = [p for p in outputs.iterdir() if p.is_dir() and p.name.startswith('MyMAIC-AI')]
    for p in matches:
        if any('技术交底书' in f.name for f in p.glob('*.md')):
            return p
    return outputs / 'MyMAIC-AI课堂专利交底书'

SOURCE_DIR = _resolve_source_dir()

def _resolve_source_md() -> Path:
    for f in SOURCE_DIR.glob('*.md'):
        if '技术交底书' in f.name and '创新' not in f.name:
            return f
    raise FileNotFoundError('source md not found')

INNOVATION_SRC = SOURCE_DIR / '创新点归纳清单.md'
INNOVATION_DST = Path(r'D:\Coding\Patent\GPT5.5') / '创新点归纳清单.md'

FONT_CN = 'Microsoft YaHei'
FONT_BODY = 'Calibri'
BLUE = RGBColor(46, 116, 181)
DARK_BLUE = RGBColor(31, 77, 120)
INK = RGBColor(20, 31, 44)
MUTED = RGBColor(92, 105, 117)
LIGHT_FILL = 'F2F4F7'
CALLOUT_FILL = 'F4F6F9'
CODE_FILL = 'F7F8FA'


def set_cell_shading(cell, fill: str) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = tc_pr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tc_pr.append(shd)
    shd.set(qn("w:fill"), fill)


def set_cell_margins(cell, top=80, start=120, bottom=80, end=120) -> None:
    tc = cell._tc
    tc_pr = tc.get_or_add_tcPr()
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


def set_run_font(run, name=FONT_CN, size=None, color=None, bold=None, italic=None):
    run.font.name = name
    run._element.rPr.rFonts.set(qn("w:ascii"), FONT_BODY)
    run._element.rPr.rFonts.set(qn("w:hAnsi"), FONT_BODY)
    run._element.rPr.rFonts.set(qn("w:eastAsia"), name)
    if size is not None:
        run.font.size = Pt(size)
    if color is not None:
        run.font.color.rgb = color
    if bold is not None:
        run.bold = bold
    if italic is not None:
        run.italic = italic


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


def add_heading(doc: Document, text: str, level: int = 1):
    p = doc.add_heading(text, level=level)
    for run in p.runs:
        set_run_font(run, size={1: 16, 2: 13, 3: 12}.get(level, 11), color=BLUE if level < 3 else DARK_BLUE, bold=True)
    return p


def add_para(doc: Document, text: str = "", *, bold_prefix: str | None = None, style=None):
    p = doc.add_paragraph(style=style)
    p.paragraph_format.space_after = Pt(6)
    p.paragraph_format.line_spacing = 1.1
    if bold_prefix and text.startswith(bold_prefix):
        r = p.add_run(bold_prefix)
        set_run_font(r, bold=True)
        rest = text[len(bold_prefix):]
        if rest:
            rr = p.add_run(rest)
            set_run_font(rr)
    else:
        r = p.add_run(text)
        set_run_font(r)
    return p


def add_bullet(doc: Document, text: str, level: int = 0):
    p = doc.add_paragraph(style="List Bullet")
    p.paragraph_format.left_indent = Inches(0.5 + level * 0.25)
    p.paragraph_format.first_line_indent = Inches(-0.25)
    p.paragraph_format.space_after = Pt(6)
    p.paragraph_format.line_spacing = 1.167
    r = p.add_run(text)
    set_run_font(r)
    return p


def add_numbered(doc: Document, text: str):
    p = doc.add_paragraph(style="List Number")
    p.paragraph_format.left_indent = Inches(0.5)
    p.paragraph_format.first_line_indent = Inches(-0.25)
    p.paragraph_format.space_after = Pt(6)
    p.paragraph_format.line_spacing = 1.167
    r = p.add_run(text)
    set_run_font(r)
    return p


def add_callout(doc: Document, title: str, lines: list[str]):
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


def add_table(doc: Document, headers: list[str], rows: list[list[str]], widths: list[int]):
    table = doc.add_table(rows=1, cols=len(headers))
    table.style = "Table Grid"
    set_table_width(table, widths)
    hdr = table.rows[0].cells
    for i, h in enumerate(headers):
        set_cell_shading(hdr[i], LIGHT_FILL)
        p = hdr[i].paragraphs[0]
        p.paragraph_format.space_after = Pt(0)
        r = p.add_run(h)
        set_run_font(r, size=10.5, bold=True)
    for row in rows:
        cells = table.add_row().cells
        for i, text in enumerate(row):
            p = cells[i].paragraphs[0]
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.1
            r = p.add_run(text)
            set_run_font(r, size=10)
    set_table_width(table, widths)
    doc.add_paragraph()
    return table



def add_source_footer(section):
    footer = section.footer
    p = footer.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    r = p.add_run('MyMAIC 技术交底书 | 内部草稿版')
    set_run_font(r, size=9, color=MUTED)


def add_caption(doc: Document, text: str):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(2)
    p.paragraph_format.space_after = Pt(10)
    r = p.add_run(text)
    set_run_font(r, size=10, color=MUTED, italic=True)
    return p


def add_formula_block(doc: Document, lines: list[str]):
    table = doc.add_table(rows=1, cols=1)
    set_table_width(table, [9360])
    cell = table.cell(0, 0)
    set_cell_shading(cell, CODE_FILL)
    first = True
    for line in lines:
        if first:
            p = cell.paragraphs[0]
            first = False
        else:
            p = cell.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_after = Pt(2)
        r = p.add_run(line.strip())
        set_run_font(r, name='Consolas', size=10.5)
        r._element.rPr.rFonts.set(qn('w:eastAsia'), FONT_CN)
    doc.add_paragraph()


def clean_inline_math(text: str) -> str:
    text = re.sub(r'\\\((.+?)\\\)', r'\\1', text)
    reps = [
        (r'\mathrm{', ''), (r'\big(', '('), (r'\big)', ')'),
        (r'\Big(', '('), (r'\Big)', ')'), (r'\left(', '('), (r'\right)', ')'),
        (r'\cdot', '·'), (r'\times', '×'), (r'\in', '∈'), (r'\cup', '∪'),
        (r'\arg\max', 'argmax'), (r'^{\ast}', '*'), (r'^*', '*'), (r'\lambda', 'λ'),
    ]
    for a, b in reps:
        text = text.replace(a, b)
    text = text.replace('{', '').replace('}', '')
    return re.sub(r'\s+', ' ', text).strip()


def latex_block_to_plain(lines: list[str]) -> str:
    raw = ' '.join(x.strip() for x in lines if x.strip())
    raw = raw.replace(r'\arg\max', 'argmax')
    raw = raw.replace(r'_{\ast}', '*').replace(r'^{\ast}', '*')
    raw = raw.replace(r'\mathrm{', '').replace('}', '')
    for a, b in [(r'\Big(', '('), (r'\Big)', ')'), (r'\big(', '('), (r'\big)', ')'), (r'\left(', '('), (r'\right)', ')'), (r'\cdot', '·'), (r'\in', '∈'), (r'\cup', '∪'), (r'\lambda', 'λ'), (r'\sum', 'Σ'), (r'\max', 'max'), (r'\min', 'min')]:
        raw = raw.replace(a, b)
    raw = re.sub(r'\\[a-zA-Z]+', '', raw)
    raw = raw.replace('{', '').replace('}', '')
    return re.sub(r'\s+', ' ', raw).strip()


def parse_md_table(block_lines: list[str]):
    rows = []
    for line in block_lines:
        line = line.strip()
        if not line.startswith('|'):
            continue
        cells = [c.strip() for c in line.strip('|').split('|')]
        if cells and all(re.fullmatch(r':?-{3,}:?', c.replace(' ', '')) for c in cells):
            continue
        rows.append(cells)
    if len(rows) < 2:
        return None
    headers, body = rows[0], rows[1:]
    width = len(headers)
    body = [r + [''] * (width - len(r)) if len(r) < width else r[:width] for r in body]
    return headers, body


def even_widths(n: int, total: int = 9360):
    base = total // n
    widths = [base] * n
    widths[-1] += total - sum(widths)
    return widths


def smart_widths(headers, rows, total: int = 9360):
    n = len(headers)
    if n == 2: return [2600, 6760]
    if n == 3: return [1800, 3780, 3780]
    if n == 4: return [900, 1800, 4200, 2460]
    if n == 5: return [700, 1400, 2800, 2200, 2260]
    return even_widths(n, total)


def describe_mermaid(src: str, fig_index: int):
    lines = [ln.strip() for ln in src.splitlines() if ln.strip()]
    if any(ln.startswith('flowchart TB') for ln in lines):
        caption = '图{n} 系统分层架构图'.format(n=fig_index)
        narrative = 'ç³»ç»\x9fè\x87ªé¡¶å\x90\x91ä¸\x8bå\x88\x86ä¸ºä¸\x83å±\x82ï¼\x9aè¯¾å\xa0\x82é\x85\x8dç½®å±\x82 â\x86\x92 ç\x94\x9fæ\x88\x90ç¼\x96æ\x8e\x92å±\x82 â\x86\x92 Trace è¿\x90è¡\x8cæ\x97¶å±\x82 â\x86\x92 æ\x95\x99å\xad¦è´¨é\x87\x8fè\x81\x9aå\x90\x88å±\x82 â\x86\x92 ç\x9f¥è¯\x86ä¸\x8eç\x94»å\x83\x8få±\x82 â\x86\x92 ä¸ªæ\x80§å\x8c\x96è¾\x85å¯¼å±\x82 â\x86\x92 å¤\x9aæ¨¡æ\x80\x81äº¤ä»\x98å±\x82ã\x80\x82é\x85\x8dç½®ä¸\x8eç\x94\x9fæ\x88\x90ç»\x93æ\x9e\x9cè¿\x9bå\x85¥ Traceï¼\x9bTrace ä¸\x8eç\x9f¥è¯\x86/ç\x94»å\x83\x8få\x8f\x8cå\x90\x91äº¤äº\x92ï¼\x9bè\x81\x9aå\x90\x88ç»\x93æ\x9e\x9cæ\x8c\x81ä¹\x85å\x8c\x96å\x90\x8eé©±å\x8a¨è¾\x85å¯¼ä¸\x8eå¤\x9aæ¨¡æ\x80\x81å·¥å\x85·ã\x80\x82'
        headers = ['层级 / 节点', '说明']
        rows = [['L1 课堂配置层', 'CourseDraft（教学主题/语言/材料）、agentConfig（角色模式与选择）、语音/视频/搜索开关'], ['L2 生成编排层', '场景/摘要/视觉包生成、buildClassroomPayload 结构化载荷、SSE generate-classroom/stream、Quiz/PBL/Interactive 扩展载荷'], ['L3 Trace 运行时层', 'Planner 规划 thinking、Tool 调用与执行、Responder 角色回复、AgentRun / AgentTraceEvent'], ['L4 教学质量聚合层', 'getCandidateReplies 排除学生角色、TIER_1/2/3 分级遴选、buildFallbackAggregation 角色优先级兜底'], ['L5 知识与画像层', 'Knowledge Hub 分块/索引/检索、LearnerProfile 画像、AgentMemory / SessionRecord'], ['L6 个性化辅导层', 'TutorBot 能力切换、诊断/练习/深度研究/苏格拉底、Student Navigator / Co-Writer'], ['L7 多模态交付层', '结构化 Deck/PPT、TTS 旁白音频、本地视频管线 activeEngine、指纹去重复用缓存']]
        return caption, headers, rows, narrative
    if any(ln.startswith('flowchart LR') for ln in lines):
        caption = '图{n} 端到端主流程示意图'.format(n=fig_index)
        narrative = 'ç\x94¨æ\x88·æ\x8f\x90äº¤ CourseDraft å\x90\x8eï¼\x8cç»\x8f SSE ç\x94\x9fæ\x88\x90è¯¾å\xa0\x82è½½è\x8d·å¹¶è¿\x9bå\x85¥è¯¾å\xa0\x82å£³/è\x84\x9aæ\x9c¬ç¼\x96æ\x8e\x92ï¼\x9bå\xad¦ä¹\xa0è\x80\x85æ\x8f\x90é\x97®è§¦å\x8f\x91å¤\x9aè§\x92è\x89² Trace Runtimeï¼\x8cå\x8f¯é\x80\x89 Knowledge Hub æ£\x80ç´¢å¹¶æ³¨å\x85¥ LearnerProfile/AgentMemoryï¼\x9bTIER è\x81\x9aå\x90\x88é\x81´é\x80\x89æ\x9c\x80ç»\x88ç\xad\x94å¤\x8då¹¶æ\x8c\x81ä¹\x85å\x8c\x96ä¸º ClassroomInteractionSessionï¼\x9bä¼\x9aè¯\x9då\x8f¯æ\x9b´æ\x96°ç\x94»å\x83\x8fä¸\x8eå°±ç»ªåº¦ï¼\x8cå¹¶é©±å\x8a¨ TutorBot è¯¾å\x90\x8eè¾\x85å¯¼ï¼\x9bç\x94\x9fæ\x88\x90ä¾§å\x8f¯å¹¶è¡\x8cè§¦å\x8f\x91 PPT/TTS/è§\x86é¢\x91ä»»å\x8a¡ã\x80\x82'
        headers = ['步骤', '说明']
        rows = [['1', '用户提交 CourseDraft'], ['2', 'SSE 生成课堂载荷'], ['3', '课堂壳预演 / 脚本编排'], ['4', '学习者提问 → 多角色 Trace Runtime'], ['5', '可选 Knowledge Hub 检索；注入 LearnerProfile / AgentMemory'], ['6', 'TIER 聚合遴选最终答复'], ['7', '持久化 ClassroomInteractionSession'], ['8', '更新画像与就绪度；TutorBot 课后辅导'], ['9', '可选 PPT/TTS/视频管线；Navigator / Co-Writer / 分层练习']]
        return caption, headers, rows, narrative
    nodes = []
    for ln in lines:
        nodes.extend(re.findall(r'\[([^\]]+)\]', ln))
    uniq = list(dict.fromkeys(nodes))
    caption = '图{n} 流程图（文字转写）'.format(n=fig_index)
    narrative = '本图描述系统关键节点与数据流关系（由 Mermaid 流程图转写为文字说明）。'
    headers = ['序号', '节点']
    rows = [[str(i+1), n] for i, n in enumerate(uniq)] or [['-', '(empty)']]
    return caption, headers, rows, narrative


META_KEYS = ['发明名称', '专利类型', '发明人信息', '交底单位 / 项目', '交底日期', '交底说明']


def extract_front_matter(lines):
    meta = {}
    i = 0
    while i < len(lines) and not lines[i].startswith('**'):
        i += 1
    while i < len(lines):
        line = lines[i].strip()
        if line.startswith('---'):
            return meta, i + 1
        m = re.match(r'\*\*(.+?)\*\*[：:]\s*(.*)$', line)
        if m:
            meta[m.group(1).strip()] = m.group(2).strip()
        i += 1
    return meta, i


def strip_md_emphasis(text: str) -> str:
    text = re.sub(r'\*\*(.+?)\*\*', r'\1', text)
    text = re.sub(r'`([^`]+)`', r'\1', text)
    text = clean_inline_math(text)
    return text


def skip_section_until_next_h2(lines, start):
    i = start + 1
    while i < len(lines) and not lines[i].startswith('## '):
        i += 1
    return i


def build_doc():
    source_md = _resolve_source_md()
    md = source_md.read_text(encoding='utf-8')
    lines = md.splitlines()
    doc = Document()
    style_doc(doc)
    add_source_footer(doc.sections[0])

    title = doc.add_paragraph()
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    title.paragraph_format.space_after = Pt(4)
    r = title.add_run('中国发明专利技术交底书')
    set_run_font(r, size=22, color=INK, bold=True)

    default_title = '一种基于可追踪多智能体协同与教学质量聚合的AI课堂生成与个性化辅导方法及系统'
    meta, body_start = extract_front_matter(lines)
    case_title = meta.get('发明名称', default_title)

    subtitle = doc.add_paragraph()
    subtitle.alignment = WD_ALIGN_PARAGRAPH.CENTER
    subtitle.paragraph_format.space_after = Pt(14)
    r = subtitle.add_run(case_title)
    set_run_font(r, size=12.5, color=MUTED)

    meta_rows = [[k, meta[k]] for k in META_KEYS if k in meta]
    if not meta_rows:
        meta_rows = [['发明名称', case_title], ['专利类型', '发明'], ['交底单位 / 项目', 'MyMAIC（aristAI）AI 原生课堂生成与交互平台'], ['交底日期', '2026-07-09']]
    add_table(doc, ['项目', '内容'], meta_rows, [2200, 7160])

    notes_lines = []
    i = body_start
    while i < len(lines):
        if lines[i].strip().startswith('## ' + '注意事项'):
            j = i + 1
            while j < len(lines) and not lines[j].startswith('## '):
                ln = lines[j].strip()
                if re.match(r'^\d+\.', ln):
                    notes_lines.append(strip_md_emphasis(ln))
                j += 1
            break
        i += 1
    if notes_lines:
        add_callout(doc, '注意事项 / 交底摘要', notes_lines)

    i = body_start
    while i < len(lines):
        if lines[i].strip().startswith('## ' + '注意事项'):
            i = skip_section_until_next_h2(lines, i)
            break
        if lines[i].startswith('## '):
            break
        i += 1

    fig_index = 0
    formula_index = 0

    while i < len(lines):
        stripped = lines[i].strip()
        if not stripped:
            i += 1; continue
        if stripped.startswith('<!--'):
            i += 1; continue
        if stripped.startswith('#'):
            m = re.match(r'^(#{1,6})\s+(.*)$', stripped)
            if m:
                level = len(m.group(1))
                text = strip_md_emphasis(m.group(2))
                if level == 1 and '技术交底书' in text:
                    i += 1; continue
                add_heading(doc, text, level=min(level, 3))
                i += 1; continue
        if stripped.startswith('```'):
            lang = stripped[3:].strip().lower()
            i += 1
            block = []
            while i < len(lines) and not lines[i].strip().startswith('```'):
                block.append(lines[i]); i += 1
            if i < len(lines): i += 1
            if lang == 'mermaid':
                fig_index += 1
                caption, headers, rows, narrative = describe_mermaid('\n'.join(block), fig_index)
                add_para(doc, narrative)
                add_table(doc, headers, rows, smart_widths(headers, rows))
                add_caption(doc, caption + '（由 Mermaid 流程图转写，便于专利文本审阅）')
            else:
                add_formula_block(doc, block or [''])
            continue
        if stripped == '\\[' or stripped.startswith('\\['):
            math_lines = []
            if stripped == '\\[':
                i += 1
                while i < len(lines) and lines[i].strip() != '\\]':
                    math_lines.append(lines[i]); i += 1
                if i < len(lines): i += 1
            else:
                rest_line = stripped[2:]
                if rest_line.endswith('\\]'):
                    math_lines.append(rest_line[:-2]); i += 1
                else:
                    math_lines.append(rest_line); i += 1
                    while i < len(lines) and lines[i].strip() != '\\]':
                        math_lines.append(lines[i]); i += 1
                    if i < len(lines): i += 1
            formula_index += 1
            plain = latex_block_to_plain(math_lines)
            add_para(doc, '公式' + f' {formula_index}：')
            add_formula_block(doc, [plain or ' '.join(math_lines)])
            add_caption(doc, '公式 {n}（Unicode / LaTeX 转写文本）'.format(n=formula_index))
            continue
        if stripped.startswith('|'):
            block = []
            while i < len(lines) and lines[i].strip().startswith('|'):
                block.append(lines[i]); i += 1
            parsed = parse_md_table(block)
            if parsed:
                headers, body = parsed
                headers = [strip_md_emphasis(h) for h in headers]
                body = [[strip_md_emphasis(c) for c in row] for row in body]
                add_table(doc, headers, body, smart_widths(headers, body))
            continue
        mnum = re.match(r'^(\d+)\.\s+(.*)$', stripped)
        if mnum:
            add_numbered(doc, strip_md_emphasis(mnum.group(2))); i += 1; continue
        mbul = re.match(r'^[-*]\s+(.*)$', stripped)
        if mbul:
            add_bullet(doc, strip_md_emphasis(mbul.group(1))); i += 1; continue
        if re.fullmatch(r'-{3,}', stripped):
            i += 1; continue
        text = strip_md_emphasis(stripped)
        bm = re.match(r'^([^：:]{1,20}[：:])(.*)$', text)
        if bm and len(bm.group(1)) <= 12:
            p = doc.add_paragraph()
            p.paragraph_format.space_after = Pt(6)
            p.paragraph_format.line_spacing = 1.15
            r1 = p.add_run(bm.group(1)); set_run_font(r1, bold=True)
            r2 = p.add_run(bm.group(2)); set_run_font(r2)
        else:
            add_para(doc, text)
        i += 1

    add_heading(doc, '附：文档生成说明', 1)
    add_para(doc, 'æ\x9c¬ DOCX ç\x94± tools/build_patent_disclosure.py æ\xa0¹æ\x8d®å\x90\x88å¹¶å\x90\x8eç\x9a\x84 Markdown æ\x8a\x80æ\x9c¯äº¤åº\x95ä¹¦è\x87ªå\x8a¨ç\x94\x9fæ\x88\x90ï¼\x8cæ¶µç\x9b\x96 Hy3ï¼\x88å¤\x9aè§\x92è\x89²å\x8d\x8få\x90\x8c/TIER è\x81\x9aå\x90\x88/ç»\x93æ\x9e\x84å\x8c\x96è½½è\x8d·ï¼\x89ã\x80\x81GPT5.5ï¼\x88Trace Runtime/å\x8f\x8cå¹³é\x9d¢é\x97\xadç\x8e¯/Knowledge Hub/å\xad¦ä¹\xa0è\x80\x85ç\x94»å\x83\x8f/æ\x9c¬å\x9c°å¤\x9aæ¨¡æ\x80\x81ï¼\x89ä¸\x8eä»£ç\xa0\x81ç»\x86è\x8a\x82ï¼\x88Support Cardã\x80\x81Navigatorã\x80\x81Co-Writerã\x80\x81Deep Researchã\x80\x81Interactive sanitizeã\x80\x81PBL é\x87\x8cç¨\x8bç¢\x91ç\xad\x89ï¼\x89ã\x80\x82æµ\x81ç¨\x8bå\x9b¾ä»¥æ\x96\x87å\xad\x97ä¸\x8eè¡¨æ\xa0¼è½¬å\x86\x99ï¼\x8cå\x85¬å¼\x8fä»¥ Unicode/LaTeX è½¬å\x86\x99æ\x96\x87æ\x9c¬å\x91\x88ç\x8e°ï¼\x8cä¾¿äº\x8eä¸\x93å\x88©ä»£ç\x90\x86äººå®¡é\x98\x85ä¸\x8eæ\x94¹å\x86\x99ã\x80\x82')

    out1 = SOURCE_DIR / (source_md.stem + '.docx')
    out2 = Path(r'D:\Coding\Patent\GPT5.5') / (source_md.stem + '.docx')
    out1.parent.mkdir(parents=True, exist_ok=True)
    out2.parent.mkdir(parents=True, exist_ok=True)
    doc.save(out1)
    shutil.copy2(out1, out2)
    if INNOVATION_SRC.exists():
        shutil.copy2(INNOVATION_SRC, INNOVATION_DST)
    return [out1, out2, INNOVATION_DST]


if __name__ == '__main__':
    paths = build_doc()
    for p in paths:
        if p.exists():
            print(f'{p.resolve()} | {p.stat().st_size} bytes')
        else:
            print(f'MISSING: {p}')
