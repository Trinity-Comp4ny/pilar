"""Leitura da obra -> JSON que a tela Projeto desenha: metros, dois decimais, pavimentos limpos e alinhados.

Uso: python planta_json.py <obra>     (lê <LEITOR_DADOS>/raiox/<obra>.json, grava <obra>.planta.json ao lado)
"""
import json
import os
import sys

import montar_raiox

if __name__ == '__main__':
    obra = sys.argv[1]
    entrada = os.path.join(montar_raiox.RAIZ, 'raiox', obra + '.json')
    dados = montar_raiox.obra(entrada)
    with open(os.path.join(montar_raiox.RAIZ, 'raiox', obra + '.planta.json'), 'w') as f:
        json.dump(dados, f, ensure_ascii=False, separators=(',', ':'))
