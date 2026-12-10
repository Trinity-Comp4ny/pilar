"""Monta o site do Raio-X: raiox.html + data/<obra>.json enxuto (metros, 2 casas) + data/obras.json.

Uso: python montar_raiox.py   -> <LEITOR_DADOS>/raiox/site/
"""
import os, json, glob, math, re, shutil, collections
AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.environ.get('LEITOR_DADOS', os.path.expanduser('~/Documents/pilar-biblioteca'))
SITE = os.path.join(RAIZ, 'raiox', 'site')
os.makedirs(os.path.join(SITE, 'data'), exist_ok=True)

NOMES = {}
# arquivo de outro projeto que veio junto na pasta da obra (confirmado pelo dono): fica fora da planta
# a lista fica na biblioteca local (nome de cliente não entra no repo público): {obra: regex do arquivo}
OUTRA_OBRA = {k: re.compile(v, re.I) for k, v in (json.load(open(os.path.join(RAIZ, 'outra_obra.json'))) if os.path.exists(os.path.join(RAIZ, 'outra_obra.json')) else {}).items()}
for z in glob.glob(os.path.expanduser('~/Downloads/[0-9]*.zip')):
    b = os.path.basename(z)
    NOMES[b.split(' ')[0]] = re.sub(r'-20\d{6}T.*$', '', b).split(' - ', 1)[-1].strip()


def escala(segs):
    """Metros por unidade, pela largura do desenho (casa de 8 a 60 m)."""
    if not segs:
        return 1.0
    xs = [v for s in segs for v in (s[0], s[2])]; ys = [v for s in segs for v in (s[1], s[3])]
    xs.sort(); ys.sort()
    n = len(xs)
    span = max(xs[int(n * .98)] - xs[int(n * .02)], ys[int(n * .98)] - ys[int(n * .02)])
    if span > 3000: return 0.001
    if span > 300: return 0.01
    return 1.0


def r2(v): return round(v, 2)


def comp(p):
    return sum(math.dist(a, b) for a, b in zip(p, p[1:]))


ANDAR = re.compile(r'^(fundação|inferior|térreo|mezanino|superior|\d+º pavimento|pavimento tipo|cobertura|ático)$')


def _nome_ifc(n):
    """Pavimento do IFC com o nome normalizado: cada disciplina exporta o seu ("Terreo", "PAV. TÉRREO",
    "Térreo Iluminação e Tomadas") e no 3D é o mesmo andar (346)."""
    import sys, unicodedata
    sys.path.insert(0, AQUI)
    from titulos import PAVS
    u = ''.join(c for c in unicodedata.normalize('NFD', n or '') if unicodedata.category(c) != 'Mn').upper()
    if re.search(r'INTERMED|ELEVADOR|UNDEFINED|LEVEL|NIVEL', u):
        return (n or 'pavimento').strip().lower()
    for p, rx in PAVS:
        if p != 'fundação' and re.search(rx, u):
            return p
    return (n or 'pavimento').strip().lower()


DISC_CURTA = {'arquitetura': 'arquitetura', 'elétrica': 'elétrica', 'hidráulica': 'hidráulica', 'estrutura': 'estrutura', 'metálica': 'metálica'}


def _conteudo(pv):
    return len(pv['comodos']) >= 3 or len(pv['rotas']) >= 40 or len(pv['pilares']) >= 3 or len(pv['equip']) >= 10


ETAPA = re.compile(r'(?i)\b(tqs|hid|ele|pla|sup|ter|jan|fev|mar|abr|mai|maio|jun|jul|ago|set|out|nov|dez|20\d\d|aprova[cç][aã]o|executivo|estudo|preliminar|anteprojeto|projeto|legal|prefeitura|final|planta|r\d{1,2}|rev\d{1,2}|ep|ex|exe|arq)\b')


def _edificacao(nome, obra=None, cod=None):
    """Prancha solta: o que ela desenha (salão de festas, quiosques), sem etapa, revisão nem nome da obra (321)."""
    n = re.sub(r' · bloco \d+$', '', nome).replace('_', ' ').replace('-', ' ')
    n = ETAPA.sub(' ', n)
    if cod:
        n = re.sub(r'\b' + re.escape(cod) + r'\b', ' ', n)
    for w in (obra or '').split():
        if len(w) > 3 and w.lower() not in ('condomínio', 'residencial', 'casa'):
            n = re.sub(r'(?i)\b' + re.escape(w) + r'\b', ' ', n)
    n = ' '.join(n.split()).strip(' ·').lower()
    return n


