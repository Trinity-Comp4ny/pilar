"""Instalações (hidráulica e elétrica) como traçado, não como ponto.

Lê a prancha DWG/DXF de instalações e devolve:
  rotas   : trechos de tubo/eletroduto com o sistema (água fria, água quente, esgoto, pluvial, gás,
            eletroduto de teto, de piso, fiação), como linhas de centro;
  equip   : peças pontuais (quadro, caixa, ralo, registro, chuveiro, luminária, tomada...);
  base    : linhas da arquitetura de fundo (xref "LIMPO" ou camadas de arquitetura), para contexto;
  textos  : diâmetros e identificadores de circuito perto das rotas.

Regras (vindas da 251, exportação Revit):
  - O Revit exporta o corpo do tubo como HATCH na camada Tubulação/Conduites; a cor diz o sistema
    (vermelho = água quente, azul = água fria). A linha de centro sai do retângulo mínimo do hatch.
  - Eletroduto: tipo de linha "Dash" = piso, "Dash dot" = teto, contínua = parede/sem indicação.
  - A planta de arquitetura vem como bloco de fundo (nome com LIMPO/ARQ): vira base, não instalação.
Uso: python instalacoes.py arquivo.dxf > saida.json
"""
import sys, re, json, math, collections
import ezdxf
import ezdxf.bbox
from shapely.geometry import Polygon

CAM_ROTA = re.compile(r'_em vista_|em vista|tubula|tubo|pipe|conduit|eletrod|fia[cç]|circuit|conex|subida|descida|esgot|pluvi|[aá]gua|\bAF\b|\bAQ\b|^H-|^E-|g[aá]s|hidr|sanit|el[eé]tr|infra', re.I)
CAM_IGNORA = re.compile(r'cota|dim|texto|text|nota|anota|hatch|corte|legenda|carimbo|selo|viewport|defpoints|hidden|detal|identific|isom', re.I)
CAM_BASE = re.compile(r'limpo|_dwg\b|\barq\b|-arq-|arquitet|xref|fundo', re.I)

EQUIP = [
    ('quadro', r'quadro|\bqd[cflg]?\b|\bqgbt\b|painel|centro de distribui'),
    ('medidor', r'medidor|medi[cç][aã]o|hidr[oô]metro'),
    ('luminária', r'lumin|light|lumi|arandela|spot|pendente|plafon'),
    ('tomada', r'tomada|socket|receptacle|tug|tue'),
    ('interruptor', r'interrupt|switch|pulsador'),
    ('caixa elétrica', r'e-infra-caixa|caixa (retangular|octogonal|4x|de passagem)'),
    ('ralo', r'ralo|grelha|drain'),
    ('caixa de inspeção', r'caixa de inspe|caixa de gordura|caixa sifonada|\bci\b|\bcg\b|\bcs\b'),
    ('registro', r'registro|valve|v[aá]lvula'),
    ('chuveiro', r'chuveiro|ducha|shower'),
    ('torneira', r'torneira|misturador|monocomando|faucet'),
    ('vaso/descarga', r'vaso|bacia|descarga|toilet|wc'),
    ('reservatório', r'reserv|caixa d.?[aá]gua|tank|boiler|aquecedor'),
    ('subida/descida', r'subida|descida|\btq\b|\bTQ|tubo de queda|coluna'),
]
EQUIP = [(k, re.compile(p, re.I)) for k, p in EQUIP]

SIS_NOME = re.compile(r'(?P<s>[aá]gua quente|\bAQ\b|[aá]gua fria|\bAF\b|[aá]gua pot[aá]vel|esgoto|\bES\b|\bEP\b|pluvial|ventila|g[aá]s|inc[eê]ndio|hidrante|sprinkler)', re.I)


