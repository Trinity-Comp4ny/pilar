#!/usr/bin/env python3
"""
Gera os arquivos do modelo de diário de obra que o site oferece para baixar:
Word, Excel, PDF e a imagem de prévia, em public/modelos/.

Os três formatos saem da mesma lista de blocos (BLOCOS): mudou um campo, rode
de novo e commite os arquivos.

    python3 apps/marketing/scripts/modelo-diario-de-obra.py

Word e Excel são montados só com a biblioteca padrão. O PDF e a prévia usam o
Playwright do repositório.
"""

import subprocess
import zipfile
from pathlib import Path
from xml.sax.saxutils import escape

RAIZ = Path(__file__).resolve().parents[1]
SAIDA = RAIZ / "public" / "modelos"
NOME = "modelo-diario-de-obra"
TITULO = "Diário de obra (RDO)"
RODAPE = "Modelo da Pilar · pilarsoft.com.br"

# (título do bloco, colunas, larguras relativas, linhas)
# Linha com texto na primeira célula é um rótulo já preenchido.
BLOCOS = [
    ("Identificação", ["Campo", "Preenchimento"], [30, 70],
     [["Obra", ""], ["Endereço", ""], ["Cliente", ""], ["Relatório nº", ""], ["Data", ""], ["Quem registrou", ""]]),
    ("Clima", ["Turno", "Condição", "Impediu algum serviço?"], [20, 35, 45],
     [["Manhã", "", ""], ["Tarde", "", ""], ["Noite", "", ""]]),
    ("Efetivo", ["Empresa", "Função", "Quantidade", "Frente de trabalho"], [28, 24, 16, 32],
     [["", "", "", ""] for _ in range(5)]),
    ("Atividades executadas", ["Serviço", "Local", "Quantidade"], [48, 34, 18],
     [["", "", ""] for _ in range(5)]),
    ("Ocorrências (visitas, entregas, pedidos do cliente)", ["Horário", "O que aconteceu"], [18, 82],
     [["", ""] for _ in range(3)]),
    ("Impedimentos", ["O que parou", "Desde quando", "O que destrava"], [38, 20, 42],
     [["", "", ""] for _ in range(3)]),
    ("Pendências", ["Pendência", "Responsável", "Prazo"], [56, 28, 16],
     [["", "", ""] for _ in range(3)]),
    ("Fotos", ["Nº", "O que a foto mostra", "Local"], [10, 56, 34],
     [[str(n), "", ""] for n in range(1, 4)]),
]
ASSINATURAS = ["Responsável pelo registro", "Responsável técnico"]


# ------------------------------------------------------------------ Word

LARGURA_TWIPS = 10200  # A4 com margens de 1,5 cm


def _paragrafo(texto, tamanho=18, negrito=False, antes=0, depois=0):
    b = "<w:b/>" if negrito else ""
    return (
        f'<w:p><w:pPr><w:spacing w:before="{antes}" w:after="{depois}"/></w:pPr>'
        f'<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/>{b}<w:sz w:val="{tamanho}"/></w:rPr>'
        f'<w:t xml:space="preserve">{escape(texto)}</w:t></w:r></w:p>'
    )


