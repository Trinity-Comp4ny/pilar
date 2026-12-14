"""Modelo glTF (convertido do IFC) -> o mesmo formato de obra do Planta da Obra (pavimentos, paredes, ambientes).

O modelo 3D já traz a geometria real; daqui sai a planta 2D e a ficha de cada ambiente, com área, pé-direito e
volume medidos no próprio modelo (fonte: IFC, nada estimado). meta.json liga cada nó (GlobalId) a [classe IFC,
pavimento, nome].
Uso: python glb_para_planta.py modelo.glb meta.json saida.json "Nome da obra"
"""
import sys, json, struct, collections
import numpy as np
from shapely.geometry import Polygon, MultiPolygon
from shapely.ops import unary_union

PAVN = {'T/FDN': 'fundação', 'Level 1': 'térreo', 'Level 2': 'superior', 'Roof': 'cobertura'}
TIPO = {4: np.uint32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8, 5126: np.float32}


def ler_glb(path):
    b = open(path, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + n])
    bin_ = b[20 + n + 8:]
    return j, bin_


def acessor(j, bin_, i):
    a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]
    k = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
    dt = TIPO[a['componentType']]
    off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    arr = np.frombuffer(bin_, dtype=dt, count=a['count'] * k, offset=off)
    return arr.reshape(-1, k) if k > 1 else arr


