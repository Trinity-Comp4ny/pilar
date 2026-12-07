"""Traduz a saída do leitor (raiox.py) para o que o app mostra: etapas do modal e status de cada arquivo.

Sem rede nem disco, para testar sozinho.
"""
import ast
import re

LINHA = re.compile(r'^\d\d:\d\d:\d\d (\S+) (\w+) (\{.*\})$')
NOME_DISC = {'arquitetura': 'a arquitetura', 'estrutura': 'a estrutura', 'metálica': 'a estrutura metálica',
             'elétrica': 'a elétrica', 'hidráulica': 'a hidráulica'}


def evento(linha):
    """(etapa, dados) de uma linha de log do leitor, ou None."""
    m = LINHA.match(linha.strip())
    if not m:
        return None
    try:
        return m.group(2), ast.literal_eval(m.group(3))
    except (ValueError, SyntaxError):
        return None


def passo(etapa, d, nomes):
    """Linha do modal para um evento, ou None quando o evento é interno."""
    arq = nomes.get(d.get('arquivo'), d.get('arquivo'))
    if etapa == 'lido':
        return dict(texto=f"Leu {NOME_DISC.get(d.get('disc'), 'o arquivo')}", detalhe=arq, estado='ok')
    if etapa == 'conversao' or (etapa in ('extracao', 'ifc') and d.get('estado') not in ('ok', 'cache')):
        return dict(texto='Não consegui ler um arquivo', detalhe=arq, estado='alerta')
    if etapa == 'registro' and d.get('estado') != 'ok':
        return dict(texto='Uma prancha não encaixou no pavimento', detalhe=arq, estado='alerta')
    if etapa == 'fim':
        n = len(d.get('pavimentos') or [])
        return dict(texto='Planta montada', detalhe=f"{n} {'pavimento' if n == 1 else 'pavimentos'}", estado='ok')
    return None


def situacao(inventario, eventos):
    """{rel: (status, detalhe)} para cada arquivo do inventário da obra."""
    out = {}
    for a in inventario:
        if not a['vigente']:
            out[a['rel']] = ('pronto', 'Há uma revisão mais nova; esta não entra na planta.')
        elif a['ext'] != 'ifc' and a['disc'] == 'outros':
            out[a['rel']] = ('revisar', 'Não identifiquei a disciplina pelo nome do arquivo.')
        elif a['ext'] != 'ifc' and (a['tipo'] != 'planta' or a['disc'] == 'topografia'):
            out[a['rel']] = ('pronto', 'Detalhe ou levantamento: não entra na planta.')
        else:
            out[a['rel']] = ('pronto', None)
    for etapa, d in eventos:
        rel = (d.get('arquivo') or '').split(' · ')[0]
        if rel not in out or out[rel][0] == 'falhou':
            continue
        if etapa == 'conversao' or (etapa in ('extracao', 'ifc') and d.get('estado') not in ('ok', 'cache')):
            motivo = 'A leitura passou do tempo.' if d.get('estado') == 'tempo' else 'Não foi possível abrir o arquivo.'
            out[rel] = ('falhou', motivo)
        elif (etapa == 'registro' and d.get('estado') != 'ok') or (
                etapa == 'pavimento_inferido' and str(d.get('estado', '')).startswith('sem encaixe')):
            out[rel] = ('revisar', 'Não encaixou em nenhum pavimento.')
    return out


def nomes_unicos(arquivos):
    """{id: caminho relativo no disco}. O nome original decide a disciplina; repetido vai para uma subpasta."""
    usados, out = set(), {}
    for a in arquivos:
        nome = re.sub(r'[\\/\x00]', '_', a['nome']).lstrip('.') or f"arquivo.{a['formato']}"
        rel = nome if nome.lower() not in usados else f"{a['id']}/{nome}"
        usados.add(nome.lower())
        out[a['id']] = rel
    return out