def _tabela(colunas, larguras, linhas):
    twips = [LARGURA_TWIPS * w // 100 for w in larguras]
    bordas = "".join(
        f'<w:{lado} w:val="single" w:sz="4" w:color="999999"/>'
        for lado in ("top", "left", "bottom", "right", "insideH", "insideV")
    )

    def linha(celulas, cabecalho=False):
        tcs = ""
        for texto, w in zip(celulas, twips):
            fundo = '<w:shd w:val="clear" w:fill="EEEEEE"/>' if cabecalho else ""
            tcs += (
                f'<w:tc><w:tcPr><w:tcW w:w="{w}" w:type="dxa"/>{fundo}</w:tcPr>'
                f"{_paragrafo(texto, negrito=cabecalho, antes=40, depois=40)}</w:tc>"
            )
        return f"<w:tr>{tcs}</w:tr>"

    grade = "".join(f'<w:gridCol w:w="{w}"/>' for w in twips)
    corpo = linha(colunas, cabecalho=True) + "".join(linha(l) for l in linhas)
    return (
        f'<w:tbl><w:tblPr><w:tblW w:w="{LARGURA_TWIPS}" w:type="dxa"/>'
        f'<w:tblBorders>{bordas}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr>'
        f"<w:tblGrid>{grade}</w:tblGrid>{corpo}</w:tbl>"
    )


def gerar_docx(destino):
    corpo = _paragrafo(TITULO, tamanho=32, negrito=True, depois=80)
    for titulo, colunas, larguras, linhas in BLOCOS:
        corpo += _paragrafo(titulo, tamanho=22, negrito=True, antes=200, depois=80)
        corpo += _tabela(colunas, larguras, linhas)
    for quem in ASSINATURAS:
        corpo += _paragrafo("_" * 44, antes=480)
        corpo += _paragrafo(quem)
    corpo += _paragrafo(RODAPE, tamanho=14, antes=360)
    pagina = (
        '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>'
        '<w:pgMar w:top="850" w:right="850" w:bottom="850" w:left="850"/></w:sectPr>'
    )
    _zip(destino, {
        "[Content_Types].xml": (
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Default Extension="xml" ContentType="application/xml"/>'
            '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
            "</Types>"
        ),
        "_rels/.rels": _rels("word/document.xml"),
        "word/document.xml": (
            '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
            f"<w:body>{corpo}{pagina}</w:body></w:document>"
        ),
    })


# ------------------------------------------------------------------ Excel

# Estilos: 0 texto, 1 título, 2 nome do bloco, 3 cabeçalho de tabela, 4 célula com borda.
ESTILOS = (
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
    '<fonts count="4"><font><sz val="10"/><name val="Arial"/></font>'
    '<font><b/><sz val="16"/><name val="Arial"/></font>'
    '<font><b/><sz val="11"/><name val="Arial"/></font>'
    '<font><b/><sz val="10"/><name val="Arial"/></font></fonts>'
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'
    '<fill><patternFill patternType="solid"><fgColor rgb="FFEEEEEE"/></patternFill></fill></fills>'
    '<borders count="2"><border/><border><left style="thin"/><right style="thin"/><top style="thin"/><bottom style="thin"/></border></borders>'
    '<cellStyleXfs count="1"><xf/></cellStyleXfs>'
    '<cellXfs count="5"><xf/>'
    '<xf fontId="1" applyFont="1"/>'
    '<xf fontId="2" applyFont="1"/>'
    '<xf fontId="3" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>'
    '<xf borderId="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>'
    "</cellXfs></styleSheet>"
)

# Quatro colunas na planilha; cada bloco diz quantas colunas da planilha cada campo ocupa.
LARGURAS_XLSX = [28, 24, 16, 32]
VAOS = {2: [1, 3], 3: [1, 2, 1], 4: [1, 1, 1, 1]}
VAOS_POR_BLOCO = {"Atividades executadas": [2, 1, 1], "Pendências": [2, 1, 1], "Impedimentos": [1, 1, 2]}


def gerar_xlsx(destino):
    linhas_xml, mesclas = [], []
    n = 0

    def nova_linha(celulas, altura=None):
        """celulas: lista de (texto, estilo, colunas ocupadas)."""
        nonlocal n
        n += 1
        xml, col = "", 0
        for texto, estilo, vao in celulas:
            for i in range(vao):
                ref = f"{'ABCD'[col + i]}{n}"
                if i == 0 and texto:
                    xml += f'<c r="{ref}" s="{estilo}" t="inlineStr"><is><t>{escape(texto)}</t></is></c>'
                else:
                    xml += f'<c r="{ref}" s="{estilo}"/>'
            if vao > 1:
                mesclas.append(f"{'ABCD'[col]}{n}:{'ABCD'[col + vao - 1]}{n}")
            col += vao
        h = f' ht="{altura}" customHeight="1"' if altura else ""
        linhas_xml.append(f'<row r="{n}"{h}>{xml}</row>')

    nova_linha([(TITULO, 1, 4)], altura=24)
    for titulo, colunas, _, linhas in BLOCOS:
        vaos = VAOS_POR_BLOCO.get(titulo, VAOS[len(colunas)])
        nova_linha([])
        nova_linha([(titulo, 2, 4)])
        nova_linha([(c, 3, v) for c, v in zip(colunas, vaos)])
        for linha in linhas:
            nova_linha([(c, 4, v) for c, v in zip(linha, vaos)], altura=20)
    for quem in ASSINATURAS:
        nova_linha([])
        nova_linha([])
        nova_linha([(f"{quem}: ______________________________", 0, 4)])
    nova_linha([])
    nova_linha([(RODAPE, 0, 4)])

    cols = "".join(
        f'<col min="{i}" max="{i}" width="{w}" customWidth="1"/>' for i, w in enumerate(LARGURAS_XLSX, 1)
    )
    merges = "".join(f'<mergeCell ref="{m}"/>' for m in mesclas)
    planilha = (
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>'
        f"<cols>{cols}</cols><sheetData>{''.join(linhas_xml)}</sheetData>"
        f'<mergeCells count="{len(mesclas)}">{merges}</mergeCells>'
        '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0" footer="0"/>'
        '<pageSetup paperSize="9" fitToWidth="1" fitToHeight="0"/></worksheet>'
    )
    _zip(destino, {
        "[Content_Types].xml": (
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Default Extension="xml" ContentType="application/xml"/>'
            '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
            '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
            '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
            "</Types>"
        ),
        "_rels/.rels": _rels("xl/workbook.xml"),
        "xl/workbook.xml": (
            '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
            'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            '<sheets><sheet name="Diário de obra" sheetId="1" r:id="rId1"/></sheets></workbook>'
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


def _rels(alvo):
    return (
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" '
        f'Target="{alvo}"/></Relationships>'
    )


def _zip(destino, partes):
    with zipfile.ZipFile(destino, "w", zipfile.ZIP_DEFLATED) as z:
        for nome, xml in partes.items():
            # Data fixa: rodar de novo sem mudar nada gera o mesmo arquivo.
            info = zipfile.ZipInfo(nome, date_time=(2026, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(info, '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + xml)


# ------------------------------------------------------------------ PDF e prévia


def gerar_html():
    blocos = ""
    for titulo, colunas, larguras, linhas in BLOCOS:
        ths = "".join(f'<th style="width:{w}%">{escape(c)}</th>' for c, w in zip(colunas, larguras))
        trs = "".join("<tr>" + "".join(f"<td>{escape(c)}</td>" for c in l) + "</tr>" for l in linhas)
        blocos += f"<section><h2>{escape(titulo)}</h2><table><tr>{ths}</tr>{trs}</table></section>"
    assinaturas = "".join(f"<div>{escape(a)}</div>" for a in ASSINATURAS)
    return f"""<!doctype html><meta charset="utf-8"><title>{TITULO}</title><style>
*{{box-sizing:border-box}}body{{margin:0;font:10px Arial,sans-serif;color:#111}}
h1{{font-size:17px;margin:0 0 2px}}h2{{font-size:11px;margin:9px 0 3px}}section{{break-inside:avoid}}
table{{width:100%;border-collapse:collapse}}th,td{{border:1px solid #999;padding:2px 6px;text-align:left;height:17px}}
th{{background:#eee}}.a{{display:flex;gap:40px;margin-top:30px}}.a div{{flex:1;border-top:1px solid #111;padding-top:3px}}
footer{{margin-top:8px;font-size:8px;color:#666}}</style>
<h1>{TITULO}</h1>{blocos}<div class="a">{assinaturas}</div><footer>{RODAPE}</footer>"""


NODE = """
const { chromium } = require("@playwright/test");
const fs = require("fs");
(async () => {
  const [pdf, png] = process.argv.slice(1);
  const html = fs.readFileSync(0, "utf8");
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: 2 });
  await page.setContent(html);
  await page.pdf({ path: pdf, format: "A4", margin: { top: "12mm", bottom: "12mm", left: "12mm", right: "12mm" } });
  await page.addStyleTag({ content: "body{padding:45px}" });
  await page.screenshot({ path: png, type: "jpeg", quality: 82, fullPage: true });
  await browser.close();
})();
"""


def main():
    SAIDA.mkdir(parents=True, exist_ok=True)
    gerar_docx(SAIDA / f"{NOME}.docx")
    gerar_xlsx(SAIDA / f"{NOME}.xlsx")
    subprocess.run(
        ["node", "-e", NODE, str(SAIDA / f"{NOME}.pdf"), str(SAIDA / f"{NOME}.jpg")],
        input=gerar_html(), text=True, check=True, cwd=RAIZ,
    )
    for arquivo in sorted(SAIDA.iterdir()):
        print(f"{arquivo.name}: {arquivo.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
