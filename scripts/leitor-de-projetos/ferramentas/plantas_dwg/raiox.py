"""Raio-X da obra: junta arquitetura, estrutura, hidráulica, elétrica e IFC de uma obra num referencial só.

Uso: python raiox.py [obra ...]      (sem argumento: todas as obras do inventário, na ordem de prioridade)
Roda UMA extração por vez (subprocesso com tempo-limite), grava cada etapa em eventos e o resultado em
<LEITOR_DADOS>/raiox/<obra>.json. Retoma de onde parou: extração já feita (cache) não roda de novo.
"""
import os, sys, json, time, subprocess, hashlib, re, collections
from concurrent.futures import ThreadPoolExecutor
AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from inventario import inventario, RAIZ
from registro import registrar, aplicar_json

PY = sys.executable
TEMPO = dict(arquitetura=1500, estrutura=600, elétrica=600, hidráulica=600, metálica=600, ifc=1500)
PRIORIDADE = ['251', '346', '238', '232', '206', '254', '275', '308', '208', '321', '334']
CACHE = os.path.join(RAIZ, 'cache')
SAIDA = os.path.join(RAIZ, 'raiox')
os.makedirs(CACHE, exist_ok=True); os.makedirs(SAIDA, exist_ok=True)
LOG = open(os.path.join(SAIDA, 'lote.log'), 'a')


def log(*a):
    s = time.strftime('%H:%M:%S') + ' ' + ' '.join(str(x) for x in a)
    print(s, flush=True); LOG.write(s + '\n'); LOG.flush()


def chave(path):
    # pelo conteúdo: o servidor baixa o mesmo arquivo de novo a cada leitura e o resultado guardado tem que valer
    if path.startswith(CACHE) and path.endswith('.dxf'):
        return os.path.basename(path)[:-4]  # o dxf já leva o nome do conteúdo do dwg
    h = hashlib.md5()
    with open(path, 'rb') as f:
        while parte := f.read(1 << 20):
            h.update(parte)
    return h.hexdigest()[:16]


def dxf_de(dwg):
    out = os.path.join(CACHE, chave(dwg) + '.dxf')
    if not os.path.exists(out):
        subprocess.run(['dwg2dxf', '-y', '-o', out, dwg], capture_output=True, timeout=600)
    return out if os.path.exists(out) and os.path.getsize(out) > 1000 else None


def extrair(tipo, entrada, tempo):
    """Roda o extrator em subprocesso, com cache do resultado."""
    out = os.path.join(CACHE, chave(entrada) + '.' + ('ifcx' if tipo == 'ifc' else tipo) + '.json')
    if os.path.exists(out):
        try:
            d = json.load(open(out))
            return (d, 'tempo') if d.get('_tempo') else (d, 'cache')
        except Exception:
            pass
    script = dict(arquitetura='avaliar.py', estrutura='estrutura.py', instalacoes='instalacoes.py', ifc='ifc_raiox.py', titulos='titulos.py', paredes='paredes.py')[tipo]
    t = time.time()
    arg = [entrada, out] if tipo == 'ifc' else [entrada]
    try:
        p = subprocess.run([PY, os.path.join(AQUI, script)] + arg, capture_output=True, text=True, timeout=tempo, cwd=AQUI)
    except subprocess.TimeoutExpired:
        # guarda o estouro: na próxima rodada não espera de novo (245 levava 25 min a cada lote)
        d = dict(erro=f'passou de {tempo} s', _tempo=True)
        json.dump(d, open(out, 'w'))
        return d, 'tempo'
    d = None
    try:
        if tipo == 'ifc':
            d = json.load(open(out))
        elif p.stdout.strip():
            d = json.loads(p.stdout.strip().splitlines()[-1])
    except Exception:
        d = None
    if d is None:
        return dict(erro=(p.stderr or '')[-400:]), 'falhou'
    d['_seg'] = round(time.time() - t, 1)
    json.dump(d, open(out, 'w'), ensure_ascii=False)
    return d, 'ok'