# código de prancha de elétrica (346-004-ELE-IMP-LUM): o que a folha traz
COD_ELE = [('GER', 'geral'), ('IMP', 'implantação'), ('TER', 'térreo'), ('SUP', 'superior'), ('LUM', 'iluminação'), ('TOM', 'tomadas'),
           ('ALM', 'alimentação'), ('LOG', 'lógica'), ('SPDA', 'para-raios')]


def _pelo_conteudo(p):
    """Nome da prancha pelo que ela desenha quando o arquivo não diz (308, 309, 346)."""
    arq = os.path.basename(p['fontes'][0]['arquivo']).split(' · ')[0] if p['fontes'] else ''
    u = arq.upper()
    ns = [c['n'].upper() for c in p['comodos']]
    if re.search(r'-ELE-', u):
        ps = [n for k, n in COD_ELE if re.search(r'[-_]' + k + r'(?=[-_.])', u)]
        return ' + '.join(ps) if ps else None
    if ns and sum(('VISTA' in n or 'ESC.:' in n or 'CORTE' in n) for n in ns) >= len(ns) / 2:
        return 'detalhes: ' + ', '.join(sorted({n.split()[0].lower() for n in ns}))[:36]
    if 'PISO' in u or (ns and sum(bool(re.match(r'^TV\.?\d', n)) for n in ns) >= len(ns) / 2):
        return 'paginação de piso'
    if 'DEMOLIR' in u:
        return 'demolir e construir'
    if 'APROVADO' in u:
        m = re.search(r'(\d)\s*PAV', u)
        return 'projeto aprovado' + (' · %sº pavimento' % m.group(1) if m else '')
    if 'DEFINITIVO' in u:
        return 'projeto definitivo' + (' · ' + ns[0].lower() if ns else '')
    if re.match(r'^[A-Z]{2,4}-ARQ-PB', u):
        return 'planta baixa'
    return None


def _limpa(pavs, out):
    """Pavimento é andar. O resto (prancha que não encaixou, folha de detalhe) não vira botão de pavimento:
      - "andar · arquivo" (não registrou no andar): se a disciplina já está no andar, é revisão/cópia e sai;
        se traz disciplina nova, fica como "andar · disciplina (sem encaixe)";
      - prancha sem andar e sem conteúdo lido (só linha) sai;
      - o que sobra vai para "outras pranchas", com nome curto (disciplina · folha)."""
    andares = {p['nome']: p for p in pavs if ANDAR.match(p['nome'])}
    fica, outras = [], []
    discs = lambda p: {f['disc'] for f in p['fontes']}
    for p in pavs:
        if ANDAR.match(p['nome']):
            fica.append(p); continue
        nome = p['nome']; ds = discs(p)
        if ' · ' in nome and nome.split(' · ')[0] in andares:
            a = andares[nome.split(' · ')[0]]
            if not _conteudo(p) or ds <= discs(a):
                out.setdefault('soltas', []).extend(f['arquivo'] for f in p['fontes']); continue
            arq = os.path.basename(p['fontes'][0]['arquivo']).split(' · ')[0].rsplit('.', 1)[0] if p['fontes'] else ''
            qual = _pelo_conteudo(p) or _edificacao(arq, out.get('nome'), out.get('obra'))
            if re.fullmatch(r'\d+', qual or ''):
                qual = 'folha ' + qual
            if qual == a['nome']:
                qual = ''
            p['nome'] = (a['nome'] + ' · ' + '/'.join(sorted(ds)) + ' · ' + qual)[:56] if qual else a['nome'] + ' · ' + '/'.join(sorted(ds)) + ' (sem encaixe)'
            p['outra'] = True; outras.append(p); continue
        if not _conteudo(p):
            out.setdefault('soltas', []).extend(f['arquivo'] for f in p['fontes']); continue
        d = '/'.join(sorted(ds))
        m = re.search(r'(?:^|-)(?:ex|exe|ep|pr)-(\d{2,4})$|^(\d{2})$', nome)
        conteudo = _pelo_conteudo(p)
        p['nome'] = d + ' · ' + conteudo if conteudo else d + ' · folha ' + (m.group(1) or m.group(2)) if m else (d + ' · ' + (_edificacao(nome, out.get('nome'), out.get('obra')) or nome))[:48]
        p['outra'] = True; outras.append(p)
    vistos = collections.Counter()
    for p in outras:
        vistos[p['nome']] += 1
        if vistos[p['nome']] > 1:
            p['nome'] += f' ({vistos[p["nome"]]})'
    return fica + outras


