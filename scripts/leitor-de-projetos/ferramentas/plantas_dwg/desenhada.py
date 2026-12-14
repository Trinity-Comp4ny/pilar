"""Planta desenhada (reconstruída) -> formato de obra do Planta da Obra.

A 251 tem uma leitura revisada (resultados/dados.json): grade de 5 cm onde cada célula é parede (255), fora (0) ou o
id do ambiente. Cada ambiente vira um polígono fechado próprio, com a área declarada; as paredes saem da própria
grade. É o padrão "desenhar": o sistema redesenha a planta, não cola o DWG.
"""
import json
from shapely.geometry import box
from shapely.ops import unary_union

R = 0.05
PAREDE = 255
NOMES = ['térreo', 'superior']


def _grade(p):
    out = {}
    for y, row in enumerate(p['rows']):
        x = 0
        for i in range(0, len(row), 2):
            v, n = row[i], row[i + 1]
            if v:
                out.setdefault(v, []).append(box(x * R, (p['h'] - y - 1) * R, (x + n) * R, (p['h'] - y) * R))
            x += n
    return {v: unary_union(bs) for v, bs in out.items()}


def _aneis(g):
    gs = getattr(g, 'geoms', [g])
    for q in gs:
        if q.area < 0.02:
            continue
        q = q.simplify(0.01)
        yield [[round(x, 2), round(y, 2)] for x, y in q.exterior.coords]
        for h in q.interiors:
            yield [[round(x, 2), round(y, 2)] for x, y in h.coords]


def pavs(path):
    d = json.load(open(path))
    lista = []
    for k, p in enumerate(d['pav']):
        G = _grade(p)
        H = p['h']
        pt = lambda c, r: (round(c * R, 2), round((H - r) * R, 2))
        pv = dict(nome=NOMES[k] if k < len(NOMES) else 'pavimento %d' % k, base=[], comodos=[], pilares=[], vigas=[], rotas=[], equip=[], textos=[],
                  fontes=[dict(disc='arquitetura (revisada)', arquivo='leitura revisada da 251')], metros={}, desenhado=True, cota=k * 3.6)
        if PAREDE in G:
            for a in _aneis(G[PAREDE]):
                pv['base'] += [[*p0, *p1] for p0, p1 in zip(a, a[1:])]
        for r in p['rooms']:
            g = G.get(r['id'])
            if g is None:
                continue
            x, y = pt(r['cx'], r['cy'])
            med = round(g.area, 2)
            pv['comodos'].append(dict(n=r['n'], a=r['a'], am=med, x=x, y=y, err=None, inf=False, pd=r.get('pd') or 2.8, per=r.get('per'),
                                      nota=r.get('nota'), poly=list(_aneis(g))))
        for q in d['pil']:
            if q.get('k', 0) != k and k:
                continue
            cx, cy = pt(q['c'], q['r']); b, h = q['b'] / 2, q['h'] / 2
            pv['pilares'].append(dict(n=q['n'], poly=[[cx - b, cy - h], [cx + b, cy - h], [cx + b, cy + h], [cx - b, cy + h], [cx - b, cy - h]]))
        for q in d['inst']:
            if q.get('k', 0) == k:
                x, y = pt(q['c'], q['r'])
                pv['equip'].append(dict(t=q['t'], s=q.get('cat'), x=x, y=y))
        lista.append(pv)
    return lista


if __name__ == '__main__':
    import sys
    for pv in pavs(sys.argv[1]):
        print(pv['nome'], len(pv['base']), [(c['n'], c['a'], c['am']) for c in pv['comodos']], len(pv['pilares']), len(pv['equip']))
