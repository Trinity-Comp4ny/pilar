"""Servidor de leitura (SPEC 174, ADR 0067): pega uma obra com arquivo na fila, lê e grava o resultado.

Variáveis: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, OBRA_ID (opcional; sem ela, a mais antiga da fila).
"""
import hashlib
import json
import os
import subprocess
import sys
import tempfile
import traceback
import urllib.parse
import urllib.request

from leitura import evento, nomes_unicos, passo, situacao

BUCKET = 'obra-projeto'
LEITOR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'ferramentas', 'plantas_dwg')


def chamar(metodo, caminho, corpo=None, cabecalhos=None):
    chave = os.environ['SUPABASE_SERVICE_ROLE_KEY']
    dados = corpo if isinstance(corpo, (bytes, type(None))) else json.dumps(corpo).encode()
    req = urllib.request.Request(os.environ['SUPABASE_URL'].rstrip('/') + caminho, data=dados, method=metodo,
                                 headers={'apikey': chave, 'Authorization': f'Bearer {chave}',
                                          'Content-Type': 'application/json', **(cabecalhos or {})})
    with urllib.request.urlopen(req, timeout=600) as r:
        return r.read()


def tabela(metodo, nome, filtro, corpo=None):
    resposta = chamar(metodo, f'/rest/v1/{nome}?{filtro}', corpo, {'Prefer': 'return=representation'})
    return json.loads(resposta or '[]')


def proxima_obra():
    """Obra com arquivo na fila e nenhuma leitura em andamento."""
    lendo = {a['obra_id'] for a in tabela('GET', 'obra_projeto_arquivo', 'status=eq.lendo&select=obra_id')}
    for a in tabela('GET', 'obra_projeto_arquivo', 'status=eq.na_fila&select=obra_id&order=created_at'):
        if a['obra_id'] not in lendo:
            return a['obra_id']
    return None


def versao_do_leitor():
    """Muda quando o código do leitor muda: resultado guardado por código antigo não vale."""
    h = hashlib.sha1()
    for nome in sorted(os.listdir(LEITOR)):
        if nome.endswith('.py'):
            with open(os.path.join(LEITOR, nome), 'rb') as f:
                h.update(f.read())
    return h.hexdigest()[:10]


def baixar_guardados(prefixo, pasta):
    """Traz o que já foi extraído nesta obra, para ler só o arquivo novo."""
    os.makedirs(pasta, exist_ok=True)
    try:
        itens = json.loads(chamar('POST', f'/storage/v1/object/list/{BUCKET}', {'prefix': prefixo, 'limit': 1000}))
        for item in itens:
            nome = os.path.basename(item['name'])
            dados = chamar('GET', f'/storage/v1/object/{BUCKET}/{prefixo}/{nome}')
            with open(os.path.join(pasta, nome), 'wb') as f:
                f.write(dados)
    except Exception:
        traceback.print_exc()  # sem o guardado só fica mais lento
    return set(os.listdir(pasta))


def guardar(prefixo, pasta, ja_tinha):
    for nome in set(os.listdir(pasta)) - ja_tinha:
        if not nome.endswith('.json'):
            continue
        try:
            with open(os.path.join(pasta, nome), 'rb') as f:
                chamar('POST', f'/storage/v1/object/{BUCKET}/{prefixo}/{nome}', f.read(), {'x-upsert': 'true'})
        except Exception:
            traceback.print_exc()


