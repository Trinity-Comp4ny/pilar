"""Redesenho da planta: cada ambiente vira uma área fechada própria, numa grade de 5 cm.

As paredes lidas viram células; vão de porta é fechado entre pontas alinhadas de parede. Todos os ambientes crescem
ao mesmo tempo a partir do nome, do meio para as bordas, então a divisa entre dois cai na parede ou na passagem mais
estreita. A área escrita no projeto é o teto de cada um, e a diferença que sobra aparece na tela.
"""
import heapq

import numpy as np
from scipy import ndimage
from shapely.geometry import Polygon, box
from shapely.ops import unary_union

R = 0.05  # m por célula
PORTA = 1.0  # vão máximo fechado entre pontas de parede alinhadas, m


def _grade(base):
    S = np.asarray(base, float)
    x0, y0 = S[:, [0, 2]].min() - 0.5, S[:, [1, 3]].min() - 0.5
    w = int((S[:, [0, 2]].max() + 0.5 - x0) / R) + 1
    h = int((S[:, [1, 3]].max() + 0.5 - y0) / R) + 1
    if w * h > 4_000_000:
        return None, None, None
    m = np.zeros((h, w), bool)
    for a, b, c, d in S:
        n = int(max(abs(c - a), abs(d - b)) / (R / 2)) + 2
        m[((np.linspace(b, d, n) - y0) / R).astype(int), ((np.linspace(a, c, n) - x0) / R).astype(int)] = True
    return m, x0, y0


def _fechar_vaos(m):
    n = int(PORTA / R) + 1
    pad = np.pad(m, n)
    saida = pad.copy()
    for forma in ((1, n), (n, 1)):
        # só trecho reto de parede (30 cm ou mais) naquela direção, para não fechar corredor estreito
        retos = ndimage.binary_opening(pad, np.ones((1, 6) if forma[0] == 1 else (6, 1)))
        saida |= ndimage.binary_closing(retos, np.ones(forma))
    return saida[n:-n, n:-n]


def _crescer(livre, sementes, tetos):
    h, w = livre.shape
    folga = ndimage.distance_transform_edt(livre)
    dono = np.zeros((h, w), np.int32)
    tam = [0] * (len(sementes) + 1)
    fila = []
    passo = 0
    # cada ambiente começa com um quadrado de 35 cm em volta do nome: o pequeno não é engolido pelo vizinho antes
    for i, p in enumerate(sementes, 1):
        if not p:
            continue
        for v in range(max(p[0] - 3, 0), min(p[0] + 4, h)):
            for u in range(max(p[1] - 3, 0), min(p[1] + 4, w)):
                if livre[v, u] and not dono[v, u]:
                    passo += 1
                    heapq.heappush(fila, (-100, passo, v, u, i))
    while fila:
        _, _, y, x, i = heapq.heappop(fila)
        if dono[y, x] or tam[i] >= tetos[i - 1]:
            continue
        dono[y, x] = i
        tam[i] += 1
        for v, u in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
            if 0 <= v < h and 0 <= u < w and livre[v, u] and not dono[v, u]:
                passo += 1
                # perto do meio primeiro; empate sai em ordem de chegada (frente redonda, sem tiras)
                heapq.heappush(fila, (-min(folga[v, u], 8), passo, v, u, i))
    return dono


