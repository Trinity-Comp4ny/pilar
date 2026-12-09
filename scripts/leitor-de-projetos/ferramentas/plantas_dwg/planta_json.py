"""Leitura da obra -> JSON que a tela Projeto desenha: metros, dois decimais, pavimentos limpos e alinhados.

Uso: python planta_json.py <obra>     (lê <LEITOR_DADOS>/raiox/<obra>.json, grava <obra>.planta.json ao lado)
"""
import json
import math
import os
import sys

from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

import montar_raiox


def _forma(poly):
    """Anel externo menos os furos; None se não for um polígono."""
    aneis = [Polygon(r) for r in poly if len(r) >= 3]
    if not aneis:
        return None
    g = aneis[0]
    for furo in aneis[1:]:
        g = g.difference(furo)
    return g if not g.is_empty else None


def conferir_formas(pavs):
    """Área que bate não basta: o contorno tem de encostar em parede, conter o nome e não cobrir outro ambiente.

    Pelo menos 80% do perímetro a 12 cm de uma parede lida (a soma de faces que só acerta o número fica abaixo).

    O que falha perde o polígono (fica o nome e a área escrita, tocável): nada de geometria forçada.
    """
    for pv in pavs:
        paredes = unary_union([LineString([(a, b), (c, e)]).buffer(0.12) for a, b, c, e in pv['base']]) if pv['base'] else None
        formas = {i: _forma(c['poly']) for i, c in enumerate(pv['comodos']) if c.get('poly')}
        ruins = set()
        for i, g in formas.items():
            c = pv['comodos'][i]
            if g is None or g.distance(Point(c['x'], c['y'])) > 0.3:
                ruins.add(i)
                continue
            if paredes is not None:
                perimetro = sum(LineString(r).length for r in c['poly'] if len(r) >= 2)
                encostado = sum(LineString(r).intersection(paredes).length for r in c['poly'] if len(r) >= 2)
                if perimetro and encostado / perimetro < 0.8:
                    ruins.add(i)
        for i, gi in formas.items():
            for j, gj in formas.items():
                if j <= i or i in ruins or j in ruins or gi is None or gj is None:
                    continue
                menor = min(gi.area, gj.area)
                if menor and gi.intersection(gj).area / menor > 0.3:
                    ruins.add(i if gi.area > gj.area else j)
        for i in ruins:
            c = pv['comodos'][i]
            c['poly'] = []
            c['contorno'] = False
            c['am'] = None


COMPRIMENTO_DE_PAREDE = 1.2  # m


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
        pv['base'] = [s for s, d in zip(base, solta) if not d]


if __name__ == '__main__':
    obra = sys.argv[1]
    entrada = os.path.join(montar_raiox.RAIZ, 'raiox', obra + '.json')
    dados = montar_raiox.obra(entrada)
    conferir_formas(dados['pavs'])
    separar_detalhes(dados['pavs'])
    with open(os.path.join(montar_raiox.RAIZ, 'raiox', obra + '.planta.json'), 'w') as f:
        json.dump(dados, f, ensure_ascii=False, separators=(',', ':'))
