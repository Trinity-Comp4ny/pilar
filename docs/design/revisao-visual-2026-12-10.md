# Revisão visual e de acessibilidade (10/12/2026)

Escopo: o que entrou em `staging` pelos PRs #1200, #1201, #1203, #1208 e #1209.
Feita em 11/12/2026. Nenhum código foi alterado.

## Como foi feita

- App com Supabase simulado (`npm run dev:mock`), sem Docker, e site local, a
  partir de `staging`. Só dado de exemplo.
- Larguras: 1440px, 768px e 375px (iPhone SE).
- Medido por script em cada tela: rolagem horizontal, texto abaixo de 12px,
  verde `#A4EC86` usado como texto em fundo claro, e ordem do Tab no login e na
  escolha de "Nova obra".
- Contraste para daltonismo: simulação (matrizes de Machado) dos tokens de status.

O que o ambiente simulado **não** permitiu ver está em [Não verificado](#não-verificado).

![Telas no celular](revisao-visual-2026-12-10/telas-mobile.jpg)

![Telas no desktop](revisao-visual-2026-12-10/telas-desktop.jpg)

## Lista priorizada

| #   | Severidade | Onde                            | Problema                                                                                                                   | Correção sugerida                                                                                  |
| --- | ---------- | ------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 1   | Alta       | App no celular, primeiro acesso | O painel "Primeiros passos" abre expandido e cobre quase toda a tela em Início, Obras, Financeiro, Lançamentos e Projetos. | Abrir minimizado abaixo de `md`.                                                                   |
| 2   | Média      | Status por cor                  | Verde e vermelho de status quase se confundem em protanopia e deuteranopia.                                                | Garantir sinal além da cor (seta, rótulo, ícone), em especial em gráficos e barras.                |
| 3   | Média      | Login                           | Depois do e-mail, o Tab vai para "Esqueceu a senha?" antes do campo de senha.                                              | Pôr o link depois do campo de senha na ordem do documento.                                         |
| 4   | Média      | Obras no celular                | Os botões do cabeçalho passam da borda direita ("Fluxos" aparece cortado).                                                 | Mandar as ações secundárias para um menu abaixo de `md`.                                           |
| 5   | Baixa      | Site, início                    | 38 textos abaixo de 12px (de 7,5px a 11px) nas telas desenhadas do produto.                                                | Conferir contra `exceptions-11px.md`; marcar as ilustrações como `aria-hidden` ou subir o tamanho. |
| 6   | Baixa      | Site, planos                    | "Recomendado" com 9,5px e "Como começar" com 11px. São texto real, não ilustração.                                         | Subir os dois para 12px.                                                                           |
| 7   | Baixa      | Site no celular                 | O hero quebra em quatro linhas, com "quem" sozinho.                                                                        | Equilibrar a quebra (`text-wrap: balance`) no título.                                              |
| 8   | Baixa      | Site no celular                 | O aviso de cookies ocupa perto de metade da primeira tela.                                                                 | Versão compacta no celular, com os mesmos botões.                                                  |

## Por tela

### Início

- Ok: sem rolagem horizontal nas três larguras; nenhum texto abaixo de 12px.
- Quebrado: item 1 (alta, 375px).

![Início no celular](revisao-visual-2026-12-10/inicio-mobile.jpg)

### Obras e Nova obra

- Ok: tela vazia ensina a primeira ação ("Nova obra"); a escolha de como começar
  prende o foco dentro da janela.
- Quebrado: itens 1 e 4 (375px).

![Obras no celular](revisao-visual-2026-12-10/obras-mobile.jpg)

### Financeiro e Lançamentos

- Ok: sem rolagem horizontal; os totais em verde e vermelho têm rótulo escrito;
  a lista vazia diz o que fazer.
- Atenção: a legenda do gráfico "Receitas x Despesas" depende da cor (item 2).

### Projetos

- Ok: sem rolagem horizontal; nenhum texto abaixo de 12px.
- Quebrado: item 1 (375px).

### Login e Portal do cliente

- Ok: título cabe nas três larguras; mostrar/ocultar senha presente.
- Quebrado: item 3.
- No login do portal a ordem é a esperada: e-mail, senha, mostrar senha, Entrar,
  recuperar acesso.

![Login no celular](revisao-visual-2026-12-10/login-mobile.jpg)

### Site: início e planos

- Ok: o título de 46px cabe em 375px, sem rolagem horizontal (R4/S9). Nenhum
  `#A4EC86` como texto em fundo claro.
- Quebrado: itens 5 a 8.

![Site no celular](revisao-visual-2026-12-10/site-home-mobile.jpg)

## Cores de status e daltonismo (R38)

Distância entre as cores já simuladas (ΔE). Abaixo de 20, trate como difíceis de
distinguir.

| Par                              | Normal | Protanopia | Deuteranopia | Tritanopia | Protanomalia | Deuteranomalia | Tritanomalia | Acromatopsia | Acromatomalia |
| -------------------------------- | ------ | ---------- | ------------ | ---------- | ------------ | -------------- | ------------ | ------------ | ------------- |
| Verde × vermelho (texto)         | 105    | **19**     | 22           | 111        | 34           | 31             | 110          | **6**        | 44            |
| Verde × vermelho (preenchimento) | 127    | 37         | **13**       | 133        | 45           | 31             | 130          | **15**       | 53            |
| Verde × âmbar (texto)            | 84     | **15**     | 30           | 91         | 28           | 33             | 87           | **0**        | 32            |
| Vermelho × âmbar (texto)         | 27     | 21         | **9**        | 24         | 20           | **12**         | 23           | **7**        | **14**        |

O pior par é vermelho × âmbar: já é próximo em visão normal.

## Conferido só por leitura de código

- R31: o `ProjectCard` só mostra a margem com permissão de ver valor e quando ela
  existe; o `ObraCard` passa o "Orçado" pela máscara de valores.
- R34, portal: `TrocarSenhaForm` tem mostrar/ocultar e medidor de força.

## Não verificado

| Item                                                           | Motivo                                            |
| -------------------------------------------------------------- | ------------------------------------------------- |
| Rodapé dos cards na tela (R31) e detalhe da obra               | O ambiente simulado não tem obra cadastrada.      |
| Cadastro                                                       | `/cadastro` sem convite redireciona para o login. |
| Medidor de senha no reset                                      | A tela fica em "Validando link" sem um link real. |
| Formulários de obra e medição: ordem do Tab                    | Só a janela de escolha inicial foi percorrida.    |
| Estados dos botões (R37), par de botões em tela apertada (R17) | Precisa de passada manual.                        |
| Sidebar recolhida com tooltips (R32) e `MoreSheet` (R33)       | Precisa de passada manual.                        |
| Checkout                                                       | Fora do ambiente simulado.                        |
