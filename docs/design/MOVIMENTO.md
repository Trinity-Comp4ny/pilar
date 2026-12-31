# Movimento e acabamento: as regras

O que faz a tela parecer bem-acabada, em regras curtas. Vale para toda tela nova. Decisão no
[ADR 0069](../architecture/adr/0069-carregamento-e-esqueleto-a-marca-fica-no-processo.md); componentes no
[PILAR_DESIGN_SYSTEM.md](./PILAR_DESIGN_SYSTEM.md).

**A regra que resume as outras: nada troca bruto.** O que aparece, some, muda de lugar, de tamanho ou de
valor passa por um caminho curto entre um estado e outro.

Situação: **Pronta** já vem no componente. **Parcial** existe, mas há tela fora do padrão. **Falta** está combinada
e não foi feita.

## 1. Toque

| #   | Regra                                                                                                | Como                                           | Situação |
| --- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------- | -------- |
| 1   | Todo toque responde em menos de 100 ms, antes de qualquer resposta da rede                           | `:active` no primitivo                         | Pronta   |
| 2   | Botão afunda rápido (75 ms) e volta com mola curta (300 ms)                                          | `Button`, `--ease-toque`                       | Pronta   |
| 3   | Chave estica na direção do movimento enquanto está pressionada                                       | `Switch`                                       | Pronta   |
| 4   | Caixa cede ao toque e o check se desenha                                                             | `Checkbox`                                     | Pronta   |
| 5   | Card e linha que abrem algo afundam de leve; card parado não se mexe                                 | `KanbanCard`, `KPICard`, `DataTable`, `.toque` | Parcial  |
| 6   | Copiar confirma no próprio botão, sem aviso no canto                                                 | `CopiarButton`, `IconeCopiar`                  | Pronta   |
| 7   | Alvo de toque de pelo menos 44 px no celular                                                         | [ACESSIBILIDADE.md](./ACESSIBILIDADE.md)       | Parcial  |
| 44  | Linha deslizada no celular diz o que acontece ao soltar; apagar e mexer com dinheiro ainda confirmam | `SwipeRow`                                     | Parcial  |

## 2. Troca de estado

| #   | Regra                                                                    | Como                                      | Situação |
| --- | ------------------------------------------------------------------------ | ----------------------------------------- | -------- |
| 8   | O destaque da seleção desliza até o item, nunca pisca de um para outro   | `IndicadorDeslizante`                     | Pronta   |
| 9   | Botão que começa a carregar abre espaço para o símbolo; o texto não pula | `Button loading`                          | Pronta   |
| 10  | Número que muda entra no lugar do antigo; algarismos com largura fixa    | `KPICard`, `tabular-nums`                 | Pronta   |
| 11  | Seta de abrir e fechar gira; não troca de ícone                          | `rotate-90` ou `rotate-180` com transição | Pronta   |
| 12  | Seção abre e fecha pela altura                                           | `Collapsible`, `Recolhivel`               | Parcial  |
| 13  | Erro de campo abre espaço ao aparecer                                    | `FormMessage`                             | Pronta   |
| 14  | Ordenar, concluir ou excluir faz as outras linhas deslizarem até o lugar | `DataTable`, `useReordenar`, `ListaViva`  | Parcial  |
| 15  | Barra de progresso anda até o valor                                      | `Progress`                                | Pronta   |

## 3. Troca de tela

| #   | Regra                                                                                          | Como                                                     | Situação |
| --- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------- | -------- |
| 16  | O destino acende no clique, com o esqueleto dele                                               | `EsqueletoDeTela`                                        | Pronta   |
| 17  | Entrar num item desliza da direita; voltar, da esquerda; telas irmãs sobem                     | `PageLayout`, `direcao.ts`                               | Pronta   |
| 18  | A aba entra pelo lado para onde a pessoa foi                                                   | `SectionTabs` + `TabsContent`                            | Pronta   |
| 19  | Menu e cabeçalho ficam parados; só o conteúdo se move                                          | `Layout`                                                 | Pronta   |
| 20  | Nunca `transform` no `<main>`: os filhos fixos saltam                                          | só opacidade                                             | Pronta   |
| 21  | O card da lista vira o cabeçalho do detalhe (elemento compartilhado); na volta, ele se acomoda | `cardVoador.ts` nas listas do app e no portal do cliente | Pronta   |

## 4. Espera

