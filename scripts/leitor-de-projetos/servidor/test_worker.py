"""Testes do servidor de leitura, sem rede: python -m unittest -v (nesta pasta)."""
import json
import os
import unittest
from unittest import mock

import worker
from leitura import evento, nomes_unicos, passo, situacao


def arq(rel, disc='arquitetura', ext='dwg', tipo='planta', vigente=True):
    return dict(rel=rel, disc=disc, ext=ext, tipo=tipo, vigente=vigente)


class Leitura(unittest.TestCase):
    def test_le_a_linha_do_log(self):
        self.assertEqual(evento("10:32:30 abc registro {'arquivo': 'a.dwg', 'estado': 'ok'}"),
                         ('registro', {'arquivo': 'a.dwg', 'estado': 'ok'}))
        self.assertIsNone(evento('10:32:25 lote [1]'))

    def test_etapas_do_modal(self):
        self.assertEqual(passo('lido', {'arquivo': 'a.dwg', 'disc': 'elétrica'}, {})['texto'], 'Leu a elétrica')
        self.assertEqual(passo('fim', {'pavimentos': ['térreo']}, {})['detalhe'], '1 pavimento')
        self.assertIsNone(passo('blocos', {'arquivo': 'a.dwg'}, {}))

    def test_status_por_arquivo(self):
        inv = [arq('a.dwg'), arq('h.dwg', 'hidráulica'), arq('x.dwg', 'outros'), arq('v.dwg', vigente=False),
               arq('f.dwg')]
        s = situacao(inv, [('registro', {'arquivo': 'h.dwg · bloco 2', 'estado': 'sem registro'}),
                           ('conversao', {'arquivo': 'f.dwg', 'estado': 'falhou'})])
        self.assertEqual([s[a['rel']][0] for a in inv], ['pronto', 'revisar', 'revisar', 'pronto', 'falhou'])

    def test_nome_do_usuario_nao_sai_da_pasta(self):
        n = nomes_unicos([dict(id='1', nome='../../x.dwg', formato='dwg'), dict(id='2', nome='a.dwg', formato='dwg'),
                          dict(id='3', nome='A.dwg', formato='dwg')])
        self.assertNotIn('/', n['1'])
        self.assertEqual(n['3'], '3/A.dwg')


class Worker(unittest.TestCase):
    def test_falha_nao_deixa_em_lendo(self):
        chamadas = []

        def falso(metodo, caminho, corpo=None, cabecalhos=None):
            chamadas.append((metodo, caminho, corpo))
            if metodo == 'PATCH' and 'na_fila' in caminho:
                return json.dumps([{'empresa_id': 'e'}]).encode()
            if metodo == 'GET':
                raise OSError('rede')
            return b'[]'

        with mock.patch.object(worker, 'chamar', falso), self.assertRaises(OSError):
            worker.ler('o1')
        self.assertEqual(chamadas[-1][2]['status'], 'falhou')


if __name__ == '__main__':
    unittest.main()
