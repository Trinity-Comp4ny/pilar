"""Lê a planta arquitetônica do DXF como um arquiteto: parede, porta, janela e o ambiente que elas cercam.

1. Pena de parede: a camada cujas linhas duplas encostam nos blocos de porta e janela. Louça, móvel, escada e eixo
   ficam em outras camadas, então não viram parede.
2. Parede é o par de linhas paralelas dessa camada. Trechos alinhados viram uma peça só.
3. Vão entre duas paredes é porta ou janela (pelo bloco ou pelas linhas de vidro) ou passagem.
4. Ambiente é o que parede e vão cercam. Onde não há parede em toda a volta (garagem, piscina, varanda), fecham as
   linhas desenhadas, e a área escrita escolhe quais valem. Nada é completado à força: a área medida vai junto.

Sem blocos de porta e janela não há como achar a pena: `ler` devolve None e o leitor segue pelo desenho antigo.
Trabalha em metros, no referencial do próprio DXF.
"""
import collections
import math
import re

import numpy as np
from ezdxf import recover
from scipy import ndimage
from shapely.geometry import box
from shapely.ops import unary_union

R = 0.02  # m por célula
ANOTACAO = re.compile(r'cota|^ct$|eixo|text|hach|achur', re.I)  # nunca é pena de parede
AUXILIAR = re.compile(r'cota|^ct$|eixo', re.I)  # nunca divide ambiente
ESQUADRIA = re.compile(r'porta|janela|door|window|esquadr', re.I)
PORTA_RE = re.compile(r'porta|door', re.I)
LOUCA = re.compile(r'lavat|cuba|chuveiro|ralo|vaso|bacia|\bwc\b|\bpia\b|tanque|lavanderia|arm[aá]rio|g[aá]s', re.I)
VASO = re.compile(r'\bwc\b|vaso|bacia', re.I)


def _pontos(e):
    t = e.dxftype()
    if t == 'LINE':
        return [(e.dxf.start.x, e.dxf.start.y), (e.dxf.end.x, e.dxf.end.y)]
    if t == 'LWPOLYLINE':
        q = [(p[0], p[1]) for p in e.get_points('xy')]
        if e.closed and len(q) > 2:
            q.append(q[0])
        return q
    if t == 'ARC':
        c, r, a0, a1 = e.dxf.center, e.dxf.radius, e.dxf.start_angle, e.dxf.end_angle
        if a1 <= a0:
            a1 += 360
        return [(c.x + r * math.cos(math.radians(a0 + (a1 - a0) * k / 12)),
                 c.y + r * math.sin(math.radians(a0 + (a1 - a0) * k / 12))) for k in range(13)]
    return []


def _folhas(e, nivel=0):
    if e.dxftype() != 'INSERT':
        yield e
    elif nivel < 4:
        for v in e.virtual_entities():
            yield from _folhas(v, nivel + 1)


def abrir(caminho, k):
    """Linhas soltas (com a camada) e blocos (com o nome e a caixa) do DXF, em metros."""
    doc, _ = recover.readfile(caminho)
    segs, blocos = [], []
    for e in doc.modelspace():
        try:
            if e.dxftype() == 'INSERT':
                q = []
                for v in _folhas(e):
                    p = [(x * k, y * k) for x, y in _pontos(v)]
                    q += list(zip(p, p[1:]))
                if q:
                    P = np.array([x for s in q for x in s])
                    blocos.append((e.dxf.name, P[:, 0].min(), P[:, 1].min(), P[:, 0].max(), P[:, 1].max(), q))
            else:
                p = [(x * k, y * k) for x, y in _pontos(e)]
                segs += [(a[0], a[1], b[0], b[1], e.dxf.layer) for a, b in zip(p, p[1:])]
        except Exception:  # entidade estragada não derruba a leitura
            continue
    return segs, blocos