def sistema_por_texto(t):
    m = SIS_NOME.search(t or '')
    if not m:
        return None
    s = m.group('s').lower()
    if 'quente' in s or s == 'aq': return 'água quente'
    if 'fria' in s or s == 'af' or 'potá' in s or 'pota' in s: return 'água fria'
    if 'esgoto' in s or s == 'es': return 'esgoto'
    if 'pluvial' in s or s == 'ep': return 'pluvial'
    if 'ventila' in s: return 'ventilação'
    if 'gás' in s or 'gas' in s: return 'gás'
    return 'incêndio'


def cor_rgb(e):
    tc = e.dxf.get('true_color')
    if tc is not None:
        return ((tc >> 16) & 255, (tc >> 8) & 255, tc & 255)
    c = e.dxf.get('color', 256)
    return {1: (255, 0, 0), 5: (0, 0, 255), 3: (0, 255, 0), 30: (255, 127, 0), 150: (0, 127, 255), 4: (0, 255, 255), 6: (255, 0, 255), 2: (255, 255, 0)}.get(c)


def sistema_por_cor(rgb, eletrico):
    if not rgb:
        return None
    r, g, b = rgb
    if eletrico:
        return None
    if r > 180 and g < 90 and b < 90: return 'água quente'
    if b > 180 and r < 120: return 'água fria'
    if r > 100 and g > 60 and b < 60 and r > b + 60: return 'esgoto'
    if g > 150 and r < 120 and b < 150: return 'pluvial'
    if r > 180 and g > 180 and b < 80: return 'gás'
    return None


def eh_eletrico(path, camadas):
    return bool(re.search(r'el[eé]tr|\bELE\b|-ELE-|luminot|spda|dados|telecom|cftv', path, re.I)) or \
        sum(1 for c in camadas if re.search(r'conduit|eletrod|E-Eletr|E-Light|fia', c, re.I)) >= 2


def centro_do_hatch(h):
    """Linha de centro do corpo do tubo: eixo maior do retângulo mínimo de cada contorno."""
    out = []
    for p in h.paths:
        try:
            pts = [(v[0], v[1]) for v in (p.vertices if hasattr(p, 'vertices') else [])]
            if not pts and hasattr(p, 'edges'):
                for ed in p.edges:
                    if hasattr(ed, 'start'): pts.append((ed.start[0], ed.start[1]))
                    if hasattr(ed, 'end'): pts.append((ed.end[0], ed.end[1]))
            if len(pts) < 3:
                continue
            pg = Polygon(pts)
            if not pg.is_valid:
                pg = pg.buffer(0)
            r = pg.minimum_rotated_rectangle
            c = list(r.exterior.coords)[:4]
            lados = [(math.dist(c[i], c[(i + 1) % 4]), i) for i in range(4)]
            lmaior, i = max(lados)
            lmenor = min(lados)[0]
            if lmaior < 1e-6:
                continue
            # trecho = meio dos dois lados curtos; largura = diâmetro desenhado
            j = (i + 1) % 4
            a = ((c[j][0] + c[(j + 1) % 4][0]) / 2, (c[j][1] + c[(j + 1) % 4][1]) / 2)
            b = ((c[(j + 2) % 4][0] + c[(j + 3) % 4][0]) / 2, (c[(j + 2) % 4][1] + c[(j + 3) % 4][1]) / 2)
            if lmaior / max(lmenor, 1e-9) < 1.6:
                # peça quase quadrada (conexão, subida): ponto, não trecho
                out.append(('peça', pg.centroid.coords[0], lmenor))
            else:
                out.append(('trecho', (a, b), lmenor))
        except Exception:
            continue
    return out


ALT = re.compile(r'(?i)^\s*(?:H|ALT(?:URA)?)\s*[=:]\s*(\d+(?:[.,]\d+)?)\s*(cm|m)?\b')
TIPO_LEG = [('tomada', r'TOMADA'), ('interruptor', r'INTERRUPT|PULSADOR'), ('luminária', r'ARANDELA|LUMIN|PONTO DE LUZ'),
            ('dados', r'DADOS|TELEFONE|\bTV\b|INTERFONE|CIGARRA|CAMPAINHA'), ('quadro', r'QUADRO'), ('ponto de força', r'PONTO DE FOR')]