def tirar_eixos(base):
    """Eixo estrutural e linha de cota atravessam o desenho de ponta a ponta e passam da última parede: não são parede.

    A caixa vem dos traços até 8 m (2% a 98% das pontas, que deixa de fora o balão do eixo); linha reta de 8 m ou
    mais com uma ponta mais de 0,4 m fora dela sai. Muro e fachada acabam dentro da caixa e ficam."""
    import numpy as np
    if len(base) < 60:
        return base
    S = np.asarray(base, float)
    L = np.hypot(S[:, 2] - S[:, 0], S[:, 3] - S[:, 1])
    curtos = S[L < 8]
    if len(curtos) < 60:
        return base
    xs = np.r_[curtos[:, 0], curtos[:, 2]]; ys = np.r_[curtos[:, 1], curtos[:, 3]]
    x0, x1 = np.percentile(xs, [2, 98]); y0, y1 = np.percentile(ys, [2, 98])
    folga = 0.4
    fora = lambda x, y: x < x0 - folga or x > x1 + folga or y < y0 - folga or y > y1 + folga
    reta = (np.abs(S[:, 0] - S[:, 2]) < 0.02) | (np.abs(S[:, 1] - S[:, 3]) < 0.02)
    sai = np.array([L[i] >= 8 and reta[i] and (fora(S[i, 0], S[i, 1]) or fora(S[i, 2], S[i, 3])) for i in range(len(S))])
    return [s for s, tira in zip(base, sai) if not tira]


def _mapa(pv, fn):
    """Aplica fn(x, y) -> (x, y) em toda coordenada do pavimento."""
    # guarda a transformação (origem e os dois eixos): quem lê o DXF depois precisa dela
    pv['afim'] = [list(fn(*p)) for p in pv.get('afim') or [(0, 0), (1, 0), (0, 1)]]
    P2 = lambda q: [r2(v) for v in fn(q[0], q[1])]
    pv['base'] = [P2(s[:2]) + P2(s[2:]) for s in pv['base']]
    for c in pv['comodos']:
        c['x'], c['y'] = P2((c['x'], c['y'])); c['poly'] = [[P2(q) for q in anel] for anel in c.get('poly') or []]
    for c in pv['pilares']:
        c['poly'] = [P2(q) for q in c['poly']]
    for v in pv['vigas'] + pv['rotas']:
        v['p'] = [P2(q) for q in v['p']]
    for q in pv['equip'] + pv['textos']:
        q['x'], q['y'] = P2((q['x'], q['y']))


def _alinha_andares(pavs):
    """Cada pavimento do DWG nasce no referencial da sua prancha. Para empilhar no 3D, todos vão para o
    referencial do térreo: registro pela fachada e pela estrutura (o que se repete entre andares); se o
    registro não acha, alinha pelo centro do desenho e diz que foi assim."""
    import sys
    sys.path.insert(0, AQUI)
    from registro import registrar, aplicar
    andares = [p for p in pavs if ANDAR.match(p['nome']) and p['base']]
    if len(andares) < 2:
        for p in andares:
            p['alinhado'] = dict(metodo='referência')
        return
    ref = next((p for p in andares if p['nome'] == 'térreo'), None) or max(andares, key=lambda p: len(p['base']))
    ref['alinhado'] = dict(metodo='referência')
    import numpy as np
    def caixa(b):
        B = np.asarray(b, float); return (B[:, [0, 2]].min() + B[:, [0, 2]].max()) / 2, (B[:, [1, 3]].min() + B[:, [1, 3]].max()) / 2
    cr = caixa(ref['base'])
    for p in andares:
        if p is ref:
            continue
        r = None
        try:
            # andar de cima nunca é o de baixo espelhado: fachada simétrica enganava o encaixe (251)
            r = registrar(ref['base'], p['base'], tol=0.05, espelhos=(False,))
        except Exception:
            r = None
        if r and r['acerto'] >= 0.2:
            _mapa(p, lambda x, y, r=r: aplicar(r, x, y)); p['alinhado'] = dict(metodo='registro', acerto=r['acerto'])
        else:
            cp = caixa(p['base']); dx, dy = cr[0] - cp[0], cr[1] - cp[1]
            _mapa(p, lambda x, y: (x + dx, y + dy)); p['alinhado'] = dict(metodo='centro do desenho', acerto=r and r['acerto'])