def _pares(S, emin=0.06, emax=0.32):
    """(eixo, início, fim, face1, face2) de cada trecho com duas linhas paralelas."""
    saida = []
    for eixo in (0, 1):
        linhas = []
        for a, b, c, d, *_ in S:
            if eixo == 0 and abs(b - d) < 0.01 and abs(c - a) > 0.04:
                linhas.append(((b + d) / 2, min(a, c), max(a, c)))
            if eixo == 1 and abs(a - c) < 0.01 and abs(d - b) > 0.04:
                linhas.append(((a + c) / 2, min(b, d), max(b, d)))
        linhas.sort()
        for i, (p, u0, u1) in enumerate(linhas):
            usado = []
            for q, v0, v1 in linhas[i + 1:]:
                if q - p > emax:
                    break
                if q - p < emin:
                    continue
                o0, o1 = max(u0, v0), min(u1, v1)
                if o1 - o0 < 0.04:
                    continue
                livres = [(o0, o1)]  # só a face mais próxima conta em cada trecho
                for a0, a1 in usado:
                    livres = [x for l0, l1 in livres for x in ((l0, min(l1, a0)), (max(l0, a1), l1)) if x[1] - x[0] > 0.04]
                saida += [(eixo, l0, l1, p, q) for l0, l1 in livres]
                usado.append((o0, o1))
    return saida


def _unir(pares):
    """Trechos no mesmo eixo, mesma espessura e encostados viram uma parede só."""
    grupos = collections.defaultdict(list)
    for eixo, a, b, p, q in pares:
        grupos[(eixo, round(p, 2), round(q, 2))].append((a, b))
    saida = []
    for (eixo, p, q), trechos in grupos.items():
        trechos.sort()
        a, b = trechos[0]
        for c, d in trechos[1:]:
            if c <= b + 0.03:
                b = max(b, d)
            else:
                saida.append((eixo, a, b, p, q))
                a, b = c, d
        saida.append((eixo, a, b, p, q))
    return saida


def _ret(w):
    eixo, a, b, p, q = w
    return (a, p, b, q) if eixo == 0 else (p, a, q, b)


