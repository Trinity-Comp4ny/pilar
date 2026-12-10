# Checklist de acessibilidade — antes de publicar uma tela (R38)

Fonte da regra: [3 plugins de acessibilidade](https://www.instagram.com/reel/Cc8RVW7jaaK/)
(@memorisely, 29/04/2022). Regra no `SKILL.md` §12 (R38) e no DS §13.

A fonte apresenta isso via plugins do Figma; as regras transferíveis são a
simulação e a ordem de foco — os plugins são meio, não fim. Recurso citado
na fonte: accessguide.io. Qualquer simulador de daltonismo equivalente
serve; o que importa é passar pelos 8 tipos abaixo, não a ferramenta.

## 1. Simular daltonismo — os 8 tipos

~15% da população tem alguma deficiência de visão de cores. Simular os 8
tipos no desenho antes de publicar:

1. Protanopia (sem vermelho)
2. Protanomalia (vermelho fraco)
3. Deuteranopia (sem verde)
4. Deuteranomalia (verde fraco)
5. Tritanopia (sem azul)
6. Tritanomalia (azul fraco)
7. Acromatopsia (sem cor)
8. Acromatomalia (cor fraca)

**Onde olhar na Pilar (o que mais depende só de cor):**

- Verde/vermelho de margem e prazos (KPIs, `ProjectCard`, `ObraCard`,
  `DisciplinaStatusBadge`).
- Semáforo de custo da obra (`ObraCard`: verde/amarelo/vermelho) — a
  informação nunca pode viver só na cor: o card já mostra o `gastoPct%`
  em número e o rótulo ("Custo no ritmo" etc.) no tooltip.
- Selos e badges de status (`StatusBadge`, registry em `src/lib/status.ts`).
- Gráficos orçado × realizado (o gráfico nunca é a única fonte do número
  — ver DS §13, S7 item 5).

**Critério de aceite:** em cada simulação, a informação continua legível
por um segundo sinal (texto, número, ícone ou posição) — nunca só pela cor.
Se um estado só se distingue pela cor, voltar o desenho.

## 2. Anotar a ordem de foco do teclado

Nem todo mundo usa mouse — o fluxo de foco precisa ser lógico. Antes de
publicar, tabular a tela e anotar a ordem:

| # | Elemento | Ordem esperada |
|---|----------|----------------|
| 1 | … | … |

**Regras:**

- A ordem segue a ordem do DOM — não reordenar com `tabIndex` positivo.
- `tabIndex={-1}` só para tirar do fluxo algo que já tem outro caminho
  (ex.: ícone decorativo); nunca para esconder ação (os botões
  mostrar/ocultar senha entram na ordem — ver R34/R38 no DS §13).
- Todo elemento focável tem sinal visível (anel `ring-2`, R37 Focused).
- Formulários a verificar primeiro: cadastro de obra (`ObraFormDialog`),
  medição (`RdoFormDialog`), troca de senha (`TrocarSenhaForm`), reset
  (`PasswordReset`) e cadastro (`Signup`).
- Testar com personas diferentes (a fonte recomenda testar contra personas
  com características diferentes, não só contra o próprio desenho).

## 3. Contrastes já medidos (não re-medir a cada tela)

Ver `src/styles/tokens.css` — os pares texto/fundo do DS têm ratio
documentado. Os que mais aparecem em revisão:

- Ink `#1A1A1A` sobre brand `#A4EC86`: 12,4:1 (selos "Novo", contadores).
- `text-positive-strong` sobre branco: 5,07:1; sobre verde-50: 4,86:1.
- `text-danger-strong` sobre branco: 6,41:1; sobre vermelho-50: 5,22:1.
- Piso de texto: 12px (SKILL.md §3); nada de 8–11px salvo a exceção
  documentada de 11px.