def obra(path):
    d = json.load(open(path))
    ob = d['obra']
    out = dict(obra=ob, nome=NOMES.get(ob, ob), pavs=[], ifc=[], eventos=d.get('eventos', [])[-300:])
    ordem = {'fundação': -1, 'inferior': 0, 'térreo': 1, 'mezanino': 2, 'superior': 3, '2º pavimento': 3.5, '3º pavimento': 3.6, 'pavimento tipo': 3.7, 'cobertura': 4, 'ático': 4.5}
    for pav, P in sorted(d['pavimentos'].items(), key=lambda kv: ordem.get(kv[0], 6)):
        P['camadas'] = [c for c in P['camadas'] if not (ob in OUTRA_OBRA and OUTRA_OBRA[ob].search(c['arquivo']))]
        if not P['camadas']:
            continue
        k = escala(P['base'])
        f = lambda x, y: [r2(x * k), r2(y * k)]
        pv = dict(nome=pav, k=k, base=tirar_eixos([f(a, b) + f(c, e) for a, b, c, e in P['base']]), comodos=[], pilares=[], vigas=[], rotas=[], equip=[], textos=[], fontes=[])
        for c in P['camadas']:
            dd = c['dados']; pv['fontes'].append(dict(disc=c['disc'], arquivo=c['arquivo']))
            if c['tipo'] == 'arquitetura':
                for q in dd.get('res') or []:
                    if q.get('repeticao'):
                        continue
                    # "GÁS 72" é rótulo de tubulação, não ambiente (308, leitor de parede antigo)
                    if q.get('medida') and re.match(r'^\W*G[AÁ]S\b', q['n'], re.I):
                        continue
                    v = [x for x in (q.get('face'), q.get('comp')) if x]
                    err = min((abs(x - q['a']) / q['a'] for x in v), default=None) if q.get('a') else None
                    pv['comodos'].append(dict(n=q['n'], a=q.get('a'), am=q.get('a_med'), x=r2(q['x'] * k), y=r2(q['y'] * k), texto=[r2(q['x'] * k), r2(q['y'] * k)], err=None if err is None else round(err, 3),
                                             inf=bool(q.get('inf')), poly=[[f(*p) for p in anel] for anel in (q.get('poly') or [])][:3]))
                if not pv['base']:
                    pv['base'] = [f(a, b) + f(cc, e) for a, b, cc, e in (dd.get('paredes') or [])]
            elif c['tipo'] == 'estrutura':
                for p in dd.get('pilares') or []:
                    pv['pilares'].append(dict(n=p.get('n'), poly=[f(*q) for q in p['poly']]))
                for v in dd.get('vigas') or []:
                    pv['vigas'].append(dict(n=v.get('n'), p=[f(*q) for q in v['p']]))
            else:
                for r in dd.get('rotas') or []:
                    p = [f(*q) for q in r['p']]
                    if comp(p) < 0.02:
                        continue
                    pv['rotas'].append(dict(s=r['sis'], p=p, d=r2(r['d'] * k * 1000) if r.get('d') else None, alt=r.get('alt')))
                for q in dd.get('equip') or []:
                    if q['tipo'] == 'conexão':
                        continue
                    pv['equip'].append(dict(t=q['tipo'], s=q.get('sis'), x=r2(q['x'] * k), y=r2(q['y'] * k), z=q.get('z'), zo=q.get('z_opc'), zf=q.get('z_fonte')))
                for q in dd.get('textos') or []:
                    pv['textos'].append(dict(t=q['t'], x=r2(q['x'] * k), y=r2(q['y'] * k)))
        # mesmo cômodo lido em duas revisões do arquivo de arquitetura: fica um (o primeiro, com menor erro)
        uni = []
        for c in sorted(pv['comodos'], key=lambda c: (c['err'] is None, c['err'] or 0)):
            if not any(u['n'] == c['n'] and math.hypot(u['x'] - c['x'], u['y'] - c['y']) < 1.5 for u in uni):
                uni.append(c)
        # ambiente só com área medida (leitor de parede) em cima de um com área escrita: é o mesmo, fica o escrito (251)
        def _dentro(x, y, pl):
            c = False
            for i in range(len(pl)):
                (xi, yi), (xj, yj) = pl[i], pl[i - 1]
                if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
                    c = not c
            return c
        decl = [c for c in uni if c.get('a')]
        uni = [c for c in uni if c.get('a') or not any(math.hypot(d['x'] - c['x'], d['y'] - c['y']) < 2.5 or any(_dentro(c['x'], c['y'], pl) for pl in d.get('poly') or []) for d in decl)]
        pv['comodos'] = uni
        import desenhar
        pv['desenhados'] = desenhar.pav(pv)
        # resumo por sistema (metros desenhados; corpo de tubo vem em par de bordas, então é aproximado)
        m = collections.Counter()
        for r in pv['rotas']:
            m[r['s']] += comp(r['p'])
        pv['metros'] = {s: round(v, 1) for s, v in m.items()}
        out['pavs'].append(pv)
    out['pavs'] = _limpa(out['pavs'], out)
    _alinha_andares(out['pavs'])
    # obra com leitura revisada (planta desenhada): térreo e superior vêm dela; as pranchas soltas de arquitetura saem
    rev = os.path.join(RAIZ, 'resultados', 'dados.json')
    if ob == '251' and os.path.exists(rev):
        import desenhada
        nov = {p['nome']: p for p in desenhada.pavs(rev)}
        from registro import registrar, aplicar
        for p in out['pavs']:
            n = nov.get(p['nome'])
            if not n or not p['base']:
                continue
            # instalações lidas do DWG vão para a planta desenhada: encaixa a base do DWG nas paredes desenhadas
            # paredes desenhadas (grade de 5 cm, as duas faces) x traço do DWG: tolerância maior (251: 44% a 15 cm)
            from registro import cobertura
            r = cobertura(n['base'], p['base'], tol=0.15)
            if r and r['acerto'] >= 0.4:
                f = lambda x, y: [r2(v) for v in aplicar(r, x, y)]
                n['rotas'] = [dict(q, p=[f(*pt) for pt in q['p']]) for q in p['rotas']]
                n['equip'] += [dict(q, x=f(q['x'], q['y'])[0], y=f(q['x'], q['y'])[1]) for q in p['equip']]
                n['metros'] = p.get('metros', {}); n['fontes'] += [x for x in p['fontes'] if x['disc'] != 'arquitetura']
                n['encaixe_dwg'] = r['acerto']
        out['pavs'] = [nov.get(p['nome'], p) for p in out['pavs'] if not (p.get('outra') and 'arquitetura' in p['nome'] and ANDAR.match(p['nome'].split(' · ')[0]))]
        out['desenhada'] = True
    # IFC: cada pavimento do modelo vira um pavimento "IFC · nome"; disciplinas do mesmo projeto se somam
    ifcp = collections.OrderedDict()
    for i in d.get('ifc') or []:
        dd = i['dados']
        out['ifc'].append(dict(arquivo=i['arquivo'], disc=i['disc'], resumo=dd.get('resumo'), schema=dd.get('schema')))
        for P in dd.get('pavimentos') or []:
            nm = P.get('nome')
            if not nm or re.fullmatch(r'\s*(undefined|none|null)?\s*', str(nm), re.I):
                # pavimento sem nome no IFC: vale o nome do arquivo (321: cada edificação é um IFC)
                nm = re.sub(r'(?i)(^\d+-esmet-|-?sem telhas|-?rev\d+|\.ifc$)', '', os.path.basename(i['arquivo'])).replace('-', ' ').strip().lower()
            key = 'IFC · ' + _nome_ifc(nm)
            pv = ifcp.setdefault(key, dict(nome=key, cota=P.get('cota'), base=[], comodos=[], pilares=[], vigas=[], rotas=[], equip=[], textos=[], fontes=[], lajes=[], telhado=[], acabamentos={}, ifc=True))
            pv['fontes'].append(dict(disc=i['disc'] + ' (IFC)', arquivo=i['arquivo']))
            for w in P.get('paredes') or []:
                q = w['poly']; pv['base'] += [[r2(a[0]), r2(a[1]), r2(b[0]), r2(b[1])] for a, b in zip(q, q[1:])]
            for c in P.get('comodos') or []:
                pv['comodos'].append(dict(n=c['n'] or c.get('num') or 'ambiente', a=c['a'], x=r2(c['x']), y=r2(c['y']), err=None, inf=False, poly=[[[r2(x), r2(y)] for x, y in c['poly']]] if c.get('poly') else [], pd=c.get('pd')))
            for c in P.get('pilares') or []:
                pv['pilares'].append(dict(n=c.get('n'), poly=[[r2(x), r2(y)] for x, y in c['poly']]))
            for v in P.get('vigas') or []:
                pv['vigas'].append(dict(n=v.get('n'), p=[[r2(x), r2(y)] for x, y in v['p']]))
            for r in P.get('rotas') or []:
                pv['rotas'].append(dict(s=r['s'] or 'hidráulica', p=[[r2(x), r2(y)] for x, y in r['p']], z=r.get('z')))
            for q in P.get('equip') or []:
                pv['equip'].append(dict(t=q['t'], s=q.get('s'), x=r2(q['x']), y=r2(q['y'])))
            for k2 in ('lajes', 'telhado'):
                pv[k2] += [[[r2(x), r2(y)] for x, y in L['poly']] for L in P.get(k2) or [] if L.get('poly')]
            for k2, n2 in (P.get('acabamentos') or {}).items():
                pv['acabamentos'][k2] = pv['acabamentos'].get(k2, 0) + n2
    for pv in sorted(ifcp.values(), key=lambda p: (p['cota'] is None, p['cota'] or 0)):
        m = collections.Counter()
        for r in pv['rotas']:
            m[r['s']] += comp(r['p'])
        pv['metros'] = {s: round(v, 1) for s, v in m.items()}
        if any(pv[k] for k in ('base', 'comodos', 'pilares', 'rotas', 'equip', 'lajes')):
            out['pavs'].append(pv)
    return out


