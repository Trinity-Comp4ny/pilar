# ADR 0069: Carregamento de tela é esqueleto; a marca fica no processo

**Data:** 2026-12-21  
**Status:** Accepted (supera em parte o ADR 0049)

## Contexto

O ADR 0049 pôs a marca em toda espera: ritmo no botão, anel de leitura em página, seção e card,
véu na entrada. No uso, três problemas:

- **O anel aparecia onde o formato já era conhecido.** Lista, quadro e painel de indicador
  mostravam um símbolo no meio do branco e depois saltavam para o conteúdo.
- **O clique no menu ficava mudo.** O React Router navega dentro de uma transição: sem um limite de
  `Suspense` novo, a tela antiga e o menu antigo ficam até o código da tela nova baixar. Com o
  arquivo da página atrasado em 700 ms, o destino só acendia depois disso.
- **A página saltava na troca de módulo.** O fade de entrada usava `transform` no `<main>`, e
  `transform` vira referência de todo filho `position: fixed`. O conteúdo ia de `x=64, h=900` para
  `x=128, h=56` por cerca de 180 ms.

Alternativas consideradas para o efeito de vidro e para as animações:

- **Biblioteca de "liquid glass".** A refração depende de `backdrop-filter` com filtro SVG, que só
  o Chromium executa. No iPhone, onde o efeito é esperado, vira o desfoque comum que já temos.
- **Biblioteca de animação no app.** Peso no pacote inicial, que tem teto no CI, para efeitos que
  CSS e Web Animations já entregam.

## Decisão

1. **Dado carregando é esqueleto.** `Esqueleto` com a forma do que vem (lista, tabela, cards,
   quadro, painel, detalhe, formulário, texto). A troca de tela mostra `EsqueletoDeTela` na hora do
   clique, com a forma do destino (`formaDaTela`).
2. **A marca fica no processo**, onde não existe formato a antecipar: gerar PDF, conferir acesso,
   abrir o app. `PageLoader` só entra na lista permitida pelo teste de varredura.
3. **O anel de leitura sai.** O carregador é o próprio símbolo: apagado ao fundo, com um traço
   verde que ergue a coluna. CSS puro, inclusive no boot, sem canvas nem script estático.
4. **O véu de entrada dura no máximo 600 ms.** Depois disso, quem segura a tela é o esqueleto.
5. **Transição no `<main>` é só opacidade.** Quem sobe 8 px é o conteúdo interno.
6. **A troca tem direção.** Entrar num item desliza da direita, voltar da esquerda, telas irmãs sobem;
   a aba entra pelo lado para onde a pessoa foi. Linha que muda de posição desliza até o lugar novo.
7. **Seleção desliza.** Menu, abas, seletor de visão e chips usam `IndicadorDeslizante`.
8. **Toque responde.** Botão afunda a 0,96 e volta com mola curta (`--ease-toque`), que fica restrita ao que
   se aperta e ao destaque da seleção; copiar vira um check que se desenha; caixa, chave,
   menus e modais nascem de onde foram acionados e saem mais rápido do que entram.
9. **Vidro só no que flutua** (painel do menu, dica, aviso, barra do celular). Nunca em tabela,
   formulário ou card de dado. Sem biblioteca nova.

Movimento reduzido mostra o estado final em todos os casos.

## Consequências

**Positivas:**

- O clique responde na hora, e a tela não salta quando o dado chega.
- Indicador nunca mostra "0" ou "R$ 0,00" enquanto carrega.
- Saem o canvas, o motor do anel e os dois scripts de boot.

**Negativas:**

- Tela nova precisa escolher a forma do esqueleto; forma errada volta a causar salto.
- `formaDaTela` precisa acompanhar as rotas. Rota desconhecida cai em lista.

## Decisões relacionadas

- [MOVIMENTO.md](../../design/MOVIMENTO.md): as regras completas e a situação de cada uma.
- [ADR 0049](./0049-movimento-fala-com-a-marca.md): continua valendo para o ritmo inline, o véu e a
  proibição de `Loader2` e `animate-spin`.
- [ADR 0008](./0008-design-system-fonte-unica.md): primitivos em que estas animações moram.
