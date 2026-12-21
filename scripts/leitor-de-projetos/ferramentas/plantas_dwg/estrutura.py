"""Estrutura em planta (forma): pilares, vigas, lajes e fundação a partir da prancha DWG/DXF.

Regras (genéricas; refinar com cada obra e registrar em docs/architecture/leitor-de-projetos/plantas-dwg.md):
  - pilar: contorno fechado pequeno (0,01 a 1,5 m²) em camada de pilar/coluna, ou hatch sólido nessas camadas;
    o nome (P1, P12...) é o texto P<n> mais perto;
  - viga: linhas em camada de viga; o nome (V1, V12...) vem do texto V<n> mais perto;
  - laje: texto L<n> e contorno fechado grande em camada de laje;
  - fundação: estaca/sapata/bloco/baldrame pelo nome da camada.
Unidades: devolve na unidade do desenho e `esc` (metros por unidade).
"""
import sys, re, json, math, collections
import ezdxf
from shapely.geometry import Polygon, Point

R_PIL = re.compile(r'pilar|pil\b|^pil|colun|column|-col|s-col|nasce|morre', re.I)
R_VIG = re.compile(r'viga|vig\b|^vig|beam|s-beam', re.I)
R_LAJ = re.compile(r'laje|slab|s-slab', re.I)
R_FUN = re.compile(r'estaca|sapata|bloco|baldrame|funda|radier|tubul[aã]o', re.I)
R_IGN = re.compile(r'cota|dim|texto|text|hach|nota|carimbo|selo|legenda|eixo|grid|arm', re.I)


def escala(doc):
    u = doc.header.get('$INSUNITS', 0)
    return {1: 0.0254, 4: 0.001, 5: 0.01, 6: 1.0}.get(u)


def ler(path):
    d = ezdxf.readfile(path)
    msp = d.modelspace()
    pil, vig, laj, fun, txt, base = [], [], [], [], [], []
    cont = collections.Counter()

    def pts_de(e):
        t = e.dxftype()
        if t == 'LWPOLYLINE':
            return [(p[0], p[1]) for p in e.get_points('xy')], bool(e.closed)
        if t == 'POLYLINE':
            return [(v.dxf.location[0], v.dxf.location[1]) for v in e.vertices], bool(e.is_closed)
        if t == 'LINE':
            return [(e.dxf.start[0], e.dxf.start[1]), (e.dxf.end[0], e.dxf.end[1])], False
        return None, False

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
                    m = re.match(r'^\s*([A-Z]{1,2})\s?(\d{1,3}[A-Z]?)\b', s)
                    if m:
                        p = e.dxf.insert
                        # a camada do texto diz se é nome de pilar ou de viga (TQS: "FO-Textos dos pilares"); senão, a letra
                        k = 'P' if R_PIL.search(cam) else 'V' if R_VIG.search(cam) else 'L' if R_LAJ.search(cam) else m.group(1)[0]
                        txt.append((k, p[0], p[1], m.group(1) + m.group(2)))
                    continue
                if R_IGN.search(cam):
                    continue
                if t == 'CIRCLE' and R_FUN.search(cam):
                    c_, r_ = e.dxf.center, e.dxf.radius
                    fun.append([(c_[0] + r_ * math.cos(a * math.pi / 6), c_[1] + r_ * math.sin(a * math.pi / 6)) for a in range(13)]); cont['estaca'] += 1
                    continue
                if t == 'HATCH' and R_PIL.search(cam):
                    for pth in e.paths:
                        v = [(q[0], q[1]) for q in getattr(pth, 'vertices', [])]
                        if len(v) >= 3:
                            pil.append(v); cont['pilar_hatch'] += 1
                    continue
                q, fechado = pts_de(e)
                if not q:
                    continue
                if R_PIL.search(cam) and (fechado or (len(q) >= 4 and math.dist(q[0], q[-1]) < 1e-6)):
                    pil.append(q); cont['pilar'] += 1
                elif R_VIG.search(cam):
                    vig.append(q); cont['viga'] += 1
                elif R_LAJ.search(cam):
                    laj.append(q); cont['laje'] += 1
                elif R_FUN.search(cam):
                    fun.append(q); cont['fundação'] += 1
                else:
                    if len(base) < 30000:
                        base.extend([[a[0], a[1], b[0], b[1]] for a, b in zip(q, q[1:])])
            except Exception as ex:
                cont['falha:' + type(ex).__name__] += 1

    walk(msp)
    esc = escala(d)
    # TQS declara mm e desenha em m (276): a escala sai do tamanho típico do pilar (14 a 100 cm de lado)
    lados = []
    for q in pil[:200]:
        try:
            xs = [a[0] for a in q]; ys = [a[1] for a in q]; lados.append(min(max(xs) - min(xs), max(ys) - min(ys)))
        except Exception:
            pass
    if lados:
        md = sorted(lados)[len(lados) // 2]
        esc = 1.0 if md < 2 else 0.01 if md < 200 else 0.001
    # pilares: dedup e área plausível
    out_p, vistos = [], set()
    for q in pil:
        try:
            pg = Polygon(q)
            if not pg.is_valid:
                pg = pg.buffer(0)
        except Exception:
            continue
        a = pg.area * (esc or 1) ** 2
        if esc and not (0.01 <= a <= 1.5):
            continue
        c = pg.centroid
        k = (round(c.x, 2), round(c.y, 2))
        if k in vistos:
            continue
        vistos.add(k)
        nome = None
        tp = [t for t in txt if t[0] == 'P']
        if tp:
            n = min(tp, key=lambda t: math.hypot(t[1] - c.x, t[2] - c.y))
            if math.hypot(n[1] - c.x, n[2] - c.y) * (esc or 1) < 1.2:
                nome = n[3]
        bx = pg.bounds
        out_p.append(dict(n=nome, x=round(c.x, 3), y=round(c.y, 3), poly=[[round(x, 3), round(y, 3)] for x, y in pg.exterior.coords],
                          b=round((bx[2] - bx[0]) * (esc or 1), 3), h=round((bx[3] - bx[1]) * (esc or 1), 3)))
    vigas = []
    tv = [t for t in txt if t[0] == 'V']
    for q in vig:
        mx = (q[0][0] + q[-1][0]) / 2; my = (q[0][1] + q[-1][1]) / 2
        nome = None
        if tv:
            n = min(tv, key=lambda t: math.hypot(t[1] - mx, t[2] - my))
            if math.hypot(n[1] - mx, n[2] - my) * (esc or 1) < 1.5:
                nome = n[3]
        vigas.append(dict(n=nome, p=[[round(x, 3), round(y, 3)] for x, y in q]))
    return dict(arq=path, esc=esc, pilares=out_p, vigas=vigas[:8000],
                lajes=[[[round(x, 3), round(y, 3)] for x, y in q] for q in laj][:500],
                fundacao=[[[round(x, 3), round(y, 3)] for x, y in q] for q in fun][:3000],
                base=[[round(v, 3) for v in s] for s in base[:20000]],
                resumo=dict(pilares=len(out_p), vigas=len(vigas), lajes=len(laj), fundacao=len(fun), cont=dict(cont)))


if __name__ == '__main__':
    print(json.dumps(ler(sys.argv[1]), ensure_ascii=False))
