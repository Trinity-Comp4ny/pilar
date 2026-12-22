# Trocar botão, cor, fonte e canto num lugar só

Tudo o que muda o jeito do app e da landing está em [`src/styles/tema.css`](../../src/styles/tema.css).
Nenhuma tela define canto de botão, fonte ou verde por conta própria.

## Pelo celular ou pelo computador

1. Abra **Portal Ultra > Aparência** (`/ultra-admin/aparencia`).
2. Mexa. O app inteiro muda na hora, só naquele aparelho.
3. Gostou: **Copiar ajustes** e cole na conversa com o Claude, que grava em `tema.css` e abre o PR.
4. Não gostou: **Voltar ao padrão**.

## O que cada variável controla

| Variável                                   | Controla                                   | Classe                          |
| ------------------------------------------ | ------------------------------------------ | ------------------------------- |
| `--tema-verde`                             | Botão principal, módulo aberto, barras     | `bg-brand`                      |
| `--tema-verde-suave`                       | Item aberto do menu, faixa grande          | `bg-brand-soft`                 |
| `--tema-canto-botao`                       | Botão, filtro, aba, item de menu           | `rounded-control`               |
| `--tema-canto-campo`                       | Campo de texto e seletor                   | `rounded-md`                    |
| `--tema-canto-cartao`                      | Cartão, painel, janela                     | `rounded-lg` (`xl`, `2xl`)      |
| `--tema-canto-selo`                        | Selo de situação, contador, etiqueta       | `rounded-tag`                   |
| `--tema-fonte`                             | Fonte do app                               | `font-sans`, `font-heading`     |
| `--tema-peso-medio` / `-forte` / `-numero` | Peso de botão, título e número em destaque | `font-medium`/`semibold`/`bold` |
| `--tema-icone-traco`                       | Espessura do traço de todos os ícones      | (automático)                    |

Continuam redondos por natureza: avatar, interruptor, rádio, barra de progresso, ponto de cor e a
barra flutuante do celular.

`src/lib/tema.ts` guarda o mesmo padrão para a tela de Aparência; `tema.test.ts` reprova se os dois
divergirem. `src/styles/cantos.test.ts` reprova `<Button>` ou `<Badge>` com canto próprio,
e pílula ou canto de cartão escrito à mão na landing.

A landing segue as mesmas variáveis. A tela de Aparência só testa o app: o site muda quando o
`tema.css` muda. Cartão grande da landing usa `rounded-2xl` (canto do cartão + 4 px).

## Bibliotecas

| Papel                            | Biblioteca                                          |
| -------------------------------- | --------------------------------------------------- |
| Botão, campo, janela, menu, dica | shadcn/ui sobre Radix (já era)                      |
| Ícones de navegação              | Tabler (`@tabler/icons-react`): tem grua e pranchas |
| Demais ícones                    | Lucide (já era)                                     |
| Tabela, arrastar e soltar        | TanStack Table e dnd-kit (já eram)                  |

## Referências

- [Theming do shadcn/ui](https://ui.shadcn.com/docs/theming): aparência por variável CSS, com nome por papel.
- [tweakcn](https://github.com/jnsahaj/tweakcn): editor visual de tema; a ideia da tela de Aparência.
- Linear, [redesenho](https://linear.app/now/how-we-redesigned-the-linear-ui) e
  [ajuste seguinte](https://linear.app/now/behind-the-latest-design-refresh): menu mais quieto que o
  conteúdo, alinhamento fino, menos cor.