def base_de(tipo, d):
    if tipo == 'arquitetura':
        segs = []
        for p in d.get('plantas') or []:
            segs += p.get('paredes') or []
        return segs
    return d.get('base') or []


def adiantar(ob, vig, e, n=None):
    """Extrai vários arquivos ao mesmo tempo, só para encher o cache: a montagem abaixo segue igual, em ordem."""
    n = n or int(os.environ.get('LEITOR_PARALELO', '1'))
    if n < 2:
        return

    def um(a):
        cam = os.path.join(RAIZ, 'obras', ob, a['rel'])
        if a['ext'] == 'ifc':
            extrair('ifc', cam, TEMPO['ifc'])
        elif a['tipo'] == 'planta' and a['disc'] not in ('topografia', 'outros'):
            dx = dxf_de(cam)
            if not dx:
                return
            tipo = {'arquitetura': 'arquitetura', 'estrutura': 'estrutura', 'metálica': 'estrutura'}.get(a['disc'], 'instalacoes')
            d, st = extrair(tipo, dx, TEMPO.get(a['disc'], 600))
            if tipo == 'arquitetura' and (st == 'tempo' or (d.get('aviso') and not d.get('plantas'))):
                extrair('paredes', dx, 900)
            extrair('titulos', dx, 600)
        else:
            return
        e('lido', arquivo=a['rel'], disc=a['disc'])

    # arquitetura primeiro: é o que o usuário espera ver
    with ThreadPoolExecutor(n) as pool:
        for f in [pool.submit(um, a) for a in sorted(vig, key=lambda a: a['disc'] != 'arquitetura')]:
            try:
                f.result()
            except Exception as ex:  # a passada em ordem tenta de novo e registra o erro
                log(ob, 'adiantar', str(ex)[:200])