def _alisar(dono, i):
    """Traço solto dentro do ambiente (degrau, soleira, bancada) abre fenda no contorno: fecha o que tem até 40 cm,
    sem entrar na área de outro ambiente."""
    ys, xs = np.nonzero(dono == i)
    if not len(ys):
        return dono == i
    n = 5
    y0, y1, x0, x1 = max(ys.min() - n, 0), ys.max() + n + 1, max(xs.min() - n, 0), xs.max() + n + 1
    corte = dono[y0:y1, x0:x1]
    # fiapo (sobra que contorna o vizinho, com menos de 25 cm) sai; fica o maior pedaço
    meu = ndimage.binary_opening(np.pad(corte == i, n), np.ones((5, 5)))
    partes, k = ndimage.label(meu)
    if k > 1:
        meu = partes == np.bincount(partes.ravel())[1:].argmax() + 1
    fechado = ndimage.binary_closing(meu, np.ones((9, 9)))[n:-n, n:-n]
    # buraco pequeno (louça, bancada, até 6 m²) é do ambiente; pátio cercado por ele não é
    buracos, k = ndimage.label(ndimage.binary_fill_holes(fechado) & ~fechado)
    tam = np.bincount(buracos.ravel(), minlength=k + 1)
    cheio = fechado | ((buracos > 0) & (tam[buracos] * R ** 2 <= 6))
    saida = np.zeros(dono.shape, bool)
    saida[y0:y1, x0:x1] = cheio & ((corte == i) | (corte == 0))
    return saida


def _contorno(mascara, x0, y0):
    caixas = []
    for y in np.flatnonzero(mascara.any(1)):
        xs = np.flatnonzero(mascara[y])
        for trecho in np.split(xs, np.flatnonzero(np.diff(xs) > 1) + 1):
            caixas.append(box(x0 + trecho[0] * R, y0 + y * R, x0 + (trecho[-1] + 1) * R, y0 + (y + 1) * R))
    if not caixas:
        return None
    g = unary_union(caixas)
    if g.geom_type != 'Polygon':
        g = max(g.geoms, key=lambda p: p.area)
    return Polygon(g.exterior).simplify(R * 2.4)


def pav(pv):
    """Reescreve poly, am e err de cada ambiente do pavimento. Devolve quantos ficaram desenhados."""
    if len(pv['base']) < 60 or not pv['comodos']:
        return 0
    m, x0, y0 = _grade(pv['base'])
    if m is None:
        return 0
    livre = ~_fechar_vaos(m)
    # nada cresce para fora do desenho: a caixa das paredes de 2 m ou mais (balão de eixo e cota ficam fora)
    longas = np.asarray([s for s in pv['base'] if abs(s[2] - s[0]) + abs(s[3] - s[1]) >= 2] or pv['base'], float)
    dentro = np.zeros_like(livre)
    dentro[max(int((longas[:, [1, 3]].min() - y0) / R), 0):int((longas[:, [1, 3]].max() - y0) / R) + 1,
           max(int((longas[:, [0, 2]].min() - x0) / R), 0):int((longas[:, [0, 2]].max() - x0) / R) + 1] = True
    livre &= dentro
    # miolo de parede (entre as duas faces) e fresta de menos de 25 cm não são ambiente
    livre = ndimage.binary_opening(livre, np.ones((5, 5)))
    # nome em cima de parede ou de vão fechado: a semente vai para a célula livre mais perto (até 60 cm)
    _, perto = ndimage.distance_transform_edt(~ndimage.binary_erosion(livre, np.ones((3, 3))), return_indices=True)
    sementes, tetos = [], []
    for c in pv['comodos']:
        x, y = int((c['x'] - x0) / R), int((c['y'] - y0) / R)
        p = None
        if 0 <= y < m.shape[0] and 0 <= x < m.shape[1]:
            v, u = int(perto[0][y, x]), int(perto[1][y, x])
            if np.hypot(v - y, u - x) * R <= 0.6:
                p = (v, u)
        sementes.append(p)
        tetos.append(int((c.get('a') or 12) * 1.03 / R ** 2))
    dono = _crescer(livre, sementes, tetos)
    feitos = 0
    for i, c in enumerate(pv['comodos'], 1):
        g = _contorno(_alisar(dono, i), x0, y0)
        if g is None or g.area < 0.5:
            c.update(poly=[], am=None, err=None, contorno=False)
            continue
        c['poly'] = [[[round(a, 2), round(b, 2)] for a, b in g.exterior.coords]]
        c['am'] = round(g.area, 2)
        c['err'] = round(abs(g.area - c['a']) / c['a'], 3) if c.get('a') else None
        c['contorno'] = True
        feitos += 1
    return feitos
