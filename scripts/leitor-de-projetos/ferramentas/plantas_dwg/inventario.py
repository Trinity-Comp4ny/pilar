"""Inventário da biblioteca: classifica cada DWG/IFC por obra, disciplina, pavimento, tipo de prancha e revisão.

Regras (vindas dos zips das obras 186 a 362):
  - disciplina pela pasta e pelo nome: ELÉTRICO/ELE, HIDRÁULICO/HID, ESTRUTURAL/EST, METÁLICA/ESMET,
    ARQUITETÔNICO/ARQ, TOPOGRÁFICO/TOPO; pasta TQS dentro da arquitetura é arquitetura exportada para o TQS;
  - pavimento: TER/TÉRREO, SUP/SUPERIOR, COB/COBERTURA, INF/INFERIOR/SUBSOLO, MEZ/MEZANINO;
  - prancha de detalhe (DET, ISO, CORTE, AMP, VISTA, ESQ) não entra na sobreposição da planta;
  - revisão: entre arquivos com o mesmo nome-base, vale o maior R (R01 > R00); pasta R01 > R00.
"""
import os, re, json, sys, unicodedata

RAIZ = os.environ.get('LEITOR_DADOS', os.path.expanduser('~/Documents/pilar-biblioteca'))


def sem_acento(s):
    return ''.join(c for c in unicodedata.normalize('NFD', s) if unicodedata.category(c) != 'Mn')


def disciplina(rel):
    s = sem_acento(rel).upper()
    pasta = s.split('/')[0] if '/' in s else ''
    nome = s.split('/')[-1]
    for d, p in (('elétrica', r'ELETRIC|\bELE\b|-ELE-|SPDA|LUMINOT'), ('hidráulica', r'HIDRAUL|\bHID\b|-HID-|SANIT|PLUVIAL|ESGOTO'),
                 ('metálica', r'METALIC|ESMET'), ('estrutura', r'ESTRUT|\bEST\b|-EST\d?-|FORMA|ARMA|FUNDAC'),
                 ('topografia', r'TOPOGR|\bTOPO\b|LEV-TOPO'), ('arquitetura', r'ARQUITET|\bARQ\b|-ARQ-|PREFEITURA|EXECUTIVO|LAYOUT|PROJETO')):
        if re.search(p, pasta):
            return d
    for d, p in (('elétrica', r'-ELE-|\bELE\b|ELETRIC'), ('hidráulica', r'-HID-|\bHID\b|HIDRAUL'), ('metálica', r'ESMET|METALIC'),
                 ('estrutura', r'-EST\d?-|ESTRUT|-ESCA-|FORMA|ARMA'), ('topografia', r'TOPO'), ('arquitetura', r'ARQ|PROJETO|PLANTA|EXECUTIVO|PREFEITURA')):
        if re.search(p, nome):
            return d
    return 'outros'


def pavimento(rel):
    s = sem_acento(rel.split('/')[-1]).upper()
    for p, rx in (('térreo', r'TER(REO)?\b|-TER-|TERREO'), ('superior', r'SUP(ERIOR)?\b|-SUP-|SUPERIOR|PAV\.? ?SUP|1.? ?PAV'),
                  ('cobertura', r'COB(ERTURA)?\b|-COB-|TELHAD'), ('inferior', r'INF(ERIOR)?\b|SUBSOLO|-SUB-|\bSUB\b|-INF-'), ('mezanino', r'MEZ')):
        if re.search(rx, s):
            return p
    return None


def tipo(rel):
    s = sem_acento(rel.split('/')[-1]).upper()
    if re.search(r'-DET-|DETALH|-ISO-|ISOMETR|CORTE|-AMP-|AMPLIA|VISTA|FACHADA|ESQUADR|QUADRO DE CARGA|DIAGRAMA|UNIFILAR', s):
        return 'detalhe'
    return 'planta'


def revisao(rel):
    m = re.findall(r'R(\d{2,3})\b', sem_acento(rel).upper())
    return int(m[-1]) if m else -1


def base_nome(rel):
    n = sem_acento(rel.split('/')[-1]).upper()
    n = re.sub(r'\.(DWG|IFC)$', '', n)
    return re.sub(r'[-_ ]?R\d{2,3}\b|\(\d\)|[-_ ]REV\d+', '', n).strip(' -_')


def inventario():
    obras = {}
    # escolha de quem enviou (servidor de leitura) vale mais que a pista do nome
    escolhidas = os.path.join(RAIZ, 'disciplinas.json')
    escolhidas = json.load(open(escolhidas)) if os.path.exists(escolhidas) else {}
    base = os.path.join(RAIZ, 'obras')
    for ob in sorted(os.listdir(base)):
        if ob == '230':  # só quando o dono pedir, como cliente novo
            continue
        arqs = []
        for dp, _, fs in os.walk(os.path.join(base, ob)):
            for f in fs:
                if not re.search(r'\.(dwg|ifc)$', f, re.I):
                    continue
                rel = os.path.relpath(os.path.join(dp, f), os.path.join(base, ob))
                arqs.append(dict(rel=rel, ext=f.rsplit('.', 1)[1].lower(), disc=escolhidas.get(rel) or disciplina(rel), pav=pavimento(rel), tipo=tipo(rel), rev=revisao(rel), chave=base_nome(rel)))
        # revisão mais nova por nome-base
        melhor = {}
        for a in arqs:
            k = (a['ext'], a['chave'])
            if k not in melhor or a['rev'] > melhor[k]['rev']:
                melhor[k] = a
        for a in arqs:
            a['vigente'] = melhor[(a['ext'], a['chave'])] is a
        obras[ob] = arqs
    return obras


if __name__ == '__main__':
    inv = inventario()
    import collections
    for ob, L in inv.items():
        c = collections.Counter((a['disc'], a['ext']) for a in L if a['vigente'])
        print(ob, dict(c))
    json.dump(inv, open(os.path.join(RAIZ, 'inventario.json'), 'w'), ensure_ascii=False, indent=1)