def obra(ob, arqs):
    ev = []
    def e(etapa, **k):
        k.update(t=time.strftime('%H:%M:%S'), etapa=etapa); ev.append(k); log(ob, etapa, {x: y for x, y in k.items() if x not in ('t', 'etapa')})
    vig = [a for a in arqs if a['vigente']]
    adiantar(ob, vig, e)
    folhas = []
    for a in vig:
        cam = os.path.join(RAIZ, 'obras', ob, a['rel'])
        if a['ext'] == 'ifc':
            d, st = extrair('ifc', cam, TEMPO['ifc'])
            e('ifc', arquivo=a['rel'], disc=a['disc'], estado=st, resumo=d.get('resumo') if st in ('ok', 'cache') else d.get('erro', '')[:200], pavimentos=[p['nome'] for p in d.get('pavimentos') or []])
            if st in ('ok', 'cache'):
                folhas.append(dict(a, tipo_ext='ifc', dados=d))
            continue
        if a['tipo'] != 'planta' or a['disc'] in ('topografia', 'outros'):
            continue
        dx = dxf_de(cam)
        if not dx:
            e('conversao', arquivo=a['rel'], estado='falhou'); continue
        tipo = {'arquitetura': 'arquitetura', 'estrutura': 'estrutura', 'metálica': 'estrutura'}.get(a['disc'], 'instalacoes')
        d, st = extrair(tipo, dx, TEMPO.get(a['disc'], 600))
        if tipo == 'arquitetura' and (st == 'tempo' or (st in ('ok', 'cache') and d.get('aviso') and not d.get('plantas'))):
            # 245: o avaliar passa de 25 min; parede e nome vêm do leitor simples, a área fica medida
            # planta sem área escrita: o avaliar não confere nada; paredes e nomes vêm do leitor simples (área medida)
            d2, st2 = extrair('paredes', dx, 900)
            if st2 in ('ok', 'cache') and d2.get('plantas'):
                d, st = d2, st2
                e('arquitetura_sem_area', arquivo=a['rel'], paredes=len(d['plantas'][0]['paredes']), ambientes=len(d.get('res') or []))
        if st not in ('ok', 'cache'):
            e('extracao', arquivo=a['rel'], disc=a['disc'], estado=st, erro=d.get('erro', '')[:200]); continue
        res = d.get('resumo') or {k: d.get(k) for k in ('rotulos',)}
        e('extracao', arquivo=a['rel'], disc=a['disc'], pav=a['pav'], estado=st, seg=d.get('_seg'), resumo=res)
        tt, _ = extrair('titulos', dx, 600)
        folhas.append(dict(a, tipo_ext=tipo, dados=d, titulos=(tt or {}).get('titulos') or []))
    # arquitetura com vários pavimentos no mesmo arquivo: cada grupo de rótulos (planta) vira uma folha
    exp = []
    for f in folhas:
        if f['tipo_ext'] == 'arquitetura':
            d = f['dados']
            blocos = []
            for i, pl in enumerate(d.get('plantas') or []):
                res_i = [q for q in d.get('res') or [] if q.get('pl') == i]
                # o mesmo grupo pode juntar pavimentos desenhados lado a lado: separa por bloco de desenho
                for segs, caixa in _blocos(pl.get('paredes') or [], d.get('esc') or 1):
                    rs = [q for q in res_i if caixa[0] <= q['x'] <= caixa[2] and caixa[1] <= q['y'] <= caixa[3]]
                    blocos.append((dict(pl, paredes=segs), rs))
            if len(blocos) <= 1:
                blocos = _por_titulo(d, f.get('titulos') or []) or blocos
            if len(blocos) > 1:
                for k, bl in enumerate(blocos):
                    pl, rs = bl[0], bl[1]
                    g = dict(f, rel=f['rel'] + ' · ' + (bl[2] if len(bl) > 2 else f'bloco {k + 1}'), dados=dict(d, plantas=[pl], res=rs))
                    if len(bl) > 2:
                        g['pav'] = bl[2]; g['_pelo_titulo'] = True
                    exp.append(g)
                e('blocos', arquivo=f['rel'], blocos=len(blocos), comodos=[len(b[1]) for b in blocos])
                continue
        exp.append(f)
    folhas = exp
    # pavimento pelo título escrito na prancha, quando o nome do arquivo não diz (308, 321, 309)
    for f in folhas:
        if f['tipo_ext'] == 'ifc' or f.get('pav'):
            continue
        p, cota, txt = _titulo_da_folha(f)
        if p:
            f['pav'] = p; f['_pelo_titulo'] = True
            if cota is not None:
                f['cota'] = cota
            e('pavimento_pelo_titulo', arquivo=f['rel'], pav=p, titulo=txt, cota=cota)
    # registro por pavimento: referência = folha com arquitetura de fundo mais rica (instalação com xref), senão a maior
    pavs = collections.defaultdict(list)
    soltas = []
    for f in folhas:
        if f['tipo_ext'] == 'ifc':
            continue
        (pavs[f['pav']] if f['pav'] else soltas).append(f)
    refs = {}
    for pav, fs in pavs.items():
        refs[pav] = sorted(fs, key=lambda f: (f['tipo_ext'] != 'instalacoes', -len(base_de(f['tipo_ext'], f['dados']))))[0]
    # folha sem pavimento no nome: vai para o pavimento cuja arquitetura ela encaixa melhor
    caixas = {}
    for pav, ref in refs.items():
        rb = base_de(ref['tipo_ext'], ref['dados'])
        if rb:
            import numpy as _np
            B = _np.asarray(rb, float)
            caixas[pav] = (B[:, [0, 2]].min(), B[:, [1, 3]].min(), B[:, [0, 2]].max(), B[:, [1, 3]].max())
    for f in list(soltas):
        # arquitetura com pavimentos lado a lado: registra contra cada pavimento e manda cada cômodo
        # para o pavimento em que ele cai dentro da planta depois do encaixe
        if f['tipo_ext'] != 'arquitetura' or len(refs) < 2:
            continue
        b = base_de('arquitetura', f['dados'])
        regs = {}
        for pav, ref in refs.items():
            rb = base_de(ref['tipo_ext'], ref['dados'])
            if len(b) >= 20 and len(rb) >= 20 and pav in caixas:
                r = registrar(rb, b)
                if r and r['acerto'] >= 0.25:
                    regs[pav] = r
        if len(regs) < 2:
            continue
        from registro import aplicar
        por = collections.defaultdict(list)
        for q in f['dados'].get('res') or []:
            ok = []
            for pav, r in regs.items():
                x, y = aplicar(r, q['x'], q['y']); c = caixas[pav]
                if c[0] <= x <= c[2] and c[1] <= y <= c[3]:
                    ok.append((r['acerto'], pav))
            if ok:
                por[max(ok)[1]].append(q)
        if len(por) < 2:
            continue
        soltas.remove(f)
        for pav, rs in por.items():
            r = regs[pav]; c = caixas[pav]
            segs = [s for s in b if c[0] <= aplicar(r, s[0], s[1])[0] <= c[2] and c[1] <= aplicar(r, s[0], s[1])[1] <= c[3]]
            g = dict(f, rel=f['rel'] + ' · ' + pav, dados=dict(f['dados'], res=rs, plantas=[dict(paredes=segs)]), _reg=r)
            pavs[pav].append(g)
        e('pavimentos_separados', arquivo=f['rel'], comodos={p: len(v) for p, v in por.items()}, acerto={p: r['acerto'] for p, r in regs.items()})
    for f in soltas:
        b = base_de(f['tipo_ext'], f['dados'])
        melhor = None
        for pav, ref in refs.items():
            rb = base_de(ref['tipo_ext'], ref['dados'])
            if len(b) < 20 or len(rb) < 20:
                continue
            r = registrar(rb, b)
            if r and not r.get('recusado') and (melhor is None or r['acerto'] > melhor[1]['acerto']):
                melhor = (pav, r)
        if melhor:
            f['_reg'] = melhor[1]; pavs[melhor[0]].append(f)
            e('pavimento_inferido', arquivo=f['rel'], pav=melhor[0], acerto=melhor[1]['acerto'])
        else:
            # sem título e sem encaixe: o nome do arquivo diz o que é (309 "GARAGEM", 321 "EP - PORTARIA")
            nome = _curto(f['rel'])
            while nome in pavs:
                nome += "'"
            pavs[nome].append(f); refs.setdefault(nome, f)
            e('pavimento_inferido', arquivo=f['rel'], pav=nome, estado='sem encaixe; vira planta própria')
    saida = dict(obra=ob, pavimentos={}, ifc=[], eventos=ev)
    orfas = []
    for pav, fs in list(pavs.items()):
        ref = refs[pav]
        rb = base_de(ref['tipo_ext'], ref['dados'])
        camadas = []
        for f in fs:
            d = f['dados']
            if f is not ref:
                r = f.pop('_reg', None)
                if r is None:
                    b = base_de(f['tipo_ext'], d)
                    r = registrar(rb, b) if len(b) >= 20 and len(rb) >= 20 else None
                if not r or r.get('recusado'):
                    e('registro', pav=pav, arquivo=f['rel'], estado='sem registro', acerto=r and r['acerto'])
                    orfas.append((pav, f))
                    continue
                e('registro', pav=pav, arquivo=f['rel'], estado='ok', acerto=r['acerto'], giro=r['k'] * 90, espelho=r['esp'])
                if f['tipo_ext'] == 'arquitetura':
                    _arq_transf(d, r)
                elif f['tipo_ext'] == 'estrutura':
                    _est_transf(d, r)
                else:
                    aplicar_json(r, d)
            camadas.append(dict(disc=f['disc'], tipo=f['tipo_ext'], arquivo=f['rel'], dados=_enxuto(f['tipo_ext'], d)))
        cota = next((f['cota'] for f in fs if f.get('cota') is not None), None)
        saida['pavimentos'][pav] = dict(referencia=ref['rel'], base=[[round(v, 2) for v in s] for s in rb[:12000]], camadas=camadas, cota=cota)
    for pav, f in orfas:
        nome = pav + ' · ' + _curto(f['rel'])
        saida['pavimentos'][nome] = dict(referencia=f['rel'], base=[[round(v, 2) for v in s] for s in base_de(f['tipo_ext'], f['dados'])[:12000]],
                                         camadas=[dict(disc=f['disc'], tipo=f['tipo_ext'], arquivo=f['rel'], dados=_enxuto(f['tipo_ext'], f['dados']))], cota=f.get('cota'))
    for f in folhas:
        if f['tipo_ext'] == 'ifc':
            saida['ifc'].append(dict(arquivo=f['rel'], disc=f['disc'], dados=f['dados']))
    json.dump(saida, open(os.path.join(SAIDA, ob + '.json'), 'w'), ensure_ascii=False)
    e('fim', pavimentos=list(saida['pavimentos']), ifc=len(saida['ifc']))


