#!/usr/bin/env python3
"""
Gera o modelo de cronograma de obra que o site oferece para baixar: Excel, PDF e
a imagem de prévia, em public/modelos/.

No Excel, a pessoa escreve a semana de início e a duração de cada etapa e a barra
se pinta sozinha (formatação condicional). O exemplo já vem preenchido.

    python3 apps/marketing/scripts/modelo-cronograma-de-obra.py
"""

import importlib.util
import subprocess
from pathlib import Path
from xml.sax.saxutils import escape

# Reaproveita o empacotador de arquivos do Office e o gerador de PDF do diário.
_spec = importlib.util.spec_from_file_location("diario", Path(__file__).with_name("modelo-diario-de-obra.py"))
diario = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(diario)

NOME = "modelo-cronograma-de-obra"
TITULO = "Cronograma de obra"
INSTRUCAO = "Escreva a semana de início e a duração de cada etapa: a barra se pinta sozinha."
SEMANAS = 24

# (etapa, semana de início, duração em semanas). Exemplo hipotético de uma casa.
ETAPAS = [
    ("Serviços preliminares", 1, 2),
    ("Fundações", 3, 3),
    ("Estrutura", 6, 5),
    ("Alvenaria", 9, 4),
    ("Cobertura", 12, 2),
    ("Instalações elétricas e hidráulicas", 11, 6),
    ("Revestimentos", 15, 5),
    ("Esquadrias", 18, 2),
    ("Pintura", 20, 4),
    ("Limpeza e entrega", 24, 1),
]
LINHAS_LIVRES = 5


def coluna(n):
    """1 → A, 27 → AA."""
    letras = ""
    while n:
        n, resto = divmod(n - 1, 26)
        letras = chr(65 + resto) + letras
    return letras


# Estilos: 0 texto, 1 título, 2 cabeçalho, 3 célula, 4 célula centralizada.
ESTILOS = (
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
    '<fonts count="3"><font><sz val="10"/><name val="Arial"/></font>'
    '<font><b/><sz val="16"/><name val="Arial"/></font>'
    '<font><b/><sz val="10"/><name val="Arial"/></font></fonts>'
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'
    '<fill><patternFill patternType="solid"><fgColor rgb="FFEEEEEE"/></patternFill></fill></fills>'
    '<borders count="2"><border/><border>'
    + "".join(f'<{l} style="thin"><color rgb="FFBBBBBB"/></{l}>' for l in ("left", "right", "top", "bottom"))
    + "</border></borders>"
    '<cellStyleXfs count="1"><xf/></cellStyleXfs>'
    '<cellXfs count="5"><xf/>'
    '<xf fontId="1" applyFont="1"/>'
    '<xf fontId="2" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>'
    '<xf borderId="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>'
    '<xf borderId="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'
    "</cellXfs>"
    '<dxfs count="1"><dxf><fill><patternFill patternType="solid"><bgColor rgb="FF3F7D20"/></patternFill></fill></dxf></dxfs>'
    "</styleSheet>"
)


def _texto(ref, valor, estilo):
    if valor == "":
        return f'<c r="{ref}" s="{estilo}"/>'
    if isinstance(valor, int):
        return f'<c r="{ref}" s="{estilo}"><v>{valor}</v></c>'
    return f'<c r="{ref}" s="{estilo}" t="inlineStr"><is><t>{escape(valor)}</t></is></c>'


