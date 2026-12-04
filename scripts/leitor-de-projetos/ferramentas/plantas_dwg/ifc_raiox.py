"""Raio-X a partir do IFC: tudo o que o modelo BIM já sabe, por pavimento, em metros.

Lê arquitetura (parede, porta, janela, ambiente com nome e área, piso/forro/revestimento, telhado),
estrutura (pilar, viga, laje, fundação) e instalações (tubo, conexão, eletroduto/eletrocalha, cabo,
quadro, louça, luminária, tomada), com o sistema de cada tubo (IfcSystem ou nome).
No IFC nada é inferido: é o que o projetista modelou. O que faltar no modelo, falta aqui (e o evento diz).
Uso: python ifc_raiox.py arquivo.ifc saida.json
"""
import sys, json, re, time, collections, math
import numpy as np
import ifcopenshell, ifcopenshell.geom as G
import ifcopenshell.util.element as UE
from shapely.geometry import MultiPoint, Polygon
from shapely.ops import unary_union

GRUPOS = {
    'parede': ['IfcWall', 'IfcWallStandardCase', 'IfcCurtainWall'],
    'porta': ['IfcDoor'], 'janela': ['IfcWindow'],
    'ambiente': ['IfcSpace'],
    'acabamento': ['IfcCovering'],
    'telhado': ['IfcRoof'],
    'pilar': ['IfcColumn'], 'viga': ['IfcBeam'], 'laje': ['IfcSlab'],
    'fundação': ['IfcFooting', 'IfcPile'],
    'escada': ['IfcStair', 'IfcStairFlight', 'IfcRamp'],
    'guarda-corpo': ['IfcRailing'],
    # IFC2X3 (Revit antigo) chama tubo e eletroduto de IfcFlowSegment/IfcFlowFitting: o nome do tipo decide
    'tubo': ['IfcPipeSegment', 'IfcPipeFitting', 'IfcDuctSegment', 'IfcDuctFitting', 'IfcFlowSegment', 'IfcFlowFitting'],
    'eletroduto': ['IfcCableCarrierSegment', 'IfcCableCarrierFitting', 'IfcCableSegment', 'IfcCableFitting'],
    'peça': ['IfcFlowTerminal', 'IfcFlowMovingDevice', 'IfcSanitaryTerminal', 'IfcLightFixture', 'IfcOutlet', 'IfcSwitchingDevice', 'IfcElectricDistributionBoard',
             'IfcDistributionBoard', 'IfcFlowController', 'IfcValve', 'IfcTank', 'IfcPump', 'IfcJunctionBox', 'IfcFireSuppressionTerminal',
             'IfcFlowStorageDevice', 'IfcElectricAppliance', 'IfcProtectiveDevice', 'IfcDistributionChamberElement', 'IfcWasteTerminal'],
}
SIS = [('água quente', r'quente|\bAQ\b|hot'), ('água fria', r'fria|\bAF\b|pot[aá]vel|cold|domestic'), ('esgoto', r'esgoto|sanit|\bES\b|waste|sewer|ventila'),
       ('pluvial', r'pluvi|\bAP\b|storm|rain'), ('gás', r'g[aá]s'), ('incêndio', r'inc[eê]ndio|hidrante|sprink|fire'),
       ('eletroduto teto', r'teto|forro|ceiling'), ('eletroduto piso', r'piso|floor|contrapiso')]
PECA = [('quadro', r'quadro|board|\bQD|painel|distribution'), ('luminária', r'lumin|light|spot'), ('tomada', r'tomada|outlet|socket'),
        ('interruptor', r'interrupt|switch'), ('ralo', r'ralo|drain|grelha'), ('registro', r'registro|valve|v[aá]lvula'),
        ('louça', r'vaso|bacia|lavat|pia|cuba|sanitary|chuveiro|ducha|torneira'), ('reservatório', r'reserv|tank|caixa d')]