def _blocos(segs, esc):
    """Agrupa as paredes em blocos de desenho separados por mais de 1,5 m de vazio (251: térreo e superior a 3 m um do outro) (pavimentos lado a lado)."""
    import numpy as np
    from scipy.sparse.csgraph import connected_components
    from scipy.sparse import coo_matrix
    from scipy.spatial import cKDTree
    if len(segs) < 60:
        return [(segs, (-1e18, -1e18, 1e18, 1e18))]
    S = np.asarray(segs, float)
    P = np.vstack([S[:, :2], S[:, 2:]]); n = len(S)
    T = cKDTree(P); par = T.query_pairs(1.5 / esc, output_type='ndarray')
    ii = np.r_[par[:, 0] % n, np.arange(n)]; jj = np.r_[par[:, 1] % n, np.arange(n)]
    k, lab = connected_components(coo_matrix((np.ones(len(ii)), (ii, jj)), shape=(n, n)), directed=False)
    out = []
    for c in range(k):
        m = lab == c
        if m.sum() < max(60, 0.08 * n):
            continue
        Q = S[m]; x0, y0 = Q[:, [0, 2]].min(), Q[:, [1, 3]].min(); x1, y1 = Q[:, [0, 2]].max(), Q[:, [1, 3]].max()
        out.append((Q.tolist(), (x0, y0, x1, y1)))
    return out or [(segs, (-1e18, -1e18, 1e18, 1e18))]