def ler(obra_id):
    filtro = f'obra_id=eq.{urllib.parse.quote(obra_id)}'
    novos = tabela('PATCH', 'obra_projeto_arquivo', f'{filtro}&status=eq.na_fila', {'status': 'lendo', 'detalhe': None})
    if not novos:
        return
    empresa = novos[0]['empresa_id']

    def etapa(**d):
        tabela('POST', 'obra_projeto_etapa', '', {'empresa_id': empresa, 'obra_id': obra_id, **d})

    try:
        bloqueio = json.loads(chamar('POST', '/rest/v1/rpc/obra_projeto_bloqueio', {'p_obra_id': obra_id}) or 'null')
        if bloqueio:
            tabela('PATCH', 'obra_projeto_arquivo', f'{filtro}&status=eq.lendo', {'status': 'falhou', 'detalhe': bloqueio})
            return
        tabela('DELETE', 'obra_projeto_etapa', filtro)
        arquivos = tabela('GET', 'obra_projeto_arquivo', f'{filtro}&order=created_at')
        # revisão relê a obra inteira: o encaixe é entre os arquivos
        with tempfile.TemporaryDirectory() as raiz:
            rels = nomes_unicos(arquivos)
            for a in arquivos:
                destino = os.path.join(raiz, 'obras', obra_id, rels[a['id']])
                os.makedirs(os.path.dirname(destino), exist_ok=True)
                with open(destino, 'wb') as f:
                    f.write(chamar('GET', f"/storage/v1/object/{BUCKET}/{urllib.parse.quote(a['caminho'])}"))
            etapa(texto='Arquivos baixados', estado='ok')
            with open(os.path.join(raiz, 'disciplinas.json'), 'w') as f:
                json.dump({rels[a['id']]: a['disciplina'] for a in arquivos if a.get('disciplina')}, f)

            prefixo = f'{empresa}/{obra_id}/cache/{versao_do_leitor()}'
            cache = os.path.join(raiz, 'cache')
            guardados = baixar_guardados(prefixo, cache)
            nomes = {rels[a['id']]: a['nome'] for a in arquivos}
            eventos = []
            env = {**os.environ, 'LEITOR_DADOS': raiz, 'LEITOR_PARALELO': os.environ.get('LEITOR_PARALELO', '4')}
            env.pop('SUPABASE_SERVICE_ROLE_KEY')  # o leitor abre arquivo de terceiro: não precisa da chave
            with subprocess.Popen([sys.executable, 'raiox.py', obra_id], cwd=LEITOR, env=env, text=True,
                                  stdout=subprocess.PIPE) as p:
                for linha in p.stdout:
                    ev = evento(linha)
                    if not ev:
                        continue
                    eventos.append(ev)
                    d = passo(*ev, nomes)
                    if d:
                        etapa(**d)

            guardar(prefixo, cache, guardados)  # mesmo se a montagem falhar, a extração não se perde
            resultado = os.path.join(raiz, 'raiox', f'{obra_id}.json')
            if p.returncode or not os.path.exists(resultado):
                raise RuntimeError('o leitor terminou sem resultado')
            # JSON que a tela desenha (metros, pavimentos alinhados); a leitura bruta fica ao lado
            subprocess.run([sys.executable, 'planta_json.py', obra_id], cwd=LEITOR, env=env, check=True)
            planta = os.path.join(raiz, 'raiox', f'{obra_id}.planta.json')
            for nome, caminho in (('leitura.json', resultado), ('planta.json', planta)):
                with open(caminho, 'rb') as f:
                    chamar('POST', f'/storage/v1/object/{BUCKET}/{empresa}/{obra_id}/{nome}', f.read(),
                           {'x-upsert': 'true'})
            sys.path.insert(0, LEITOR)
            os.environ['LEITOR_DADOS'] = raiz
            from inventario import inventario
            estados = situacao(inventario()[obra_id], eventos)
            tabela('POST', 'obra_projeto_uso', '', {'empresa_id': empresa, 'obra_id': obra_id})  # só conta o que deu certo
            for a in arquivos:
                status, detalhe = estados[rels[a['id']]]
                tabela('PATCH', 'obra_projeto_arquivo', f"id=eq.{a['id']}", {'status': status, 'detalhe': detalhe})
    except Exception:
        # nada fica em "lendo" para sempre
        tabela('PATCH', 'obra_projeto_arquivo', f'{filtro}&status=eq.lendo',
               {'status': 'falhou', 'detalhe': 'A leitura falhou. Envie o arquivo de novo.'})
        raise


def fila():
    """Lê até esvaziar: envios que chegam durante uma leitura entram na volta seguinte."""
    falhas = 0
    while alvo := proxima_obra():
        try:
            ler(alvo)
        except Exception:
            traceback.print_exc()  # ler() já marcou os arquivos como falhou
            falhas += 1
            if falhas >= 3:
                break
    return 1 if falhas else 0


if __name__ == '__main__':
    if os.environ.get('OBRA_ID'):
        ler(os.environ['OBRA_ID'])
    else:
        sys.exit(fila())