if __name__ == '__main__':
    lista = []
    for p in sorted(glob.glob(os.path.join(RAIZ, 'raiox', '*.json'))):
        try:
            o = obra(p)
        except Exception as ex:
            print('falhou', p, ex); continue
        if not o['pavs'] and not o['ifc']:
            continue
        json.dump(o, open(os.path.join(SITE, 'data', o['obra'] + '.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
        lista.append(dict(obra=o['obra'], nome=o['nome'], pavs=[p['nome'] for p in o['pavs']],
                          discs=sorted({f['disc'] for p in o['pavs'] for f in p['fontes']} | {i['disc'] for i in o['ifc']}),
                          comodos=sum(len(p['comodos']) for p in o['pavs']), rotas=sum(len(p['rotas']) for p in o['pavs']),
                          pilares=sum(len(p['pilares']) for p in o['pavs']), ifc=len(o['ifc'])))
        print(o['obra'], lista[-1])
    # modelos IFC já convertidos (glTF + planta tirada do modelo): ver glb_para_planta.py
    for pasta in sorted(glob.glob(os.path.join(RAIZ, 'ifc-modelos', '*'))):
        k = os.path.basename(pasta); pj = os.path.join(pasta, k + '.json')
        if not os.path.exists(pj):
            continue
        o = json.load(open(pj)); o['modelo'] = k + '.glb.txt'; o['modelo_meta'] = k + '.meta.json'
        shutil.copy(os.path.join(pasta, k + '.glb.txt'), os.path.join(SITE, 'data', k + '.glb.txt'))
        shutil.copy(os.path.join(pasta, 'meta.json'), os.path.join(SITE, 'data', k + '.meta.json'))
        json.dump(o, open(os.path.join(SITE, 'data', k + '.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
        lista.insert(0, dict(obra=k, nome=o['nome'], pavs=[p['nome'] for p in o['pavs']], discs=['arquitetura (IFC)'], comodos=sum(len(p['comodos']) for p in o['pavs']),
                             rotas=0, pilares=0, ifc=1, modelo=True))
        print(k, 'modelo IFC', lista[0]['comodos'], 'ambientes')
    json.dump(lista, open(os.path.join(SITE, 'data', 'obras.json'), 'w'), ensure_ascii=False)
    shutil.copy(os.path.join(AQUI, 'raiox.html'), os.path.join(SITE, 'index.html'))
    for js in ('raiox3d.js', 'modelo.js'):
        shutil.copy(os.path.join(AQUI, js), os.path.join(SITE, js))
    print(len(lista), 'obras ->', SITE)