def _curto(rel):
    """Nome legível a partir do arquivo: tira pasta, código da obra, disciplina, fase e revisão."""
    import unicodedata
    n = rel.split('/')[-1]
    bl = ''
    if ' · ' in n:
        n, bl = n.split(' · ', 1); bl = ' · ' + bl
    n = re.sub(r'\.(dwg|dxf)$', '', n, flags=re.I)
    n = re.sub(r'[-_ ]?(R|REV)\s?\d{1,3}\b', '', n, flags=re.I)
    n = re.sub(r'\b\d{3,6}\b|\b(ESMET|ESCA|EST\d?|ARQ|HID|ELE|EXE|EX|EP|PE|RI|PB|PLA|POR|EXEC|RES|RED|INC|TQS)\b', ' ', n, flags=re.I)
    n = re.sub(r'[-_]+', ' ', n); n = ' '.join(n.split()).strip(' -')
    if not n:  # só código (308-ESMET-EX-005): fica o código sem a revisão
        n = re.sub(r'[-_ ]?(R|REV)\s?\d{1,3}$', '', re.sub(r'\.(dwg|dxf)$', '', rel.split('/')[-1].split(' · ')[0], flags=re.I), flags=re.I)
    return n.lower() + bl


def _ordinal_para_pav(T):
    """Na mesma prancha, "1º PAVIMENTO" é o térreo quando não há título de térreo (308: 1º e 2º pavimento)."""
    tem_terreo = any(t['pav'] == 'térreo' for t in T)
    out = []
    for t in T:
        m = re.search(r'(\d{1,2})\s*[º°oO.]?\s*PAV', t['txt'], re.I)
        p = t['pav']
        if m and not tem_terreo:
            n = int(m.group(1))
            p = 'térreo' if n == 1 else 'superior' if n == 2 else f'{n - 1}º pavimento'
        out.append(dict(t, pav=p))
    return out