| #   | Regra                                                                                                                                                          | Como                                                             | Situação |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | -------- |
| 22  | Dado carregando é esqueleto com a forma do que vem                                                                                                             | `Esqueleto`                                                      | Pronta   |
| 23  | Símbolo animado só em processo sem formato, depois de 300 ms                                                                                                   | `PageLoader`                                                     | Pronta   |
| 24  | Nunca "0", "R$ 0,00" ou "Nenhum item" enquanto carrega                                                                                                         | `loading`, `isLoading`                                           | Parcial  |
| 25  | Atualização em segundo plano não apaga o que já está na tela                                                                                                   | TanStack Query                                                   | Parcial  |
| 26  | Lista chega em sequência curta (25 ms por item, até 200 ms)                                                                                                    | `.chega-cascata`                                                 | Pronta   |
| 27  | Ação comum aparece feita na hora e volta atrás se falhar                                                                                                       | `otimista()` (`src/lib/otimista.ts`); dinheiro espera o servidor | Parcial  |
| 42  | Gráfico se desenha uma vez, em 380 ms; na volta chega pronto; no filtro, vai do valor antigo ao novo                                                           | `useGrafico`, `.barra-viva`                                      | Pronta   |
| 43  | Conquista (proposta aceita, lead ganho, projeto ou obra concluída) ergue a coluna da Pilar no aviso, uma vez, com um fato ao lado; só na virada, para quem fez | `conquista()`                                                    | Pronta   |

## 5. O que flutua

| #   | Regra                                                               | Como                                 | Situação |
| --- | ------------------------------------------------------------------- | ------------------------------------ | -------- |
| 28  | Menu e dica nascem do gatilho                                       | `DropdownMenu`, `Popover`, `Tooltip` | Pronta   |
| 29  | Sai mais rápido do que entra                                        | `Dialog`, `Sheet`                    | Pronta   |
| 30  | Vidro só no que flutua; nunca em tabela, formulário ou card de dado | `glass`, `.vidro-liquido`            | Pronta   |
| 31  | No celular o painel vem de baixo e fecha arrastando                 | `DialogContent`                      | Pronta   |

## 6. Medida

| #   | Regra                                                                                                                                                                                                                                                    |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 32  | Tempo: toque 75 a 120 ms, troca pequena 160 a 260 ms, tela e painel 260 a 380 ms. Acima de 400 ms, só a marca.                                                                                                                                           |
| 33  | Curva: desacelera ao chegar (`ease-out-quint`, `ease-out-expo`). Linear só em progresso.                                                                                                                                                                 |
| 34  | Mola só no que se aperta (`--ease-toque`) e no destaque da seleção (`--ease-mola`). Tela, modal e texto não passam do ponto.                                                                                                                             |
| 35  | Distância curta: 4 a 16 px. Nada atravessa a tela, salvo o nome do card indo para o cabeçalho (regra 21).                                                                                                                                                |
| 36  | Um movimento principal por vez. Se tudo se mexe, nada chama atenção.                                                                                                                                                                                     |
| 37  | Só `transform` e `opacity` em laço. Altura e largura, só uma vez e em bloco pequeno.                                                                                                                                                                     |
| 38  | No Tailwind 4, `scale-*`, `translate-*` e `rotate-*` são propriedades próprias: `transition-[transform]` não as anima. Liste `scale`, `translate` ou `rotate`. Um teste reprova. Pelo mesmo motivo, modal centralizado não usa `slide-in-from-left-1/2`. |
| 39  | Verde animado só na marca e na seleção. Movimento não ganha cor nova.                                                                                                                                                                                    |
| 40  | Quem pede movimento reduzido vê o estado final na hora, com a mesma informação.                                                                                                                                                                          |
| 41  | Ação repetida o dia todo tem o movimento mais curto. Atalho de teclado não anima.                                                                                                                                                                        |

## Não fazer

Confete, tremida em erro, ícone girando sem parar, número que conta de zero a cada visita, card que
levanta sem ser clicável, conteúdo que só aparece ao rolar, animação que segura a pessoa.

## Antes de abrir o PR

1. Cliquei e a tela respondeu antes da rede?
2. Com a rede lenta, o esqueleto tem a forma do que chega, sem salto?
3. Alguma coisa trocou de lugar, tamanho ou valor de uma vez?
4. Com movimento reduzido, tudo continua compreensível?
5. Em 390 px, algo criou rolagem lateral?
