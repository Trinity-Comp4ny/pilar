"""Arquitetura sem área escrita: paredes e nome dos ambientes mesmo assim.

O avaliar.py só trabalha quando a planta escreve a área de cada ambiente (é o que ele confere). Muita prancha
não escreve (308, 309 Terras, 362, prancha de elétrica/hidráulica feita sobre a arquitetura).
Para o Raio-X e o 3D a parede e o nome do ambiente bastam. Aqui:
  - paredes: linhas das camadas de parede; se não houver, de todas as camadas que não são cota/texto/hachura/mobiliário;
  - ambiente: texto curto com vocabulário de ambiente (SALA, SUÍTE, BWC...); a área é MEDIDA pelo contorno
    fechado em volta do nome (inundação na grade de paredes) e sai marcada como medida (a=None, a_med=...),
    porque não há área declarada para conferir.
Saída no mesmo formato do avaliar.py (plantas[0].paredes, res[]), com aviso='sem área escrita; área medida'.
Uso: python paredes.py arquivo.dxf
"""
import sys, re, json, math
import numpy as np
import ezdxf

# 308: a parede cortada vem na pena grossa (A_PENA 07) e a esquadria em A_ESQ
PAREDE = re.compile(r'pared|wall|alven|muro|a-door|a-glaz|door|glaz|janel|porta|esquadr|_esq\b|contorno|arq\b|limpo|corte|pena ?0?[5-9]\b|pena ?1\d', re.I)
IGNORA = re.compile(r'demol|simbolog|pontos|chamada|proje[cç]|vidro|cota|dim|text|hach|hatch|mobil|furn|layout|veg|arvor|paisag|eixo|grid|nota|carimbo|selo|legenda|tomada|ilum|lumin|eletr|hidr|esgot|agua|pluv|tubul|condu|piso|forro|defpoints|viewport|vp\b', re.I)
AMB = re.compile(r'^\W*(SALA|ESTAR|JANTAR|COZINHA|COPA|GOURMET|QUARTO|DORM|SU[IÍ]TE|BANHO|BANHEIRO|BWC|WC|LAVABO|LAVANDERIA|[AÁ]REA DE SERV|A\.? ?S\.?\b|SERVI[CÇ]O|'
                 r'GARAGEM|ABRIGO|VARANDA|SACADA|TERRA[CÇ]O|ESCRIT[OÓ]RIO|HOME|CLOSET|CIRCULA[CÇ][AÃ]O|CIRC\.|HALL|ENTRADA|DEP[OÓ]SITO|DESPENSA|'
                 r'TV|ESTUDO|BIBLIOTECA|ACADEMIA|SPA|PISCINA|DECK|SAUNA|ADEGA|CHURRASQ|ESPA[CÇ]O|RECEP[CÇ][AÃ]O|SAL[AÃ]O|COPA|VESTI[AÁ]RIO|'
                 r'T[EÉ]CNICA|CASA DE M|ESCADA|MEZANINO|ATELI|OFICINA|ALMOXARIF|REFEIT|SECRETARIA|DIRETORIA|REUNI|ESPERA|PORTARIA|GUARITA|QUIOSQUE|'
                 r'LAZER|PLAYGROUND|QUADRA|JARDIM|QUINTAL|ESCRIT|ARQUIVO|SANIT|DML|LIXO|ROUPARIA|PASSADORIA|LOFT|SU[IÍ]TE MASTER|HANGAR|GALP)', re.I)