def gerar_xlsx(destino):
    fixas = ["Etapa", "Responsável", "Início (semana)", "Duração (semanas)"]
    primeira, ultima = coluna(len(fixas) + 1), coluna(len(fixas) + SEMANAS)
    linhas = [
        f'<row r="1" ht="24" customHeight="1">{_texto("A1", TITULO, 1)}</row>',
        f'<row r="2">{_texto("A2", INSTRUCAO, 0)}</row>',
    ]
    cabecalho = fixas + list(range(1, SEMANAS + 1))
    celulas = "".join(_texto(f"{coluna(i)}4", v, 2) for i, v in enumerate(cabecalho, 1))
    linhas.append(f'<row r="4" ht="30" customHeight="1">{celulas}</row>')
    dados = [(e, "", i, d) for e, i, d in ETAPAS] + [("", "", "", "")] * LINHAS_LIVRES
    for n, (etapa, resp, inicio, duracao) in enumerate(dados, 5):
        celulas = _texto(f"A{n}", etapa, 3) + _texto(f"B{n}", resp, 3)
        celulas += _texto(f"C{n}", inicio, 4) + _texto(f"D{n}", duracao, 4)
        celulas += "".join(_texto(f"{coluna(len(fixas) + s)}{n}", "", 3) for s in range(1, SEMANAS + 1))
        linhas.append(f'<row r="{n}" ht="19" customHeight="1">{celulas}</row>')
    fim = 4 + len(dados)
    regra = f'AND($C5&lt;&gt;"",{primeira}$4&gt;=$C5,{primeira}$4&lt;$C5+$D5)'
    planilha = (
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>'
        '<sheetViews><sheetView workbookViewId="0"><pane xSplit="4" ySplit="4" topLeftCell="E5" activePane="bottomRight" state="frozen"/></sheetView></sheetViews>'
        "<cols>"
        '<col min="1" max="1" width="34" customWidth="1"/><col min="2" max="2" width="18" customWidth="1"/>'
        '<col min="3" max="4" width="11" customWidth="1"/>'
        f'<col min="5" max="{4 + SEMANAS}" width="3.6" customWidth="1"/>'
        f"</cols><sheetData>{''.join(linhas)}</sheetData>"
        f'<conditionalFormatting sqref="{primeira}5:{ultima}{fim}">'
        f'<cfRule type="expression" dxfId="0" priority="1"><formula>{regra}</formula></cfRule>'
        "</conditionalFormatting>"
        '<pageMargins left="0.3" right="0.3" top="0.4" bottom="0.4" header="0" footer="0"/>'
        '<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>'
    )
    diario._zip(destino, {
        "[Content_Types].xml": (
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Default Extension="xml" ContentType="application/xml"/>'
            '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
            '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
            '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
            "</Types>"
        ),
        "_rels/.rels": diario._rels("xl/workbook.xml"),
        "xl/workbook.xml": (
            '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
            'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            '<sheets><sheet name="Cronograma" sheetId="1" r:id="rId1"/></sheets></workbook>'
        ),
        "xl/_rels/workbook.xml.rels": (
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
            '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
            "</Relationships>"
        ),
        "xl/styles.xml": ESTILOS,
        "xl/worksheets/sheet1.xml": planilha,
    })


def gerar_html():
    semanas = "".join(f"<th>{s}</th>" for s in range(1, SEMANAS + 1))
    linhas = ""
    for etapa, inicio, duracao in ETAPAS + [("", 0, 0)] * LINHAS_LIVRES:
        barras = "".join(
            f'<td class="{"b" if inicio and inicio <= s < inicio + duracao else ""}"></td>'
            for s in range(1, SEMANAS + 1)
        )
        linhas += f"<tr><td class='e'>{escape(etapa)}</td><td></td><td>{inicio or ''}</td><td>{duracao or ''}</td>{barras}</tr>"
    return f"""<!doctype html><meta charset="utf-8"><title>{TITULO}</title><style>
*{{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}}
body{{margin:0;font:10px Arial,sans-serif;color:#111}}h1{{font-size:17px;margin:0 0 3px}}p{{margin:0 0 10px;color:#444}}
table{{width:100%;border-collapse:collapse;table-layout:fixed}}th,td{{border:1px solid #bbb;height:24px;padding:2px 3px;text-align:center;overflow:hidden}}
th{{background:#eee;font-size:9px}}.e{{text-align:left}}.b{{background:#3f7d20}}footer{{margin-top:10px;font-size:8px;color:#666}}</style>
<h1>{TITULO}</h1><p>Exemplo hipotético de uma casa, em semanas. Troque pelas etapas da sua obra.</p>
<table><colgroup><col style="width:21%"><col style="width:11%"><col style="width:5%"><col style="width:5%"></colgroup>
<tr><th class="e">Etapa</th><th>Responsável</th><th>Início</th><th>Duração</th>{semanas}</tr>{linhas}</table>
<footer>{diario.RODAPE}</footer>"""


NODE = """
const { chromium } = require("@playwright/test");
const fs = require("fs");
(async () => {
  const [pdf, png] = process.argv.slice(1);
  const html = fs.readFileSync(0, "utf8");
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1123, height: 600 }, deviceScaleFactor: 2 });
  await page.setContent(html);
  await page.pdf({ path: pdf, format: "A4", landscape: true, printBackground: true, margin: { top: "12mm", bottom: "12mm", left: "10mm", right: "10mm" } });
  await page.addStyleTag({ content: "body{padding:32px}" });
  await page.screenshot({ path: png, type: "jpeg", quality: 85, fullPage: true });
  await browser.close();
})();
"""


def main():
    diario.SAIDA.mkdir(parents=True, exist_ok=True)
    gerar_xlsx(diario.SAIDA / f"{NOME}.xlsx")
    subprocess.run(
        ["node", "-e", NODE, str(diario.SAIDA / f"{NOME}.pdf"), str(diario.SAIDA / f"{NOME}.jpg")],
        input=gerar_html(), text=True, check=True, cwd=diario.RAIZ,
    )
    for arquivo in sorted(diario.SAIDA.glob(f"{NOME}.*")):
        print(f"{arquivo.name}: {arquivo.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