def _lab_por_faixa(S, C, lab, esc):
    """Pavimentos lado a lado, separados por uma faixa vazia (251: 4 m entre térreo e superior). O ponto médio da
    parede ao título mais perto errava na borda: a ponta direita do térreo, mais perto do título do superior,
    virava superior e o muro do lote sumia. Aqui a faixa decide: cada coluna de desenho vai para o título dela;
    parede longa fica com a coluna que a contém de ponta a ponta."""
    import numpy as np
    comp = np.hypot(S[:, 2] - S[:, 0], S[:, 3] - S[:, 1]) * esc
    X = np.sort(C[:, 0])
    if len(C) < 2 or np.ptp(C[:, 1]) > np.ptp(C[:, 0]):
        return lab
    curtas = S[comp <= 3]
    if len(curtas) < 60:
        return lab
    iv = sorted((min(a, c), max(a, c)) for a, _, c, _ in curtas)
    cols, (a0, a1) = [], iv[0]
    for a, b in iv[1:]:
        if a - a1 > 0.5 / esc:
            cols.append((a0, a1)); a0, a1 = a, b
        else:
            a1 = max(a1, b)
    cols.append((a0, a1))
    cols = [c for c in cols if ((curtas[:, 0] >= c[0]) & (curtas[:, 2] <= c[1] + 1e-9)).sum() >= 30]
    if len(cols) < 2:
        return lab
    # cada coluna fica com o título que cai dentro dela (ou o mais perto em x); coluna sem título nova não existe
    dono = [int(np.abs(C[:, 0] - (c[0] + c[1]) / 2).argmin()) if not ((C[:, 0] >= c[0]) & (C[:, 0] <= c[1])).any()
            else int(np.flatnonzero((C[:, 0] >= c[0]) & (C[:, 0] <= c[1]))[0]) for c in cols]
    novo = lab.copy()
    for j in range(len(S)):
        xs = (min(S[j, 0], S[j, 2]), max(S[j, 0], S[j, 2]))
        d_ = [dono[i] for i, c in enumerate(cols) if c[0] - 0.3 / esc <= xs[0] and xs[1] <= c[1] + 0.3 / esc]
        if len(d_) == 1:
            novo[j] = d_[0]
    return novo


def _por_titulo(d, T):
    """Arquivo com vários pavimentos que o vão não separou: cada parede vai para o título mais perto,
    preferindo o título que está embaixo dela (o título fica sob a planta)."""
    import numpy as np
    T = _ordinal_para_pav([t for t in T if t['pav'] not in ('fundação',)])
    melhor = {}
    for t in T:
        if t['pav'] not in melhor or t['h'] > melhor[t['pav']]['h']:
            melhor[t['pav']] = t
    if len(melhor) < 2:
        return None
    segs = [s for p in d.get('plantas') or [] for s in p.get('paredes') or []]
    if len(segs) < 60:
        return None
    S = np.asarray(segs, float); M = (S[:, :2] + S[:, 2:]) / 2
    nomes = list(melhor); C = np.asarray([[melhor[k]['x'], melhor[k]['y']] for k in nomes])
    dx = M[:, None, 0] - C[None, :, 0]; dy = M[:, None, 1] - C[None, :, 1]
    dist = np.hypot(dx, np.where(dy < 0, dy * 4, dy))
    lab = _lab_por_faixa(S, C, dist.argmin(1), d.get('esc') or 1)
    out = []
    for i, k in enumerate(nomes):
        m = lab == i
        if m.sum() < 30:
            continue
        Q = S[m]; x0, y0 = Q[:, [0, 2]].min(), Q[:, [1, 3]].min(); x1, y1 = Q[:, [0, 2]].max(), Q[:, [1, 3]].max()
        rs = []
        for q in d.get('res') or []:
            dq = np.hypot(q['x'] - C[:, 0], np.where(q['y'] - C[:, 1] < 0, (q['y'] - C[:, 1]) * 4, q['y'] - C[:, 1]))
            if dq.argmin() == i:
                rs.append(q)
        out.append((dict(paredes=Q.tolist()), rs, k))
    return out if len(out) >= 2 else None