def ler(path):
    d = ezdxf.readfile(path)
    msp = d.modelspace()
    por = {}
    txt = []

    def add(cam, a, b):
        por.setdefault(cam, []).append((a[0], a[1], b[0], b[1]))

    def walk(ents, dep=0, cam_pai=None):
        for e in ents:
            t = e.dxftype()
            cam = e.dxf.layer if (e.dxf.layer != '0' or not cam_pai) else cam_pai
            try:
                if t == 'INSERT':
                    if dep < 3:
                        walk(e.virtual_entities(), dep + 1, cam)
                    continue
                if t in ('TEXT', 'MTEXT'):
                    s = (e.plain_text() if t == 'MTEXT' else e.dxf.text or '').strip()
                    s = ' '.join(s.split())
                    if 2 <= len(s) <= 32 and AMB.search(s):
                        p = e.dxf.insert
                        txt.append((s, p[0], p[1]))
                    continue
                if t == 'LINE':
                    add(cam, e.dxf.start, e.dxf.end)
                elif t == 'LWPOLYLINE':
                    q = [(p[0], p[1]) for p in e.get_points('xy')]
                    if e.closed and len(q) > 2:
                        q.append(q[0])
                    for a, b in zip(q, q[1:]):
                        add(cam, a, b)
                elif t == 'POLYLINE':
                    q = [(v.dxf.location[0], v.dxf.location[1]) for v in e.vertices]
                    for a, b in zip(q, q[1:]):
                        add(cam, a, b)
            except Exception:
                continue

    walk(msp)
    camadas = [k for k in por if PAREDE.search(k) and not IGNORA.search(k)]
    if sum(len(por[k]) for k in camadas) < 50:
        camadas = [k for k in por if not IGNORA.search(k)]
    S = [s for k in camadas for s in por[k]]
    if len(S) > 60000:
        S = S[:60000]
    if not S:
        return dict(arq=path, aviso='sem paredes', plantas=[], res=[])
    A = np.asarray(S, float)
    # escala pela extensão do desenho (casa/galpão: 5 a 300 m de lado)
    ext = float(np.percentile(np.r_[A[:, 0], A[:, 2]], 98) - np.percentile(np.r_[A[:, 0], A[:, 2]], 2))
    u = d.header.get('$INSUNITS', 0)
    esc = {4: 0.001, 5: 0.01, 6: 1.0}.get(u)
    if len(txt) >= 3:
        # distância típica entre nomes de ambiente vizinhos: 2 a 15 m (mesma regra do avaliar.py)
        from scipy.spatial import cKDTree
        P = np.asarray([[x, y] for _, x, y in txt]); nn = cKDTree(P).query(P, k=2)[0][:, 1]; med = float(np.median(nn[nn > 0])) if (nn > 0).any() else 0
        if med:
            esc = 1.0 if med <= 40 else 0.01 if med <= 4000 else 0.001
    elif esc is None or not (3 <= ext * esc <= 2000):
        esc = 1.0 if ext < 400 else 0.01 if ext < 40000 else 0.001
    # descarta segmento de comprimento zero e linha gigante (moldura de prancha)
    L = np.hypot(A[:, 2] - A[:, 0], A[:, 3] - A[:, 1]) * esc
    A = A[(L > 0.02) & (L < 60)]
    res = _ambientes(A, txt, esc)
    return dict(arq=path, aviso='sem área escrita; área medida', esc=esc, camadas=camadas[:40],
                plantas=[dict(camadas=camadas[:40], paredes=[[round(v, 3) for v in s] for s in A[:30000].tolist()])],
                res=res)


def _ambientes(A, txt, esc, passo=0.08):
    """Área medida por inundação a partir do nome, dentro da grade de paredes."""
    if not txt or not len(A):
        return []
    from scipy import ndimage
    h = passo / esc
    x0, y0 = A[:, [0, 2]].min() - h * 4, A[:, [1, 3]].min() - h * 4
    x1, y1 = A[:, [0, 2]].max() + h * 4, A[:, [1, 3]].max() + h * 4
    nx, ny = int((x1 - x0) / h) + 2, int((y1 - y0) / h) + 2
    while nx * ny > 9_000_000:
        h *= 1.25; nx, ny = int((x1 - x0) / h) + 2, int((y1 - y0) / h) + 2
    G = np.zeros((ny, nx), bool)
    for xa, ya, xb, yb in A:
        n = int(max(abs(xb - xa), abs(yb - ya)) / h * 1.5) + 2
        xs = ((np.linspace(xa, xb, n) - x0) / h).astype(int); ys = ((np.linspace(ya, yb, n) - y0) / h).astype(int)
        G[ys.clip(0, ny - 1), xs.clip(0, nx - 1)] = True
    # fecha vão de porta (até ~0,9 m) para o ambiente não vazar pela porta
    k = max(1, int(0.45 / (h * esc)))
    Gf = ndimage.binary_closing(G, structure=np.ones((3, 3)), iterations=k) | G
    lab, n = ndimage.label(~Gf)
    borda = set(np.unique(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    tam = ndimage.sum(np.ones_like(lab), lab, index=np.arange(n + 1))
    out, vistos = [], set()
    for s, x, y in txt:
        i, j = int((y - y0) / h), int((x - x0) / h)
        if not (0 <= i < ny and 0 <= j < nx):
            continue
        L = lab[i, j]
        if L == 0:  # nome em cima de linha: procura a célula livre mais perto
            win = lab[max(0, i - 6):i + 7, max(0, j - 6):j + 7]
            vals = win[win > 0]
            L = int(np.bincount(vals).argmax()) if len(vals) else 0
        a = None; poly = None
        if L and L not in borda:
            am = float(tam[L]) * (h * esc) ** 2
            if 0.8 <= am <= 400:
                a = round(am, 2)
                if L not in vistos:
                    m = lab == L
                    try:
                        from skimage import measure
                        c = max(measure.find_contours(np.pad(m, 1).astype(float), 0.5), key=len)
                        poly = [[[round(x0 + (q[1] - 1) * h, 2), round(y0 + (q[0] - 1) * h, 2)] for q in c[::max(1, len(c) // 60)]]]
                    except Exception:
                        ys_, xs_ = np.nonzero(m)
                        poly = [[[round(x0 + xs_.min() * h, 2), round(y0 + ys_.min() * h, 2)], [round(x0 + xs_.max() * h, 2), round(y0 + ys_.min() * h, 2)],
                                 [round(x0 + xs_.max() * h, 2), round(y0 + ys_.max() * h, 2)], [round(x0 + xs_.min() * h, 2), round(y0 + ys_.max() * h, 2)]]]
                vistos.add(L)
        out.append(dict(n=s, a=None, a_med=a, medida=True, x=round(x, 3), y=round(y, 3), poly=poly, pl=0))
    return out[:400]


if __name__ == '__main__':
    print(json.dumps(ler(sys.argv[1]), ensure_ascii=False))
