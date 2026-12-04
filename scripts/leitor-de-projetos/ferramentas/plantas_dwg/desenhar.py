"""Planta desenhada para qualquer obra: cada ambiente vira um polígono fechado próprio (padrão da 251 revisada).

As paredes lidas vão para uma grade de 5 cm. Cada ambiente é inundado a partir do nome, fechando vão de porta
cada vez maior (0,45 / 0,7 / 0,95 m) até o contorno bater com a área ESCRITA (até 8%). A área declarada continua
sendo a verdade; o contorno só é aceito quando confere. Se nenhum fechamento confere, o ambiente fica sem
polígono (só o nome, tocável) e marcado como contorno não fechado: nada de geometria forçada.
"""
import numpy as np
from scipy import ndimage
from shapely.geometry import box
from shapely.ops import unary_union

TOL = 0.08
FECHA = (0.45, 0.7, 0.95)


def _poligono(m, x0, y0, h):
    bs = []
    for i in range(m.shape[0]):
        row = m[i]
        if not row.any():
            continue
        d = np.diff(np.r_[0, row.astype(np.int8), 0])
        for a, b in zip(np.nonzero(d == 1)[0], np.nonzero(d == -1)[0]):
            bs.append(box(x0 + a * h, y0 + i * h, x0 + b * h, y0 + (i + 1) * h))
    g = unary_union(bs).simplify(h * 0.6)
    out = []
    for q in getattr(g, 'geoms', [g]):
        if q.area < 0.05:
            continue
        out.append([[round(x, 2), round(y, 2)] for x, y in q.exterior.coords])
        out += [[[round(x, 2), round(y, 2)] for x, y in r.coords] for r in q.interiors]
    return out


def pav(pv, h=0.05):
    com = [c for c in pv['comodos'] if c.get('a') or c.get('am')]
    if not com or not pv['base']:
        return 0
    A = np.asarray(pv['base'], float)
    xs = np.r_[A[:, 0], A[:, 2], [c['x'] for c in com]]; ys = np.r_[A[:, 1], A[:, 3], [c['y'] for c in com]]
    x0, y0 = xs.min() - 1, ys.min() - 1
    nx, ny = int((xs.max() + 1 - x0) / h) + 2, int((ys.max() + 1 - y0) / h) + 2
    while nx * ny > 12_000_000:
        h *= 1.25; nx, ny = int((xs.max() + 1 - x0) / h) + 2, int((ys.max() + 1 - y0) / h) + 2
    G = np.zeros((ny, nx), bool)
    for xa, ya, xb, yb in A:
        n = int(max(abs(xb - xa), abs(yb - ya)) / h * 1.5) + 2
        G[((np.linspace(ya, yb, n) - y0) / h).astype(int).clip(0, ny - 1), ((np.linspace(xa, xb, n) - x0) / h).astype(int).clip(0, nx - 1)] = True
    rotulos = []
    for f in FECHA:
        k = max(1, int(f / 2 / h))
        Gf = ndimage.binary_closing(G, structure=np.ones((3, 3)), iterations=k) | G
        lab, _ = ndimage.label(~Gf)
        rotulos.append(lab)
    feitos = 0
    for c in com:
        i, j = int((c['y'] - y0) / h), int((c['x'] - x0) / h)
        alvo = c.get('a')
        achou = None
        for lab in rotulos:
            L = lab[i, j]
            if L == 0:
                w = lab[max(0, i - 6):i + 7, max(0, j - 6):j + 7]; v = w[w > 0]
                L = int(np.bincount(v).argmax()) if len(v) else 0
            if not L or L == lab[0, 0]:
                continue
            m = lab == L
            am = float(m.sum()) * h * h
            if alvo and abs(am - alvo) / alvo <= TOL or (not alvo and 0.8 <= am <= 400):
                achou = (m, am); break
        if achou:
            m, am = achou
            ys_, xs_ = np.nonzero(m)
            sub = m[ys_.min():ys_.max() + 1, xs_.min():xs_.max() + 1]
            c['poly'] = _poligono(sub, x0 + xs_.min() * h, y0 + ys_.min() * h, h)
            c['am'] = round(am, 2)
            if alvo:
                c['err'] = round(abs(am - alvo) / alvo, 3)
            feitos += 1
        elif alvo and (c.get('err') is None or c['err'] > TOL):
            c['poly'] = []  # contorno não fechou: fica o nome, vale a área escrita
            c['err'] = 1.0
    if feitos:
        pv['desenhado'] = True
    return feitos