CAM_PONTO = re.compile(r'^E-(Eletr|Light|Data|Commu|Telep|Sound|Secur)$', re.I)
TIPO_PONTO = {'eletr': 'tomada', 'light': 'luminária', 'data': 'dados', 'commu': 'dados', 'telep': 'dados', 'sound': 'dados', 'secur': 'dados'}


def _pontos(simb):
    """Traços de um mesmo símbolo (triângulo da tomada, círculo da luminária) viram um ponto: agrupa o que se toca."""
    out = []
    if not simb:
        return out
    import numpy as np
    from scipy.sparse.csgraph import connected_components
    from scipy.spatial import cKDTree
    for tipo in {s[0] for s in simb}:
        S = [q for q in simb if q[0] == tipo]
        P = np.array([[q[1], q[2]] for q in S]); tam = np.array([q[3] for q in S])
        eps = float(np.median(tam)) * 1.2 or 1e-3
        pares = cKDTree(P).query_pairs(eps, output_type='ndarray')
        import scipy.sparse as sp
        G = sp.coo_matrix((np.ones(len(pares)), (pares[:, 0], pares[:, 1])), shape=(len(S), len(S))) if len(pares) else sp.coo_matrix((len(S), len(S)))
        n, lab = connected_components(G, directed=False)
        for k in range(n):
            c = P[lab == k].mean(0)
            out.append(dict(tipo=TIPO_PONTO.get(tipo, 'ponto'), x=round(float(c[0]), 3), y=round(float(c[1]), 3), sis='elétrica', de='símbolo'))
    return out


def _cm(m):
    v = float(m.group(1).replace(',', '.'))
    u = (m.group(2) or '').lower()
    return round(v * 100) if u == 'm' or (not u and v < 5) else round(v)


def _alturas(todos):
    """Altura escrita no projeto.
    - legenda (elétrica): linha "SÍMBOLO | DESCRIÇÃO | H = 110 cm"; a mesma descrição pode ter 3 alturas
      (baixa/média/alta, o símbolo muda): guarda o conjunto por tipo de ponto (251).
    - anotação solta (hidráulica): "H=0,40m" ao lado do ponto (251); vale para o ponto mais perto."""
    legenda, soltas = {}, []
    hs = [(t, x, y, h) for t, x, y, h in todos if ALT.match(t)]
    for t, x, y, h in hs:
        cm = _cm(ALT.match(t))
        if not 5 <= cm <= 400:
            continue
        linha = [q for q in todos if q[0] != t and abs(q[2] - y) < max(h, 1e-6) * 1.2 and q[1] < x and len(q[0]) > 12]
        if linha:
            desc = min(linha, key=lambda q: x - q[1])[0].upper()
            k = next((k for k, rx in TIPO_LEG if re.search(rx, desc)), None)
            if k:
                legenda.setdefault(k, set()).add(cm)
                continue
        soltas.append((cm, x, y))
    return {k: sorted(v) for k, v in legenda.items()}, soltas


def _aplica_alturas(rotas, equip, soltas, legenda, eletrico):
    """z de cada peça e de cada trecho, sempre com a fonte: projeto (anotação/legenda), convenção (piso/teto)."""
    for cm, x, y in soltas:
        if not equip:
            break
        q = min(equip, key=lambda q: math.hypot(q['x'] - x, q['y'] - y))
        if math.hypot(q['x'] - x, q['y'] - y) <= 2.5 * max(1, abs(x) / 1e4 if abs(x) > 1e4 else 1):
            q['z'] = cm; q['z_fonte'] = 'anotação do projeto'
    for q in equip:
        if 'z' in q:
            continue
        hs = legenda.get(q['tipo'])
        if hs and len(hs) == 1:
            q['z'] = hs[0]; q['z_fonte'] = 'legenda do projeto'
        elif hs:
            q['z_opc'] = hs; q['z_fonte'] = 'legenda do projeto (depende do símbolo)'
    for r in rotas:
        s = r['sis']
        if s == 'eletroduto teto':
            r['alt'] = 'teto'
        elif s == 'eletroduto piso' or s in ('esgoto', 'pluvial'):
            r['alt'] = 'piso'


