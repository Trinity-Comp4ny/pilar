"""Nome do ambiente a partir do texto de um rótulo MTEXT de DWG.

Rótulos reais chegam como "\\pxqc;HALL\\PA:34,48m²\\PPD:6,25(GESSO)", com quebra "\\P".
Dois defeitos achados na planta P251: quebra no começo ("\\PHALL 02") e nome partido em duas
linhas ("ÁREA\\PLIVRE"). Pegar só a primeira linha perdia esses nomes ("Sem nome", "ÁREA").
Regra: descarta linhas vazias do começo e junta as linhas de nome até a primeira linha de
medida (área "A:", "Á:", "ÁREA:", pé-direito "PD:", ou número com m²).
"""
import re

MEDIDA = re.compile(r'^(?:Á(?:REA)?\.?\s*:|A\s*:|P\.?D\.?\s*:|[\d.,]+\s*m²|\+)', re.I)


def nome_do_rotulo(texto: str) -> str:
    limpo = re.sub(r'\\[A-Za-z][^;\\]*;|[{}]', '', texto.replace('\\P', '\n'))
    nome = []
    for linha in (l.strip() for l in limpo.split('\n')):
        if not linha:
            continue
        if MEDIDA.match(linha):
            break
        nome.append(linha)
    return ' '.join(nome)
