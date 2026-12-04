"""Registro entre pranchas: põe a prancha B no referencial da prancha A usando a arquitetura de fundo.

Cada disciplina (hidráulica, elétrica, estrutura) traz a planta de arquitetura por baixo, mas em posição
e giro diferentes (vista do Revit, prancha montada à mão). A arquitetura é a mesma, então serve de régua:
testa 4 giros (e espelho), acha a translação por votação dos deslocamentos entre pontos e confere
quantos pontos de B caem sobre A. Abaixo de 35% de acerto, não registra (melhor não sobrepor do que
sobrepor errado).
"""
import numpy as np
from scipy.spatial import cKDTree


def pontos(base, n=1500, seed=0):
    B = np.asarray(base, float)
    if not len(B):
        return np.zeros((0, 2))
    P = np.vstack([B[:, :2], B[:, 2:]])
    P = np.unique(np.round(P, 2), axis=0)
    if len(P) > n:
        P = P[np.random.default_rng(seed).choice(len(P), n, replace=False)]
    return P


def _rot(P, k, esp):
    Q = P.copy()
    if esp:
        Q[:, 0] = -Q[:, 0]
    for _ in range(k):
        Q = np.c_[-Q[:, 1], Q[:, 0]]
    return Q


def registrar(base_a, base_b, tol=0.05):
    """Devolve dict(k, esp, t, acerto) tal que ponto de B -> rot(k, esp) + t cai em A."""
    A, B = pontos(base_a), pontos(base_b)
    if len(A) < 20 or len(B) < 20:
        return None
    TA = cKDTree(A)
    melhor = None
    for esp in (False, True):
        for k in range(4):
            Bq = _rot(B, k, esp)
            # votação: deslocamentos entre subamostras, em grade de 5 cm
            a = A[np.random.default_rng(1).choice(len(A), min(400, len(A)), replace=False)]
            b = Bq[np.random.default_rng(2).choice(len(Bq), min(400, len(Bq)), replace=False)]
            D = (a[:, None, :] - b[None, :, :]).reshape(-1, 2)
            Dq = np.round(D / tol).astype(np.int64)
            u, c = np.unique(Dq, axis=0, return_counts=True)
            for j in np.argsort(-c)[:5]:
                t = u[j] * tol
                # refina: média dos resíduos dos pares próximos
                for _ in range(3):
                    dd, ii = TA.query(Bq + t, distance_upper_bound=tol * 3)
                    ok = np.isfinite(dd)
                    if ok.sum() < 10:
                        break
                    t = t + (A[ii[ok]] - (Bq[ok] + t)).mean(0)
                dd, _ = TA.query(Bq + t)
                ac = float((dd < tol).mean())
                if melhor is None or ac > melhor['acerto']:
                    melhor = dict(k=k, esp=esp, t=[float(t[0]), float(t[1])], acerto=round(ac, 3))
    return melhor if melhor and melhor['acerto'] >= 0.35 else (dict(melhor, recusado=True) if melhor else None)


def aplicar(reg, x, y):
    P = _rot(np.array([[x, y]], float), reg['k'], reg['esp'])[0] + reg['t']
    return float(P[0]), float(P[1])


def aplicar_json(reg, d):
    """Transforma rotas, equip, textos e base de uma saída de instalacoes.ler()."""
    f = lambda x, y: [round(v, 3) for v in aplicar(reg, x, y)]
    for r in d.get('rotas', []):
        r['p'] = [f(*p) for p in r['p']]
    for q in d.get('equip', []) + d.get('textos', []):
        q['x'], q['y'] = f(q['x'], q['y'])
    d['base'] = [f(a, b) + f(c, e) for a, b, c, e in d.get('base', [])]
    d['registro'] = reg
    return d
