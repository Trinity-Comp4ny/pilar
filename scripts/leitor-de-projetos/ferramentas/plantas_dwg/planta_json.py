"""Leitura da obra -> JSON que a tela Projeto desenha: metros, dois decimais, pavimentos limpos e alinhados.

Uso: python planta_json.py <obra>     (lê <LEITOR_DADOS>/raiox/<obra>.json, grava <obra>.planta.json ao lado)
"""
import json
import math
import os
import sys

from shapely.geometry import LineString

import montar_raiox
import redesenhar

COMPRIMENTO_DE_PAREDE = 1.2  # m


def _dentro_da_planta(base):
    """Balão de eixo e marca de corte ficam em volta da planta: sai o que passa da caixa das paredes de 2 m ou mais."""
    longas = [s for s in base if math.hypot(s[2] - s[0], s[3] - s[1]) >= 2]
    if not longas:
        return base
    x0, x1 = min(min(s[0], s[2]) for s in longas) - 0.3, max(max(s[0], s[2]) for s in longas) + 0.3
    y0, y1 = min(min(s[1], s[3]) for s in longas) - 0.3, max(max(s[1], s[3]) for s in longas) + 0.3
    return [s for s in base if x0 <= (s[0] + s[2]) / 2 <= x1 and y0 <= (s[1] + s[3]) / 2 <= y1]


def separar_detalhes(pavs):
    """Parede e degrau ficam em `base`; bancada, louça, porta e outra linha solta vão para `detalhes`.

    Só pela geometria (delimitar.classificar_linhas): parede é a linha com uma paralela de 6 a 45 cm, as duas faces
    da alvenaria. A tela mostra a arquitetura limpa e liga o detalhe quando a pessoa pede."""
    from delimitar import classificar_linhas
    for pv in pavs:
        base = pv['base']
        if len(base) < 60:
            pv['detalhes'] = []
            continue
        rot = classificar_linhas([LineString([(a, b), (c, e)]) for a, b, c, e in base], 1.0)
        # parede de face única (muro, platibanda) é linha solta e comprida: fica; solta curta é bancada, louça, porta
        solta = [r == 'solta' and math.hypot(s[2] - s[0], s[3] - s[1]) < COMPRIMENTO_DE_PAREDE for s, r in zip(base, rot)]
        pv['detalhes'] = [s for s, d in zip(base, solta) if d]
        pv['base'] = _dentro_da_planta([s for s, d in zip(base, solta) if not d])


if __name__ == '__main__':
    obra = sys.argv[1]
    entrada = os.path.join(montar_raiox.RAIZ, 'raiox', obra + '.json')
    dados = montar_raiox.obra(entrada)
    separar_detalhes(dados['pavs'])
    for pv in dados['pavs']:
        if not pv.get('ifc'):
            redesenhar.pav(pv)
    with open(os.path.join(montar_raiox.RAIZ, 'raiox', obra + '.planta.json'), 'w') as f:
        json.dump(dados, f, ensure_ascii=False, separators=(',', ':'))