def ler(path):
    d = ezdxf.readfile(path)
    msp = d.modelspace()
    camadas = {e.dxf.layer for e in msp}
    eletrico = eh_eletrico(path, camadas)
    sis_arquivo = sistema_por_texto(path)
    rotas, equip, base, textos, todos, simb = [], [], [], [], [], []
    cont = collections.Counter()

    def sis_ent(e, cam, nome_bloco=''):
        if eletrico:
            lt = (e.dxf.get('linetype') or '').lower()
            if 'dash dot' in lt or 'dashdot' in lt or 'traço ponto' in lt: return 'eletroduto teto'
            if 'dash' in lt or 'trac' in lt: return 'eletroduto piso'
            if re.search(r'fia', cam, re.I): return 'fiação'
            return 'eletroduto'
        return sistema_por_cor(cor_rgb(e), False) or sistema_por_texto(cam) or sistema_por_texto(nome_bloco) or sis_arquivo or 'hidráulica'

    def walk(ents, dep=0, cam_pai=None, bloco=''):
        for e in ents:
            t = e.dxftype()
            cam = e.dxf.layer if e.dxf.layer != '0' or not cam_pai else cam_pai
            try:
                if t == 'INSERT' and cam_pai == '__base__':
                    if dep < 4:
                        walk(e.virtual_entities(), dep + 1, '__base__', bloco)
                    continue
                if t == 'INSERT':
                    nm = e.dxf.name
                    if CAM_BASE.search(nm) or CAM_BASE.search(cam) and not CAM_ROTA.search(cam):
                        if dep < 3:
                            walk(e.virtual_entities(), dep + 1, '__base__', nm)
                        continue
                    k = next((k for k, p in EQUIP if p.search(nm)), None)
                    # bloco de legenda (LEG20-E-Legenda-Tomadas...) não é peça na planta: entra para ler as alturas (251)
                    if k and not re.search(r'^TAG|identific|tag\d|legenda|^(\w+-)?LEG\d', nm, re.I):
                        x, y = e.dxf.insert[0], e.dxf.insert[1]
                        equip.append(dict(tipo=k, x=round(x, 3), y=round(y, 3), sis=sistema_por_texto(nm) if not eletrico else 'elétrica', nome=nm[:60]))
                        cont['equip'] += 1
                        continue
                    if dep < 3 and not re.search(r'^TAG', nm):
                        walk(e.virtual_entities(), dep + 1, cam, nm)
                    continue
                if cam_pai == '__base__':
                    if t == 'LINE':
                        base.append([e.dxf.start.x, e.dxf.start.y, e.dxf.end.x, e.dxf.end.y])
                    elif t in ('LWPOLYLINE', 'POLYLINE'):
                        q = [(p[0], p[1]) for p in (e.get_points('xy') if t == 'LWPOLYLINE' else [v.dxf.location for v in e.vertices])]
                        base.extend([[a[0], a[1], b[0], b[1]] for a, b in zip(q, q[1:])])
                    elif t == 'ARC' and e.dxf.radius > 0:
                        q = [(v[0], v[1]) for v in e.flattening(max(e.dxf.radius / 6, 1e-3))]
                        base.extend([[a[0], a[1], b[0], b[1]] for a, b in zip(q, q[1:])])
                    continue
                if t in ('TEXT', 'MTEXT'):
                    s = e.plain_text() if t == 'MTEXT' else e.dxf.text
                    s = re.sub(r'\s+', ' ', s or '').strip()
                    if s:
                        p = e.dxf.insert
                        todos.append((s, p[0], p[1], (e.dxf.char_height if t == 'MTEXT' else e.dxf.height) or 0))
                    if re.search(r'ø|Ø|\d+\s?mm|\bDN\s?\d|\d+"|\bQD|circ|\bC\d+\b|\bAF\b|\bAQ\b|\bTQ|\bCI\b|\bCS\b', s):
                        p = e.dxf.insert
                        textos.append(dict(t=s[:40], x=round(p[0], 3), y=round(p[1], 3)))
                    continue
                cd = CAM_PONTO.match(cam)
                if cd and t in ('LINE', 'ARC', 'CIRCLE', 'LWPOLYLINE'):
                    # símbolo de ponto desenhado solto (exportação Revit): vira ponto, não eletroduto (251)
                    try:
                        bb = ezdxf.bbox.extents([e])
                        simb.append((cd.group(1).lower(), (bb.extmin.x + bb.extmax.x) / 2, (bb.extmin.y + bb.extmax.y) / 2, max(bb.size.x, bb.size.y)))
                    except Exception:
                        pass
                    continue
                if CAM_IGNORA.search(cam) and not CAM_ROTA.search(cam):
                    continue
                if not CAM_ROTA.search(cam):
                    continue
                if t == 'HATCH':
                    s_ = sis_ent(e, cam, bloco)
                    for tipo, g, larg in centro_do_hatch(e):
                        if tipo == 'trecho':
                            rotas.append(dict(sis=s_, p=[[round(g[0][0], 3), round(g[0][1], 3)], [round(g[1][0], 3), round(g[1][1], 3)]], d=round(larg, 4), cam=cam[:30], de='corpo'))
                            cont['hatch'] += 1
                        else:
                            equip.append(dict(tipo='conexão' if not re.search(r'subida', cam, re.I) else 'subida/descida', x=round(g[0], 3), y=round(g[1], 3), sis=s_))
                    continue
                if t == 'LINE':
                    rotas.append(dict(sis=sis_ent(e, cam, bloco), p=[[round(e.dxf.start.x, 3), round(e.dxf.start.y, 3)], [round(e.dxf.end.x, 3), round(e.dxf.end.y, 3)]], cam=cam[:30], de='linha'))
                    cont['linha'] += 1
                elif t in ('LWPOLYLINE', 'POLYLINE'):
                    q = [(p[0], p[1]) for p in (e.get_points('xy') if t == 'LWPOLYLINE' else [v.dxf.location for v in e.vertices])]
                    if len(q) >= 2:
                        rotas.append(dict(sis=sis_ent(e, cam, bloco), p=[[round(a, 3), round(b, 3)] for a, b in q], cam=cam[:30], de='linha'))
                        cont['linha'] += 1
                elif t == 'ARC':
                    pts = [(v[0], v[1]) for v in e.flattening(max(e.dxf.radius / 8, 1e-3))]
                    if len(pts) >= 2 and e.dxf.radius > 0:
                        rotas.append(dict(sis=sis_ent(e, cam, bloco), p=[[round(a, 3), round(b, 3)] for a, b in pts], cam=cam[:30], de='arco'))
            except Exception as ex:
                cont['falha'] += 1
                cont['falha:' + t + ':' + type(ex).__name__ + ':' + str(ex)[:40]] += 1

    walk(msp)
    equip += _pontos(simb)
    legenda, alturas = _alturas(todos)
    # fiação e eletroduto desenhados como linha + hatch: se houver corpo (hatch), a linha é contorno; fica o corpo
    if any(r['de'] == 'corpo' for r in rotas):
        corpos = collections.Counter(r['cam'] for r in rotas if r['de'] == 'corpo')
        rotas = [r for r in rotas if r['de'] != 'linha' or corpos[r['cam']] < 3 or eletrico]
    # trecho sem cor (linha "em vista" do Revit): herda o sistema do trecho colorido ou peça mais próxima
    from shapely.geometry import LineString, Point
    from shapely.strtree import STRtree
    gen = {'hidráulica', 'eletroduto'}
    ref = [(LineString(r['p']), r['sis']) for r in rotas if r['sis'] not in gen and len(r['p']) >= 2]
    ref += [(Point(q['x'], q['y']), q['sis']) for q in equip if q.get('sis') and q['sis'] not in gen | {'elétrica'}]
    if ref:
        T = STRtree([g for g, _ in ref])
        for _ in range(3):  # propaga pela rede: trecho ligado a trecho já resolvido
            mud = 0
            for r in rotas:
                if r['sis'] in gen and len(r['p']) >= 2:
                    g = LineString(r['p'])
                    j = T.query_nearest(g, max_distance=0.6 if not eletrico else 0.3, all_matches=False)
                    if len(j):
                        r['sis'] = ref[int(j[0])][1]; r['herdou'] = True; mud += 1
            if not mud:
                break
            ref = [(LineString(r['p']), r['sis']) for r in rotas if r['sis'] not in gen and len(r['p']) >= 2]
            T = STRtree([g for g, _ in ref])
    _aplica_alturas(rotas, equip, alturas, legenda, eletrico)
    # registro: tudo no referencial da planta de arquitetura de fundo (xref), para sobrepor pranchas
    # de disciplinas diferentes (o mesmo "TÉRREO LIMPO" aparece na hidráulica e na elétrica em lugares diferentes)
    ref_nome = None
    xr = [e for e in msp.query('INSERT') if CAM_BASE.search(e.dxf.name)]
    if xr:
        x0 = max(xr, key=lambda e: len(d.blocks.get(e.dxf.name) or []))
        ref_nome = re.sub(r'-\d{5,}.*$', '', x0.dxf.name)
        Mi = x0.matrix44().copy();Mi.inverse()
        tf = lambda x, y: (lambda v: (round(v.x, 3), round(v.y, 3)))(Mi.transform((x, y, 0)))
        for r in rotas: r['p'] = [list(tf(*p)) for p in r['p']]
        for q in equip: q['x'], q['y'] = tf(q['x'], q['y'])
        for q in textos: q['x'], q['y'] = tf(q['x'], q['y'])
        base = [list(tf(a, b) + tf(c, e)) for a, b, c, e in base]
        # recorte: só o que está sobre a planta (tira legenda, quadro de cargas, carimbo)
        if base:
            import numpy as _np
            B = _np.array(base); bx0, by0 = B[:, [0, 2]].min(), B[:, [1, 3]].min(); bx1, by1 = B[:, [0, 2]].max(), B[:, [1, 3]].max()
            mx, my = (bx1 - bx0) * 0.08, (by1 - by0) * 0.08
            den = lambda x, y: bx0 - mx <= x <= bx1 + mx and by0 - my <= y <= by1 + my
            rotas = [r for r in rotas if all(den(*p) for p in r['p'])]
            equip = [q for q in equip if den(q['x'], q['y'])]
            textos = [q for q in textos if den(q['x'], q['y'])]
    resumo = collections.Counter(r['sis'] for r in rotas)
    comp = collections.Counter()
    for r in rotas:
        comp[r['sis']] += sum(math.dist(a, b) for a, b in zip(r['p'], r['p'][1:]))
    return dict(arq=path, ref=ref_nome, disciplina='elétrica' if eletrico else 'hidráulica', rotas=rotas, equip=equip, legenda=legenda,
                base=[[round(v, 3) for v in s] for s in base[:20000]], textos=textos[:800],
                resumo=dict(trechos=dict(resumo), comprimento_desenho=dict((k, round(v, 2)) for k, v in comp.items()),
                            equip=dict(collections.Counter(e['tipo'] for e in equip)), cont=dict(cont)))


if __name__ == '__main__':
    print(json.dumps(ler(sys.argv[1]), ensure_ascii=False))
