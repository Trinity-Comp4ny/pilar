"""Títulos de prancha: qual pavimento cada desenho é, pelo texto escrito na própria prancha.

O nome do arquivo nem sempre diz o pavimento (308, 321, 309: "Executivo_REV00.dwg" traz térreo e superior
lado a lado). O título embaixo de cada planta diz: "PLANTA BAIXA - PAVIMENTO TÉRREO", "FORMA DO 1º PAVIMENTO",
"PLANTA DE COBERTURA", "LOCAÇÃO DE ESTACAS". Este leitor junta os textos que parecem título de planta,
com posição e altura, para o raiox.py casar cada bloco de desenho com o título que está nele ou logo abaixo.
Uso: python titulos.py arquivo.dxf
"""
import sys, re, json, unicodedata
import ezdxf

# ordem importa: o primeiro que casa decide
PAVS = [
    ('fundação', r'LOCA[CÇ][AÃ]O|FUNDA[CÇ][AÃ]O|ESTAQUEAMENTO|BALDRAME|SAPATAS?\b|BLOCOS? DE (COROAMENTO|FUNDA)'),
    ('cobertura', r'COBERTURA|TELHADO|PLANTA DE TELHAD|\bCOB\b'),
    ('mezanino', r'MEZANINO|\bMEZ\b'),
    ('inferior', r'SUBSOLO|PAV(IMENTO|\.)? ?INFERIOR|\bINFERIOR\b|PORAO|GARAGEM SUBSOLO'),
    ('superior', r'PAV(IMENTO|\.)? ?SUPERIOR|\bSUPERIOR\b|1[º°O.]? ?PAV|PRIMEIRO PAV|2[º°O.]? ?PISO|PAVIMENTO SUP'),
    ('térreo', r'TERREO|PAV(IMENTO|\.)? ?TERREO|1[º°O.]? ?PISO|\bTER\b'),
    ('ático', r'ATICO|BARRILETE|CASA (DE )?MAQUINAS|CAIXA D.?AGUA|RESERVATORIO SUPERIOR'),
]
# texto que é título de planta (e não legenda, nota ou nome de ambiente)
# título começa pelo tipo de planta ou pelo nome do pavimento (308: "PLANTA BAIXA - PAVIMENTO TÉRREO esc.: 1/75");
# "PROJ. PAVIMENTO SUPERIOR", "TERÇA DE COBERTURA", "Cobertura Inclinada PD" são anotação dentro da planta, não título
TITULO = re.compile(r'^\W*(PLANTA|FORMA|LOCA[CÇ][AÃ]O|PAVIMENTO|PAV\.|\d{1,2}\s*[º°O]\s*PAV|TERREO|SUPERIOR|COBERTURA|MEZANINO|SUBSOLO|ESTRUTURA D[OA])', re.I)
FORA = re.compile(r'CORTE|FACHADA|VISTA|ELEVA|DETALHE|ISOM|ESQUEMA|LEGENDA|NOTA|QUADRO|DIAGRAMA|PERSPECT|SITUA[CÇ]|CARIMBO|PROJ\.|PROJE[CÇ]|TER[CÇ]A|ARMARIO|INCLINAD|TELHA |BEIRAL|CHUMBADOR|ESPECIFICA|PLATIBANDA|^COBERTURA (EM|COM|DE TELHA)', re.I)
NIVEL = re.compile(r'N[IÍ]VEL\s*[:=]?\s*([+-]?\d+[.,]\d+)|([+-]\d+[.,]\d{2})\b')


def sem_acento(s):
    return ''.join(c for c in unicodedata.normalize('NFD', s) if unicodedata.category(c) != 'Mn')


def pavimento_do_texto(s):
    u = sem_acento(s).upper()
    if FORA.search(u) or not TITULO.search(u):
        return None
    m = re.search(r'(\d{1,2})\s*[º°O.]?\s*(PAV|PAVIMENTO|ANDAR)', u)
    if m and int(m.group(1)) >= 2:
        return f'{int(m.group(1))}º pavimento'
    if re.search(r'PAVIMENTO TIPO|PAV\.? TIPO|ANDAR TIPO', u):
        return 'pavimento tipo'
    for p, rx in PAVS:
        if re.search(rx, u):
            return p
    return None


def ler(path):
    d = ezdxf.readfile(path)
    out, vistos = [], set()

    def walk(ents, dep=0):
        for e in ents:
            t = e.dxftype()
            try:
                if t == 'INSERT':
                    if dep < 2:
                        walk(e.virtual_entities(), dep + 1)
                    continue
                if t not in ('TEXT', 'MTEXT'):
                    continue
                s = (e.plain_text() if t == 'MTEXT' else e.dxf.text or '').strip()
                if not s or len(s) > 70:
                    continue
                p = pavimento_do_texto(s)
                if not p:
                    continue
                ins = e.dxf.insert
                h = float(e.dxf.char_height if t == 'MTEXT' else e.dxf.height or 0)
                k = (s, round(ins[0], 1), round(ins[1], 1))
                if k in vistos:
                    continue
                vistos.add(k)
                # nível no título vira cota do pavimento no 3D (321: "FORMA COBERTURA PORTARIA (+757,15)")
                m = re.search(r'\(?\s*([+-]\s*\d{1,4}[.,]\d{2,3})\s*\)?', s)
                cota = float(m.group(1).replace(' ', '').replace(',', '.')) if m else None
                out.append(dict(pav=p, txt=' '.join(s.split())[:80], x=round(ins[0], 3), y=round(ins[1], 3), h=round(h, 3), cota=cota))
            except Exception:
                continue

    walk(d.modelspace())
    return dict(arq=path, titulos=out[:400])


if __name__ == '__main__':
    print(json.dumps(ler(sys.argv[1]), ensure_ascii=False))
