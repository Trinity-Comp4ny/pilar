"""Composição de faces: o ambiente declarado pode ser a soma de várias regiões fechadas do desenho
(bacia + prainha + lâmina na piscina; garagem + área impermeável; hall + vestíbulo + escada).
Escolhe a união (face da semente + até 3 vizinhas sem outra semente) cuja área fica mais perto da escrita.
Cada peça vem do DWG, com os textos que ela contém como justificativa. Nada é desenhado à mão."""
import itertools
from shapely.geometry import Point
from shapely.ops import unary_union


_ARV = {}
def _arvore(faces):
    k = id(faces)
    if k not in _ARV or _ARV[k][0] is not faces:
        from shapely.strtree import STRtree
        _ARV[k] = (faces, STRtree(faces) if faces else None)
    return _ARV[k][1]
def compor(faces, semente, escrita, outras_sementes, textos, tol=0.04, max_pecas=3):
    T = _arvore(faces)
    if T is None:
        return None
    base = [faces[int(j)] for j in T.query(Point(semente)) if faces[int(j)].contains(Point(semente))]
    if not base:
        return None
    base = min(base, key=lambda f: f.area)
    if base.area > 3 * escrita:
        return None          # face da semente vazou: composição não ajuda, precisa de divisão
    viz = [faces[int(j)] for j in T.query(base.buffer(0.08))]
    livres = [f for f in viz
              if f is not base and f.area < 1.5 * escrita and f.buffer(0.08).intersects(base)
              and not any(f.contains(Point(p)) for p in outras_sementes)]
    livres = sorted(livres, key=lambda f: -f.area)[:9]
    melhor = (abs(base.area - escrita), ())
    for r in range(1, max_pecas + 1):
        for c in itertools.combinations(livres, r):
            e = abs(base.area + sum(f.area for f in c) - escrita)
            if e < melhor[0] - 1e-9:
                melhor = (e, c)
    pecas = [base, *melhor[1]]
    area = sum(f.area for f in pecas)
    dev = (area - escrita) / escrita
    if abs(dev) > tol:
        return None
    desc = []
    for i, f in enumerate(pecas):
        ts = [t for x, y, t in textos if f.contains(Point(x, y))][:3]
        desc.append(dict(area=round(f.area, 2), textos=ts, principal=(i == 0)))
    return dict(area=area, dev=dev, geom=unary_union(pecas), pecas=desc)
