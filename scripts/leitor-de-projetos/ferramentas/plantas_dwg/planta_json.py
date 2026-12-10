"""Leitura da obra -> JSON que a tela Projeto desenha: metros, dois decimais, pavimentos limpos e alinhados.

Uso: python planta_json.py <obra>     (lê <LEITOR_DADOS>/raiox/<obra>.json, grava <obra>.planta.json ao lado)
"""
import collections
import json
import math
import os
import sys

import numpy as np
from shapely.geometry import LineString

import leitura_cad
import montar_raiox
import raiox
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


def _afim(pv):
    """Ida (DXF em metros -> tela) e volta, com o alinhamento que o pavimento recebeu."""
    o, px, py = np.asarray(pv.get('afim') or [(0, 0), (1, 0), (0, 1)], float)
    M = np.column_stack([px - o, py - o])
    Mi = np.linalg.inv(M)

    def ida(x, y):
        return [round(float(v), 2) for v in M @ (x, y) + o]

    def volta(x, y):
        return tuple(Mi @ (np.array((x, y)) - o))

    return ida, volta


def pelo_cad(pv, obra, abertos):
    """Troca o desenho do pavimento pela leitura direta do DXF (paredes, vãos e ambientes). False quando não dá."""
    fonte = next((f for f in pv['fontes'] if f['disc'] == 'arquitetura'), None)
    if not fonte or pv.get('ifc') or not pv['base'] or not pv['comodos']:
        return False
    caminho = os.path.join(montar_raiox.RAIZ, 'obras', obra, fonte['arquivo'].split(' · ')[0])
    if caminho not in abertos:
        abertos[caminho] = raiox.dxf_de(caminho) if os.path.exists(caminho) else None
    if not abertos[caminho]:
        return False
    k = pv.get('k') or 1.0  # metros por unidade do DXF, a mesma que o leitor usou no pavimento
    if (abertos[caminho], k) not in abertos:
        abertos[(abertos[caminho], k)] = leitura_cad.abrir(abertos[caminho], k)
    ida, volta = _afim(pv)
    pts = [volta(*p) for s in pv['base'] for p in (s[:2], s[2:])]
    caixa = (min(p[0] for p in pts), min(p[1] for p in pts), max(p[0] for p in pts), max(p[1] for p in pts))
    nomes = []
    for c in pv['comodos']:
        # onde o nome está escrito no DXF (`x`, `y` o desenho antigo muda para o meio do contorno)
        x, y = c.get('texto') or volta(c['x'], c['y'])
        nomes.append(dict(n=c['n'], a=c.get('a'), x=x, y=y))
    lido = leitura_cad.ler(abertos[(abertos[caminho], k)], caixa, nomes)
    # menos da metade dos ambientes escritos fechados: o desenho não segue o padrão, fica o desenho antigo
    if not lido or sum(bool(c['a']) for c in lido['ambientes']) < 0.5 * sum(bool(c['a']) for c in nomes):
        return False

    def linha(s):
        return ida(s[0], s[1]) + ida(s[2], s[3])

    def ret(r):
        a, b = ida(r[0], r[1]), ida(r[2], r[3])
        return [min(a[0], b[0]), min(a[1], b[1]), max(a[0], b[0]), max(a[1], b[1])]

    comodos = []
    for c in lido['ambientes']:
        x, y = ida(c['x'], c['y'])
        err = round(abs(c['am'] - c['a']) / c['a'], 3) if c['a'] else None
        comodos.append(dict(n=c['n'], a=c['a'], am=c['am'], x=x, y=y, err=err, contorno=True,
                            poly=[[ida(*p) for p in anel] for anel in c['poly']]))
    # ambiente escrito que o desenho não fechou continua na lista, sem contorno
    lidos = collections.Counter(p.strip().upper() for c in comodos for p in c['n'].split(' + '))
    for c in pv['comodos']:
        if lidos[c['n'].upper()]:
            lidos[c['n'].upper()] -= 1
        else:
            comodos.append(dict(c, n=leitura_cad.nome_legivel(c['n']), poly=[], contorno=False))
    pv['paredes'] = [ret(r) for r in lido['paredes']]
    pv['cantos'] = [ret(r) for r in lido['cantos']]
    pv['vaos'] = [dict(t=v['t'], r=ret(v['r'])) for v in lido['vaos']]
    pv['base'] = [linha(s) for s in lido['linhas']]
    pv['detalhes'] = [linha(s) for s in lido['loucas']]
    pv['comodos'] = comodos
    return True


if __name__ == '__main__':
    obra = sys.argv[1]
    entrada = os.path.join(montar_raiox.RAIZ, 'raiox', obra + '.json')
    dados = montar_raiox.obra(entrada)
    abertos, restantes = {}, []
    for pv in dados['pavs']:
        try:
            if pelo_cad(pv, obra, abertos):
                continue
        except Exception as ex:  # a leitura nova nunca pode impedir a planta de sair
            print('leitura pelo DXF falhou em', pv['nome'], repr(ex), file=sys.stderr)
        restantes.append(pv)
    separar_detalhes(restantes)
    for pv in restantes:
        if not pv.get('ifc'):
            redesenhar.pav(pv)
    with open(os.path.join(montar_raiox.RAIZ, 'raiox', obra + '.planta.json'), 'w') as f:
        json.dump(dados, f, ensure_ascii=False, separators=(',', ':'))