def matriz(no):
    if 'matrix' in no:
        return np.asarray(no['matrix'], float).reshape(4, 4).T
    M = np.eye(4)
    if 'scale' in no:
        M = np.diag(list(no['scale']) + [1.0]) @ M
    if 'rotation' in no:
        x, y, z, w = no['rotation']
        R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                      [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                      [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
        Rm = np.eye(4); Rm[:3, :3] = R; M = Rm @ M
    if 'translation' in no:
        T = np.eye(4); T[:3, 3] = no['translation']; M = T @ M
    return M


def elementos(j, bin_, meta):
    """Para cada nó do meta: triângulos em coordenadas de planta (x, y, altura)."""
    out = collections.defaultdict(list)
    def anda(i, M, dono):
        no = j['nodes'][i]; Mi = M @ matriz(no)
        nm = no.get('name')
        if nm in meta:
            dono = nm
        if 'mesh' in no and dono:
            for pr in j['meshes'][no['mesh']]['primitives']:
                P = acessor(j, bin_, pr['attributes']['POSITION']).astype(float)
                P = (np.c_[P, np.ones(len(P))] @ Mi.T)[:, :3]
                I = acessor(j, bin_, pr['indices']).astype(int).reshape(-1, 3) if 'indices' in pr else np.arange(len(P)).reshape(-1, 3)
                # glTF tem Y para cima: planta = (X, -Z), altura = Y
                Q = np.c_[P[:, 0], -P[:, 2], P[:, 1]]
                out[dono].append(Q[I])
        for c in no.get('children', []):
            anda(c, Mi, dono)
    for r in j['scenes'][j.get('scene', 0)]['nodes']:
        anda(r, np.eye(4), None)
    return {k: np.concatenate(v) for k, v in out.items()}


def pegada(T, so_base=True):
    """Polígono da pegada: triângulos de baixo (ou todos) projetados e unidos."""
    z0 = T[:, :, 2].min()
    if so_base:
        m = (T[:, :, 2] < z0 + 0.02).all(1)
        if m.sum() >= 1:
            T = T[m]
    ps = []
    for t in T:
        p = Polygon(t[:, :2])
        if p.area > 1e-6:
            ps.append(p)
    if not ps:
        return None
    return unary_union(ps).buffer(0.002).buffer(-0.002)


def aneis(g):
    gs = g.geoms if isinstance(g, MultiPolygon) else [g]
    for p in gs:
        if p.is_empty:
            continue
        yield list(p.exterior.coords)
        for h in p.interiors:
            yield list(h.coords)


def main(glb, meta_p, saida, nome):
    j, bin_ = ler_glb(glb)
    meta = json.load(open(meta_p))
    E = elementos(j, bin_, meta)
    pavs = collections.OrderedDict()
    for gid, T in E.items():
        tipo, pav, nm = meta[gid]
        P = pavs.setdefault(pav, dict(nome=PAVN.get(pav, pav), base=[], comodos=[], pilares=[], vigas=[], rotas=[], equip=[], textos=[], lajes=[], telhado=[],
                                      fontes=[dict(disc='arquitetura (IFC)', arquivo='Duplex Apartment (buildingSMART)')], metros={}, ifc=True, z=[]))
        z0, z1 = float(T[:, :, 2].min()), float(T[:, :, 2].max())
        if tipo in ('IfcWallStandardCase', 'IfcWall'):
            g = pegada(T)
            if g is not None:
                for a in aneis(g):
                    P['base'] += [[round(p[0], 2), round(p[1], 2), round(q[0], 2), round(q[1], 2)] for p, q in zip(a, a[1:])]
            P['z'].append(z0)
        elif tipo == 'IfcSpace':
            g = pegada(T)
            if g is None or g.area < 0.3:
                continue
            maior = max(g.geoms, key=lambda x: x.area) if isinstance(g, MultiPolygon) else g
            c = maior.representative_point()
            pd = round(z1 - z0, 2)
            P['comodos'].append(dict(n=nm, a=round(g.area, 2), am=None, x=round(c.x, 2), y=round(c.y, 2), err=None, inf=False, pd=pd,
                                     per=round(maior.exterior.length, 2), vol=round(g.area * pd, 2), fonte='IFC',
                                     poly=[[[round(x, 2), round(y, 2)] for x, y in maior.exterior.coords]]))
        elif tipo in ('IfcSlab', 'IfcRoof', 'IfcCovering', 'IfcFooting'):
            g = pegada(T, so_base=False)
            if g is not None:
                k = 'telhado' if tipo == 'IfcRoof' else 'lajes'
                if tipo != 'IfcCovering':
                    P[k] += [[[round(x, 2), round(y, 2)] for x, y in a] for a in aneis(g)][:20]
        elif tipo in ('IfcColumn',):
            g = pegada(T)
            if g is not None:
                P['pilares'] += [dict(n=nm, poly=[[round(x, 2), round(y, 2)] for x, y in a]) for a in aneis(g)][:1]
        elif tipo == 'IfcBeam':
            xy = T.reshape(-1, 3)[:, :2]; c0 = xy.mean(0); u, s, vt = np.linalg.svd(xy - c0, full_matrices=False); d = vt[0]; pr = (xy - c0) @ d
            a, b = c0 + d * pr.min(), c0 + d * pr.max()
            P['vigas'].append(dict(n=nm, p=[[round(a[0], 2), round(a[1], 2)], [round(b[0], 2), round(b[1], 2)]]))
        elif tipo in ('IfcDoor', 'IfcWindow'):
            c = T.reshape(-1, 3).mean(0)
            P['equip'].append(dict(t='porta' if tipo == 'IfcDoor' else 'janela', s=None, x=round(float(c[0]), 2), y=round(float(c[1]), 2)))
    ordem = ['T/FDN', 'Level 1', 'Level 2', 'Roof']
    lista = []
    for k in sorted(pavs, key=lambda k: ordem.index(k) if k in ordem else 9):
        P = pavs[k]
        P['cota'] = round(min(P['z']), 2) if P['z'] else None
        del P['z']
        lista.append(P)
    out = dict(obra='duplex', nome=nome, pavs=lista, ifc=[dict(arquivo='Duplex_A_20110907.ifc', disc='arquitetura', schema='IFC2X3')], modelo='duplex.glb.txt',
               fonte='BSI (2020), "Duplex Apartment Test Files", buildingSMART International, CC BY 4.0', eventos=[])
    json.dump(out, open(saida, 'w'), ensure_ascii=False, separators=(',', ':'))
    print({p['nome']: (len(p['base']), len(p['comodos']), round(sum(c['a'] for c in p['comodos']), 1)) for p in lista})


if __name__ == '__main__':
    main(*sys.argv[1:5])