def _titulo_da_folha(f):
    """Título de planta dentro do desenho da folha ou logo abaixo dele (o carimbo fica embaixo de cada planta)."""
    T = f.get('titulos') or []
    if not T:
        return None, None, None
    b = base_de(f['tipo_ext'], f['dados'])
    if f['tipo_ext'] == 'estrutura':
        b = b + [[x, y, x, y] for p in f['dados'].get('pilares') or [] for x, y in [(p['x'], p['y'])]]
    if len(b) >= 10 and ' · ' in f['rel']:
        import numpy as np
        B = np.asarray(b, float)
        x0, y0, x1, y1 = B[:, [0, 2]].min(), B[:, [1, 3]].min(), B[:, [0, 2]].max(), B[:, [1, 3]].max()
        w, h = x1 - x0, y1 - y0
        T = [t for t in T if x0 - 0.1 * w <= t['x'] <= x1 + 0.1 * w and y0 - 0.3 * h <= t['y'] <= y1 + 0.05 * h]
    if not T:
        return None, None, None
    cont = collections.Counter(t['pav'] for t in T)
    if len(cont) > 1 and ' · ' not in f['rel']:
        # arquivo inteiro com vários pavimentos que não se separaram em blocos: não chuta
        return None, None, None
    # o maior texto é o título; empate: o mais frequente
    t = max(T, key=lambda t: (t['h'], cont[t['pav']]))
    return t['pav'], t.get('cota'), t['txt']


def _pt(r, x, y):
    from registro import aplicar
    return [round(v, 3) for v in aplicar(r, x, y)]


def _arq_transf(d, r):
    for q in d.get('res') or []:
        q['x'], q['y'] = _pt(r, q['x'], q['y'])
        if q.get('poly'):
            q['poly'] = [[_pt(r, *p) for p in anel] for anel in q['poly']]
    for p in d.get('plantas') or []:
        p['paredes'] = [_pt(r, a, b) + _pt(r, c, e) for a, b, c, e in p.get('paredes') or []]


def _est_transf(d, r):
    for p in d.get('pilares') or []:
        p['x'], p['y'] = _pt(r, p['x'], p['y']); p['poly'] = [_pt(r, *q) for q in p['poly']]
    for v in d.get('vigas') or []:
        v['p'] = [_pt(r, *q) for q in v['p']]
    for k in ('lajes', 'fundacao'):
        d[k] = [[_pt(r, *q) for q in L] for L in d.get(k) or []]


def _enxuto(tipo, d):
    if tipo == 'arquitetura':
        return dict(res=[{k: v for k, v in q.items() if k in ('n', 'a', 'a_med', 'medida', 'face', 'comp', 'x', 'y', 'poly', 'inf', 'repeticao')} for q in d.get('res') or []],
                    paredes=[s for p in d.get('plantas') or [] for s in p.get('paredes') or []][:12000], esc=d.get('esc'))
    if tipo == 'estrutura':
        return {k: d.get(k) for k in ('pilares', 'vigas', 'lajes', 'fundacao', 'esc', 'resumo')}
    return {k: d.get(k) for k in ('disciplina', 'rotas', 'equip', 'textos', 'resumo', 'registro', 'legenda')}


if __name__ == '__main__':
    inv = inventario()
    pedidas = sys.argv[1:] or (PRIORIDADE + [o for o in inv if o not in PRIORIDADE])
    log('lote', pedidas)
    for ob in pedidas:
        if ob not in inv:
            continue
        t = time.time()
        try:
            obra(ob, inv[ob])
        except Exception as ex:
            import traceback
            log(ob, 'ERRO', traceback.format_exc()[-600:])
        log(ob, 'tempo', round(time.time() - t), 's')
    log('FIM')