def pena_de_parede(segs, esquadrias):
    """Porta e janela ficam dentro de parede: ganha a camada que mais tem batente encostando nelas."""
    if len(esquadrias) < 3:
        return None
    notas = {}
    for cam in {s[4] for s in segs}:
        if ANOTACAO.search(cam):
            continue
        W = _unir(_pares([s for s in segs if s[4] == cam]))
        metros = sum(w[2] - w[1] for w in W)
        if metros <= 20:
            continue
        rets = [_ret(w) for w in W]
        toques = sum(min(2, sum(1 for a, b, c, d in rets
                                if a <= x1 + 0.08 and c >= x0 - 0.08 and b <= y1 + 0.08 and d >= y0 - 0.08))
                     for _, x0, y0, x1, y1, _q in esquadrias)
        notas[cam] = (toques, metros)
    if not notas:
        return None
    melhor = max(notas, key=notas.get)
    return melhor if notas[melhor][0] >= max(4, len(esquadrias) // 2) else None


class _Grade:
    def __init__(self, caixa):
        # origem em metro inteiro: a mesma linha do desenho cai sempre na mesma célula, qualquer que seja o recorte
        self.x0, self.y0 = float(math.floor(caixa[0]) - 1), float(math.floor(caixa[1]) - 1)
        self.nx = int((caixa[2] + 2.0 - self.x0) / R) + 1
        self.ny = int((caixa[3] + 2.0 - self.y0) / R) + 1

    def vazia(self):
        return np.zeros((self.ny, self.nx), bool)

    def ix(self, x):
        return min(max(int((x - self.x0) / R), 0), self.nx - 1)

    def iy(self, y):
        return min(max(int((y - self.y0) / R), 0), self.ny - 1)

    def pintar(self, M, r):
        a, b, c, d = r
        M[self.iy(b):self.iy(d) + 2, self.ix(a):self.ix(c) + 2] = True

    def amostras(self, s, n=None):
        a, b, c, d = s[:4]
        n = n or int(max(abs(c - a), abs(d - b)) / (R / 2)) + 2
        xs = ((np.linspace(a, c, n) - self.x0) / R).astype(int)
        ys = ((np.linspace(b, d, n) - self.y0) / R).astype(int)
        ok = (xs >= 0) & (xs < self.nx) & (ys >= 0) & (ys < self.ny)
        return ys[ok], xs[ok]


def _vaos(W, rets, segs_finos, esquadrias):
    """Da ponta de cada parede, segue reto até a próxima: o que há no meio é porta, janela ou passagem."""
    def na_parede(x, y):
        return any(a <= x <= c and b <= y <= d for a, b, c, d in rets)

    vaos, juntas = [], []
    for eixo, a, b, p, q in W:
        if b - a < 0.05:
            continue
        for ini, sent in ((b, 1), (a, -1)):
            achou = None
            for k in range(1, 450):
                u = ini + sent * k * 0.02
                if any(na_parede(*((u, t) if eixo == 0 else (t, u))) for t in (p + 0.02, (p + q) / 2, q - 0.02)):
                    achou = u
                    break
            if achou is None:
                continue
            g0, g1 = sorted((ini, achou))
            vao = g1 - g0
            if vao < 0.03:
                continue
            r = (g0, p, g1, q) if eixo == 0 else (p, g0, q, g1)
            if vao <= 0.28:
                juntas.append(r)
                continue
            tipo = None
            for nome, x0, y0, x1, y1, _q in esquadrias:
                # porta desenhada aberta ocupa o arco inteiro: vale o centro do bloco perto do centro do vão
                maior = max(x1 - x0, y1 - y0)
                toca = x0 <= r[2] + 0.12 and x1 >= r[0] - 0.12 and y0 <= r[3] + 0.12 and y1 >= r[1] - 0.12
                dist = math.hypot((x0 + x1) / 2 - (r[0] + r[2]) / 2, (y0 + y1) / 2 - (r[1] + r[3]) / 2)
                if toca and 0.5 <= vao <= maior + 0.45 and dist <= 0.65:
                    tipo = 'porta' if PORTA_RE.search(nome) else 'janela'
                    break
            if tipo is None:
                # vidro e caixilho: linhas finas ao longo do vão, dentro da espessura da parede
                cob = []
                for s in segs_finos:
                    if eixo == 0 and abs(s[1] - s[3]) < 0.01 and p - 0.09 <= s[1] <= q + 0.09:
                        cob.append((min(s[0], s[2]), max(s[0], s[2]), round(s[1], 2)))
                    if eixo == 1 and abs(s[0] - s[2]) < 0.01 and p - 0.09 <= s[0] <= q + 0.09:
                        cob.append((min(s[1], s[3]), max(s[1], s[3]), round(s[0], 2)))
                total, fim = 0, g0
                for u0, u1, _c in sorted(cob):
                    u0, u1 = max(u0, g0), min(u1, g1)
                    if u1 > fim:
                        total += u1 - max(u0, fim)
                        fim = u1
                linhas = {c for u0, u1, c in cob if min(u1, g1) - max(u0, g0) > 0.2}
                if total >= 0.8 * vao and len(linhas) >= 2 and (vao > 1.25 or len(linhas) >= 3):
                    tipo = 'janela'
                elif vao <= 1.25:
                    tipo = 'passagem'
            if tipo:
                vaos.append((tipo, r))

    # porta na esquina: a parede aponta para o vão de outra
    alvos = list(rets) + [v[1] for v in vaos] + juntas
    for eixo, a, b, p, q in W:
        if b - a < 0.3:
            continue
        for ini, sent in ((b, 1), (a, -1)):
            for k in range(1, 36):
                u = ini + sent * k * 0.02
                x, y = (u, (p + q) / 2) if eixo == 0 else ((p + q) / 2, u)
                if any(c0 <= x <= c2 and c1 <= y <= c3 for c0, c1, c2, c3 in alvos):
                    if k * 0.02 > 0.28:
                        g0, g1 = sorted((ini, u))
                        vaos.append(('passagem', (g0, p, g1, q) if eixo == 0 else (p, g0, q, g1)))
                    break
    unicos = []
    for v in vaos:
        a, b, c, d = v[1]
        # encostar não é repetir: porta e passagem em esquina se tocam por milímetros (porta do banheiro, 251)
        def repete(u):
            x, y = min(c, u[1][2]) - max(a, u[1][0]), min(d, u[1][3]) - max(b, u[1][1])
            quina = v[0] == 'porta' and u[0] == 'passagem' and (c - a > d - b) != (u[1][2] - u[1][0] > u[1][3] - u[1][1])
            return x > (0.03 if quina else 0) and y > (0.03 if quina else 0)

        if not any(repete(u) for u in unicos):
            unicos.append(v)
    return unicos, juntas


def _emendar(g, M, vao):
    """Falha numa linha reta (porta, canto mal fechado): emenda pontas alinhadas."""
    n = int(vao / R)
    P = np.pad(M, n)
    saida = P.copy()
    for curto, longo in (((1, int(.3 / R)), (1, n)), ((int(.3 / R), 1), (n, 1))):
        saida |= ndimage.binary_closing(ndimage.binary_opening(P, np.ones(curto)), np.ones(longo))
    return saida[n:-n, n:-n]


def _vazio(g, todas):
    """Retângulo riscado em X: pé-direito duplo e a escada que passa por ele. Não é piso de nenhum ambiente."""
    D = [(min(s[0], s[2]), min(s[1], s[3]), max(s[0], s[2]), max(s[1], s[3]), (s[2] - s[0]) * (s[3] - s[1]) > 0)
         for s in todas if abs(s[2] - s[0]) > 1.5 and abs(s[3] - s[1]) > 1.5]
    M = g.vazia()
    for a, b, c, d, sobe in D:
        if sobe and any(not o and max(abs(a - e), abs(b - f), abs(c - h), abs(d - i)) < 0.15 for e, f, h, i, o in D):
            M[g.iy(b):g.iy(d) + 1, g.ix(a):g.ix(c) + 1] = True
    return M


def _separar(g, M, partes, linhas):
    """Dois nomes sem parede no meio, mas com linha desenhada entre eles (porta de marcenaria do closet): divide ali
    quando um dos lados fica com a área escrita. Devolve [(ambiente, máscara)] ou None."""
    if len(partes) != 2:
        return None
    melhor = None
    for eixo, chave in ((0, 'x'), (1, 'y')):
        a, b = sorted(partes, key=lambda c: c[chave])
        for s in linhas:
            q = s[eixo]
            if abs(s[eixo] - s[eixo + 2]) >= 0.01 or abs(s[3 - eixo] - s[1 - eixo]) < 0.6:
                continue
            if not a[chave] - 0.1 < q < b[chave] + 0.1:
                continue
            antes = g.vazia()
            if eixo == 0:
                antes[:, :g.ix(q)] = True
            else:
                antes[:g.iy(q), :] = True
            lados = [(a, M & antes), (b, M & ~antes)]
            medidas = [m.sum() * R * R for _, m in lados]
            if any(am < 0.3 * c['a'] for (c, _), am in zip(lados, medidas)):
                continue
            erro = min(abs(am - c['a']) / c['a'] for (c, _), am in zip(lados, medidas))
            if erro <= 0.05 and (melhor is None or erro < melhor[0]):
                melhor = (erro, lados)
    return melhor and melhor[1]


def _ambientes(g, segs, todas, parede, nomes, blocos, caixa):
    """Devolve [(ambiente, máscara)]. `nomes`: dicts com n, a (área escrita ou None), x, y."""
    lab, _ = ndimage.label(~parede)
    fora = lab[1, 1]
    area = np.bincount(lab.ravel()) * R * R

    def regiao(x, y, raio):
        j = lab[max(g.iy(y) - raio, 0):g.iy(y) + raio + 1, max(g.ix(x) - raio, 0):g.ix(x) + raio + 1]
        v = j[j > 0]
        return int(np.bincount(v).argmax()) if len(v) else None

    amb = {}
    for c in nomes:
        r = regiao(c['x'], c['y'], 12)
        if r:
            amb.setdefault(r, []).append(c)
    # banheiro sem nome escrito: tem vaso dentro
    for nome, x0, y0, x1, y1, _q in blocos:
        if VASO.search(nome):
            cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
            r = regiao(cx, cy, 15)
            if r and r != fora and r not in amb:
                amb[r] = [dict(n='BANHEIRO', a=None, x=cx, y=cy)]

    # 1) o que as paredes já resolvem
    certo = {}
    for r, cs in amb.items():
        if r == fora:
            continue
        if len(cs) == 1 and (not cs[0]['a'] or abs(area[r] - cs[0]['a']) / cs[0]['a'] <= 0.2):
            certo[r] = cs[0]
        elif len(cs) > 1 and all(c['a'] for c in cs) and not any(abs(area[r] - c['a']) / c['a'] <= 0.08 for c in cs):
            soma = sum(c['a'] for c in cs)
            if abs(area[r] - soma) / soma <= 0.25:  # espaço integrado: dois nomes, nenhuma divisa
                certo[r] = dict(cs[0], n=' + '.join(c['n'] for c in cs), a=round(soma, 2), partes=cs)
    resolvidos = [c for r in certo for c in amb[r]]
    faltam = [c for c in nomes if c['a'] and not any(c is x for x in resolvidos)]
    vazio = _vazio(g, todas)
    saida = []
    for r, c in certo.items():
        M = (lab == r) & ~vazio
        saida += (c.get('partes') and _separar(g, M, c['partes'], todas)) or [(c, M)]
    if not faltam:
        return saida

    # 2) sem parede em toda a volta: as linhas desenhadas dividem o resto em pedaços
    finas = g.vazia()
    for s in segs:
        if math.hypot(s[2] - s[0], s[3] - s[1]) >= 0.45:
            finas[g.amostras(s)] = True
    finas = _emendar(g, finas, 1.3)
    dentro = g.vazia()
    dentro[g.iy(caixa[1]):g.iy(caixa[3]), g.ix(caixa[0]):g.ix(caixa[2])] = True
    ocupado = np.isin(lab, list(certo)) | vazio
    pedacos, n = ndimage.label(~(parede | finas | ~dentro | ocupado))
    tam = np.bincount(pedacos.ravel(), minlength=n + 1) * R * R
    tam[0] = 0
    viz = collections.defaultdict(set)
    ligas, _ = ndimage.label(ndimage.binary_dilation(finas & ~parede & dentro & ~ocupado) & ~parede & dentro & ~ocupado)
    for i, sl in enumerate(ndimage.find_objects(ligas), 1):
        sl = tuple(slice(max(s.start - 4, 0), s.stop + 4) for s in sl)
        trecho = ligas[sl] == i
        zona = ndimage.binary_dilation(trecho, iterations=3) & ~parede[sl]
        f = [v for v in np.unique(pedacos[sl][zona]) if v and tam[v] > 0.05]
        if len(f) >= 40:
            continue
        perto = {v: ndimage.binary_dilation(pedacos[sl] == v, iterations=5) for v in f}
        for j, a in enumerate(f):
            for b in f[j + 1:]:
                if (perto[a] & perto[b] & trecho).any():
                    viz[a].add(b)
                    viz[b].add(a)

    # o X desenhado sobre pé-direito duplo marca vazio: nunca é ambiente
    vazios = set()
    for s in todas:
        if abs(s[2] - s[0]) > 2 and abs(s[3] - s[1]) > 2:
            ys, xs = g.amostras(s, 300)
            vals = collections.Counter()
            for dx, dy in ((4, 0), (-4, 0), (0, 4), (0, -4)):
                vals.update(pedacos[np.clip(ys + dy, 0, g.ny - 1), np.clip(xs + dx, 0, g.nx - 1)].tolist())
            vazios |= {v for v, q in vals.items() if v and q > 60 and tam[v] < 40}

    # cada nome fica com o pedaço perto dele cuja área mais combina (o texto nem sempre cai dentro)
    opcoes = []
    for i, c in enumerate(faltam):
        ix, iy, raio = g.ix(c['x']), g.iy(c['y']), 75
        j = pedacos[max(iy - raio, 0):iy + raio + 1, max(ix - raio, 0):ix + raio + 1]
        for v in np.unique(j):
            if not v or tam[v] < 0.3 or tam[v] > c['a'] * 1.3:
                continue
            yy, xx = np.nonzero(j == v)
            d = np.hypot(yy - min(raio, iy), xx - min(raio, ix)).min() * R
            opcoes.append((d + max(0, 1 - tam[v] / c['a']) * 0.8, i, int(v)))
    semente, dono = {}, {v: -1 for v in vazios}
    for _, i, v in sorted(opcoes):
        if i not in semente and v not in dono:
            semente[i] = v
            dono[v] = i
    tomado = g.vazia()
    for _, M in saida:
        tomado |= M

    def guardar(c, M):
        M = M & ~tomado & ~parede & ~vazio
        if M.sum() * R * R >= 0.3:
            tomado[M] = True
            saida.append((c, M))
            return True
        return False

    prontos = set()
    for i in sorted(semente, key=lambda i: faltam[i]['a']):
        c, meu = faltam[i], {semente[i]}
        total = tam[semente[i]]
        while True:
            cand = [v for k in meu for v in viz[k]
                    if v not in meu and dono.get(v, i) == i and total + tam[v] <= c['a'] * 1.12]
            if not cand:
                break
            v = max(cand, key=lambda v: (sum(v in viz[k] for k in meu), tam[v]))
            meu.add(v)
            total += tam[v]
        for v in meu:
            dono[v] = i
        M = np.isin(pedacos, list(meu))
        ys, xs = np.nonzero(M)
        sl = (slice(max(ys.min() - 8, 0), ys.max() + 9), slice(max(xs.min() - 8, 0), xs.max() + 9))
        cheio = g.vazia()
        cheio[sl] = ndimage.binary_closing(M[sl], np.ones((7, 7)))
        if guardar(c, cheio):
            prontos.add(i)

    # 3) dois nomes no mesmo espaço aberto (garagem e passeio): divide na linha comprida desenhada entre eles
    resto = [i for i in range(len(faltam)) if i not in prontos]
    for pos, i in enumerate(resto):
        for j in resto[pos + 1:]:
            if i in prontos or j in prontos or abs(faltam[i]['x'] - faltam[j]['x']) > 2:
                continue
            alto, baixo = (i, j) if faltam[i]['y'] > faltam[j]['y'] else (j, i)
            a, b = faltam[alto], faltam[baixo]
            iy, ix = g.iy(a['y']), g.ix(a['x'])
            p = pedacos[iy, ix] or max(np.unique(pedacos[max(iy - 40, 0):iy + 40, max(ix - 40, 0):ix + 40]),
                                       key=lambda v: tam[v])
            M = pedacos == p
            ys, xs = np.nonzero(M)
            if not p or not len(ys):
                continue
            largura = (xs.max() - xs.min()) * R
            cortes = [s for s in todas if abs(s[1] - s[3]) < 0.01 and b['y'] + 0.3 < s[1] < a['y'] - 0.3
                      and abs(s[2] - s[0]) >= 0.6 * largura and min(s[0], s[2]) <= a['x'] <= max(s[0], s[2])]
            if not cortes:
                continue
            q = min(cortes, key=lambda s: (abs(M[g.iy(s[1]):].sum() * R * R - a['a']), -abs(s[2] - s[0])))
            colunas = g.vazia()
            colunas[:, g.ix(min(q[0], q[2])):g.ix(max(q[0], q[2])) + 1] = True
            acima = g.vazia()
            acima[g.iy(q[1]):] = True
            for k, parte in ((alto, M & colunas & acima), (baixo, M & colunas & ~acima)):
                pecas, qt = ndimage.label(parte)
                if qt > 1:
                    parte = pecas == np.bincount(pecas.ravel())[1:].argmax() + 1
                if guardar(faltam[k], parte):
                    prontos.add(k)

    # 4) faixa estreita (varanda): quatro lados desenhados em volta do nome cuja área bate
    H = [(s[1], min(s[0], s[2]), max(s[0], s[2])) for s in todas if abs(s[1] - s[3]) < 0.01 and abs(s[2] - s[0]) >= 1.5]
    V = [(s[0], min(s[1], s[3]), max(s[1], s[3])) for s in todas if abs(s[0] - s[2]) < 0.01 and abs(s[3] - s[1]) >= 0.4]
    for i, c in enumerate(faltam):
        if i in prontos:
            continue
        cx, cy = c['x'], c['y']
        cima = sorted({round(y, 2) for y, a, b in H if a - 0.2 <= cx <= b + 0.2 and cy - 0.6 < y < cy + 2.5})
        baixo = sorted({round(y, 2) for y, a, b in H if a - 0.2 <= cx <= b + 0.2 and cy - 3 < y < cy + 0.2})
        esq = sorted({round(x, 2) for x, a, b in V if cx - 6 < x < cx - 0.3 and a < cy + 0.3 and b > cy - 1.5})
        dire = sorted({round(x, 2) for x, a, b in V if cx + 0.3 < x < cx + 6 and a < cy + 0.3 and b > cy - 1.5})
        caixas = [(abs((t - b) * (d - e) - c['a']) / c['a'], b, t, e, d)
                  for t in cima for b in baixo for e in esq for d in dire if t - b > 0.6]
        if caixas and min(caixas)[0] <= 0.15:
            _, b, t, e, d = min(caixas)
            M = g.vazia()
            M[g.iy(b):g.iy(t), g.ix(e):g.ix(d)] = True
            guardar(c, M)
    return saida


def _contorno(g, M):
    """Máscara -> anéis em metros (retângulos por linha da grade, unidos e simplificados)."""
    ys, xs = np.nonzero(M)
    y0, x0 = ys.min(), xs.min()
    S = np.pad(M[y0:ys.max() + 1, x0:xs.max() + 1], ((0, 0), (1, 1)))
    abertos, rets = {}, []
    for i in range(S.shape[0] + 1):
        d = np.diff(S[i].astype(np.int8)) if i < S.shape[0] else np.zeros(0)
        trechos = set(zip(np.flatnonzero(d == 1).tolist(), np.flatnonzero(d == -1).tolist()))
        for t in list(abertos):
            if t not in trechos:
                rets.append((t[0], abertos.pop(t), t[1], i))
        for t in trechos:
            abertos.setdefault(t, i)
    forma = unary_union([box(g.x0 + (x0 + a) * R, g.y0 + (y0 + b) * R, g.x0 + (x0 + c) * R, g.y0 + (y0 + d) * R)
                         for a, b, c, d in rets])
    pecas = getattr(forma, 'geoms', [forma])
    return [list(p.simplify(0.03).exterior.coords) for p in sorted(pecas, key=lambda p: -p.area) if p.area >= 0.2][:3]


def _centro(g, M):
    """Ponto mais de dentro do ambiente, perto do meio: onde o nome cabe, mesmo em formato de L."""
    ys, xs = np.nonzero(M)
    S = M[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    D = ndimage.distance_transform_edt(np.pad(S, 1))[1:-1, 1:-1]
    bons = np.argwhere(D >= 0.85 * D.max())
    meio = np.array([ys.mean() - ys.min(), xs.mean() - xs.min()])
    py, px = bons[((bons - meio) ** 2).sum(1).argmin()]

    def livre(v, p):
        a = b = p
        while a > 0 and v[a - 1]:
            a -= 1
        while b < len(v) - 1 and v[b + 1]:
            b += 1
        return (a + b) // 2

    mx = livre(S[py, :], px)
    my = livre(S[:, mx], py) if S[py, mx] else py
    return g.x0 + (xs.min() + mx + .5) * R, g.y0 + (ys.min() + my + .5) * R


def nome_legivel(n):
    """"ESPAÇO GOURMET" -> "Espaço Gourmet"; nome que já tem minúscula fica como está."""
    if n != n.upper():
        return n
    return ' '.join(p if re.fullmatch(r'[IVX]+|WC|BWC|TV', p) else p.capitalize() for p in n.split())


def _terreno(paredes, linhas):
    """Até onde vai a planta: as paredes, mais a linha comprida desenhada além delas (calçada, beiral, varanda).
    Fora disso é margem da prancha e não pode virar ambiente."""
    x0, y0 = min(r[0] for r in paredes), min(r[1] for r in paredes)
    x1, y1 = max(r[2] for r in paredes), max(r[3] for r in paredes)
    ex0, ey0, ex1, ey1 = x0, y0, x1, y1
    for a, b, c, d, *_ in linhas:
        if abs(b - d) < 0.01 and abs(c - a) >= 3 and x0 - 0.2 <= min(a, c) and max(a, c) <= x1 + 0.2:
            ey0, ey1 = min(ey0, b), max(ey1, b)
        if abs(a - c) < 0.01 and abs(d - b) >= 3 and y0 - 0.2 <= min(b, d) and max(b, d) <= y1 + 0.2:
            ex0, ex1 = min(ex0, a), max(ex1, a)
    return ex0 - 0.05, ey0 - 0.1, ex1 + 0.05, ey1 + 0.05


def ler(desenho, caixa, nomes):
    """Lê um pavimento. `desenho` = abrir(...), `caixa` = (x0, y0, x1, y1) do pavimento, `nomes` = ambientes escritos
    (n, a, x, y). Devolve paredes, vaos, linhas, loucas e ambientes, ou None quando o desenho não tem pena de parede."""
    segs, blocos = desenho
    x0, y0, x1, y1 = caixa

    def no_pav(a, b, c, d):
        return x0 - 0.5 <= a and c <= x1 + 0.5 and y0 - 0.5 <= b and d <= y1 + 0.5

    segs = [s for s in segs if no_pav(min(s[0], s[2]), min(s[1], s[3]), max(s[0], s[2]), max(s[1], s[3]))]
    blocos = [b for b in blocos if no_pav(*b[1:5])]
    esquadrias = [b for b in blocos if ESQUADRIA.search(b[0])]
    pena = pena_de_parede(segs, esquadrias)
    if not pena:
        return None
    W = _unir(_pares([s for s in segs if s[4] == pena]))
    rets = [_ret(w) for w in W]
    outras = [s for s in segs if s[4] != pena]
    janelas = [(a[0], a[1], b[0], b[1], 'bloco') for bl in esquadrias if not PORTA_RE.search(bl[0]) for a, b in bl[5]]
    vaos, juntas = _vaos(W, rets, outras + janelas, esquadrias)
    g = _Grade(caixa)
    parede = g.vazia()
    for r in rets + juntas + [v[1] for v in vaos]:
        g.pintar(parede, r)
    desenhadas = [s for s in outras if not AUXILIAR.search(s[4])]
    terreno = _terreno(rets, desenhadas)
    ambientes = []
    for c, M in _ambientes(g, desenhadas, segs, parede, [dict(c) for c in nomes], blocos, terreno):
        cx, cy = _centro(g, M)
        ambientes.append(dict(n=nome_legivel(c['n']), a=c['a'], am=round(float(M.sum()) * R * R, 2), x=cx, y=cy,
                              poly=_contorno(g, M)))
    return dict(
        paredes=rets,
        cantos=juntas,
        vaos=[dict(t=t, r=r) for t, r in vaos],
        # só o que está dentro do terreno: marca de corte e balão de eixo ficam em volta
        linhas=[s[:4] for s in desenhadas
                if all(terreno[0] - 0.1 <= x <= terreno[2] + 0.1 and terreno[1] - 0.1 <= y <= terreno[3] + 0.1
                       for x, y in (s[:2], s[2:4]))],
        loucas=[(a[0], a[1], b[0], b[1]) for bl in blocos if LOUCA.search(bl[0]) and not ESQUADRIA.search(bl[0])
                for a, b in bl[5]],
        ambientes=ambientes,
    )