def sistema(el, grupo, nome):
    try:
        import ifcopenshell.util.system as US
        for s in US.get_element_systems(el) or []:
            t = (s.Name or '') + ' ' + (getattr(s, 'ObjectType', '') or '')
            for k, p in SIS:
                if re.search(p, t, re.I):
                    return k
    except Exception:
        pass
    for k, p in SIS:
        if re.search(p, nome, re.I):
            return k
    return 'eletroduto' if grupo == 'eletroduto' else ('hidráulica' if grupo == 'tubo' else None)


def main(path, out):
    t0 = time.time()
    m = ifcopenshell.open(path)
    st = G.settings(); st.set(st.USE_WORLD_COORDS, True)
    try:
        import ifcopenshell.util.unit as UN
        k = UN.calculate_unit_scale(m)
    except Exception:
        k = 1.0
    pavs = collections.OrderedDict()
    for s in sorted(m.by_type('IfcBuildingStorey'), key=lambda s: (s.Elevation or 0)):
        pavs[s.id()] = dict(nome=s.Name or 'pavimento', cota=round((s.Elevation or 0) * k, 2), paredes=[], portas=[], janelas=[], comodos=[],
                            acabamentos=collections.Counter(), telhado=[], pilares=[], vigas=[], lajes=[], fundacao=[], escadas=[], rotas=[], equip=[])
    sem = dict(nome='sem pavimento', cota=None, paredes=[], portas=[], janelas=[], comodos=[], acabamentos=collections.Counter(), telhado=[],
               pilares=[], vigas=[], lajes=[], fundacao=[], escadas=[], rotas=[], equip=[])
    cont = collections.Counter(); falha = collections.Counter()
    for grupo, classes in GRUPOS.items():
        for c in classes:
            try:
                els = m.by_type(c, include_subtypes=False)
            except Exception:
                continue
            for el in els:
                if time.time() - t0 > 1400:
                    falha['tempo esgotado'] += 1; continue
                nome = ' '.join(x for x in (el.Name, getattr(el, 'ObjectType', None), str(getattr(el, 'PredefinedType', '') or '')) if x)
                if c in ('IfcFlowSegment', 'IfcFlowFitting') and re.search(r'condu|eletrod|cabo|cable|bandeja|eletrocalha|leito', nome, re.I):
                    grupo_el = 'eletroduto'
                else:
                    grupo_el = grupo
                ct = UE.get_container(el)
                if ct is None and grupo == 'ambiente':
                    ct = UE.get_aggregate(el)
                P = pavs.get(ct.id(), sem) if ct is not None else sem
                if grupo == 'acabamento':
                    P['acabamentos'][str(getattr(el, 'PredefinedType', '') or 'outro').lower()] += 1
                    cont[grupo] += 1
                    continue
                try:
                    sh = G.create_shape(st, el)
                    V = np.asarray(sh.geometry.verts, float).reshape(-1, 3) * 1.0
                except Exception:
                    falha[c] += 1; continue
                if not len(V):
                    continue
                cont[grupo] += 1
                xy = V[:, :2]; z0, z1 = float(V[:, 2].min()), float(V[:, 2].max())
                if grupo_el in ('tubo', 'eletroduto', 'viga'):
                    grupo = grupo_el
                    # linha de centro: eixo principal dos vértices
                    c0 = xy.mean(0); u, s_, vt = np.linalg.svd(xy - c0, full_matrices=False)
                    d = vt[0]; pr = (xy - c0) @ d
                    a, b = c0 + d * pr.min(), c0 + d * pr.max()
                    vert = (z1 - z0) > max(0.3, np.linalg.norm(b - a) * 1.5)
                    seg = dict(p=[[round(a[0], 3), round(a[1], 3)], [round(b[0], 3), round(b[1], 3)]], z=[round(z0, 2), round(z1, 2)])
                    if grupo == 'viga':
                        P['vigas'].append(dict(seg, n=el.Name))
                    elif vert or np.linalg.norm(b - a) < 0.05:
                        P['equip'].append(dict(t='subida/descida', x=round(c0[0], 3), y=round(c0[1], 3), s=sistema(el, grupo, nome), z=[round(z0, 2), round(z1, 2)]))
                    else:
                        P['rotas'].append(dict(seg, s=sistema(el, grupo, nome), cls=c[3:]))
                    continue
                try:
                    hull = MultiPoint([tuple(q) for q in xy]).convex_hull
                except Exception:
                    continue
                poly = [[round(x, 3), round(y, 3)] for x, y in (hull.exterior.coords if hasattr(hull, 'exterior') else [])]
                if grupo == 'parede':
                    r = hull.minimum_rotated_rectangle
                    P['paredes'].append(dict(poly=[[round(x, 3), round(y, 3)] for x, y in r.exterior.coords], z=[round(z0, 2), round(z1, 2)]))
                elif grupo in ('porta', 'janela'):
                    P[grupo + 's'].append(dict(x=round(hull.centroid.x, 3), y=round(hull.centroid.y, 3), n=el.Name, z=[round(z0, 2), round(z1, 2)]))
                elif grupo == 'ambiente':
                    # contorno do ambiente: fatia no piso (vértices perto do z mínimo)
                    base = V[V[:, 2] < z0 + 0.05][:, :2]
                    try:
                        pg = MultiPoint([tuple(q) for q in base]).convex_hull if len(base) >= 3 else hull
                    except Exception:
                        pg = hull
                    nm = (el.LongName or el.Name or '').strip()
                    area = None
                    try:
                        q = UE.get_psets(el)
                        for ps in q.values():
                            for kk, vv in ps.items():
                                if re.search(r'NetFloorArea|GrossFloorArea|^Area$|Área', kk) and isinstance(vv, (int, float)):
                                    area = round(float(vv), 2); break
                            if area: break
                    except Exception:
                        pass
                    P['comodos'].append(dict(n=nm, num=el.Name, a=area or round(pg.area, 2), a_modelo=round(pg.area, 2), x=round(pg.centroid.x, 3), y=round(pg.centroid.y, 3),
                                             poly=[[round(x, 3), round(y, 3)] for x, y in pg.exterior.coords] if hasattr(pg, 'exterior') else [], pd=round(z1 - z0, 2)))
                elif grupo == 'pilar':
                    P['pilares'].append(dict(n=el.Name, poly=poly, z=[round(z0, 2), round(z1, 2)]))
                elif grupo in ('laje', 'telhado', 'fundação', 'escada'):
                    key = {'laje': 'lajes', 'telhado': 'telhado', 'fundação': 'fundacao', 'escada': 'escadas'}[grupo]
                    P[key].append(dict(n=el.Name, poly=poly, z=[round(z0, 2), round(z1, 2)]))
                elif grupo == 'peça':
                    tipo = next((kk for kk, p in PECA if re.search(p, nome + ' ' + c, re.I)), c[3:])
                    P['equip'].append(dict(t=tipo, x=round(hull.centroid.x, 3), y=round(hull.centroid.y, 3), s=sistema(el, 'peça', nome), n=(el.Name or '')[:40], z=[round(z0, 2), round(z1, 2)]))
    lista = [p for p in list(pavs.values()) + [sem] if any(p[k] for k in ('paredes', 'comodos', 'pilares', 'vigas', 'lajes', 'rotas', 'equip', 'telhado'))]
    for p in lista:
        p['acabamentos'] = dict(p['acabamentos'])
    res = dict(arq=path, origem='ifc', schema=m.schema, unidade_m=k, pavimentos=lista, resumo=dict(cont), falhas=dict(falha), seg=round(time.time() - t0, 1))
    json.dump(res, open(out, 'w'), ensure_ascii=False)
    print(json.dumps(dict(resumo=res['resumo'], falhas=res['falhas'], pavimentos=[(p['nome'], p['cota']) for p in lista], seg=res['seg']), ensure_ascii=False))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
