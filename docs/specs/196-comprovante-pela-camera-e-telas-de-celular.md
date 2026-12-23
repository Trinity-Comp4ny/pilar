# SPEC 196: Despesa pela foto do comprovante e telas de celular do Financeiro e da Obra

**Status:** implementada · **Origem:** protótipo, quadros `cel-financeiro` e `cel-obras`

## Problema

Quem compra material lança a despesa depois, de memória, digitando campo por campo. No celular, a Visão Geral do
Financeiro abria com um gráfico de oito barras que não se lê em 390 px, e a Visão geral da obra mostrava o avanço duas
vezes sem dizer se o dinheiro anda na frente da obra.

## O que muda

1. **Comprovante.** Em Novo lançamento, tipo despesa, o arquivo entra por "Anexos" (um lugar só, desde 23/12) e o botão
   "Preencher com IA", que aparece depois de anexar, manda o último anexo para a edge
   `comprovante-ler`. A IA devolve valor, data, descrição, fornecedor, forma de pagamento, número da nota e categoria, e o
   formulário é preenchido. A pessoa confere e salva.
2. **Financeiro no celular.** Saldo hoje, menor saldo previsto e a receber vencido, sem gráfico. No computador nada muda.
3. **Obra.** Duas barras, avanço físico e gasto do orçamento, com a frase do ritmo. O cartão "Avanço" repetido saiu e o
   diário recente mostra quantas pessoas estavam no canteiro.

## Regras

- A leitura **nunca grava**: a edge não insere lançamento e o botão Salvar continua sendo da pessoa.
- A leitura não guarda o arquivo, nem no registro da execução da IA. Desde a [SPEC 199](./199-anexos-e-correcoes-do-financeiro.md),
  ao salvar a despesa a foto lida vira anexo do lançamento.
- Só quem edita o Financeiro e vê valores (`user_has_feature` e `can_view_financeiro`) pode ler.
- Valor não positivo, data impossível ou fora de dois anos, categoria fora da lista e forma desconhecida viram campo vazio,
  nunca um palpite. A tela diz o que não deu para ler.
- Fornecedor é reconhecido por CNPJ e, sem ele, por nome igual e único. Sem cadastro, a pessoa cria num toque.
- Comprovante pago marca a situação como Pago e o formulário pede a conta. Compra no crédito fica em aberto, porque se
  paga pela fatura.
- A leitura consome créditos de IA e a tela avisa antes.
- Avisos do gasto: mais de 5 pontos à frente do físico, amarelo; mais de 15 ou acima do orçado, vermelho (mesma régua do
  semáforo da lista de obras).

## Dado pessoal

O comprovante vai para a API do Gemini, como os orçamentos de fornecedor já vão (`ai-cotacao-import`). É diferente da
importação de extrato (SPEC 017), que manda só texto: a foto não tem texto para extrair no aparelho. ROPA atualizado.

## Fora do escopo

Comprovante por e-mail ou WhatsApp, obra e projeto sugeridos pelo endereço de
entrega, planta por cômodo.
