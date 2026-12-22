# SPEC 199: Anexos do lançamento e correções do Financeiro

**Data:** 2026-12-22
**Status:** Implementada
**Módulo:** financeiro, projetos

## Problema

Quem paga guarda a nota e o comprovante fora da Pilar e não acha na hora da conferência. Além disso, a revisão do
Financeiro mostrou cálculo errado: compra parcelada no cartão caía inteira numa fatura só, despesa marcada como mensal
não se repetia e quitar parcelas com desconto apagava o valor original.

## O que muda

1. **Anexos.** Vários arquivos por lançamento (nota fiscal, boleto, comprovante, outro), foto ou PDF, até 10 MB. Entram no
   formulário, no painel do lançamento e ao registrar o pagamento. A lista mostra um clipe e filtra "Sem anexo". A foto lida
   pela IA (SPEC 196) vira anexo ao salvar.
2. **Fatura do cartão.** Compra a partir do dia do fechamento vai para a próxima fatura. Compra parcelada põe uma parcela por
   fatura. O formulário diz em qual fatura a compra entra. Compra no cartão fica em aberto até a fatura ser paga e não vira
   atrasada sozinha. O pagamento da fatura pede a data.
3. **Recorrência.** Vale para receita e despesa. Os próximos 60 dias aparecem na lista, com o rateio, e uma rotina diária
   completa o resto. Mensal no dia 31 cai no último dia de fevereiro e volta ao 31 em março.
4. **Desconto na quitação.** O valor original fica guardado e volta se a baixa for desfeita.
5. **Duplicata.** O aviso também aparece ao editar valor, data, pessoa ou nota.
6. **Parcelas do projeto.** Na aba Pagamentos: "Gerar parcelas" depois de criado o projeto, com entrada, datas e valores
   livres, limitadas ao saldo do contrato; receber pede data e conta; cada parcela abre no Financeiro. Projeto que cobra por
   etapa não oferece gerar parcelas, porque a etapa concluída já gera o título.
7. **Busca** por valor e por número da nota.

## Regras

- Só quem vê o Financeiro da própria empresa lê, envia ou apaga anexo. Bucket privado; o arquivo abre por link temporário.
- A nota de uma compra parcelada aparece em todas as parcelas; boleto e comprovante ficam na parcela.
- Falha no envio do anexo não desfaz o lançamento: a tela avisa e a pessoa anexa de novo pelo painel.

## Critérios de aceite

- [x] Dado usuário sem acesso ao Financeiro ou de outra empresa, então não lê, envia nem apaga (`lancamento_anexos.sql`).
- [x] Dado cartão que fecha dia 10, quando a compra é no dia 10, então entra na fatura seguinte (`faturas_ciclo.sql`).
- [x] Dada compra em 3 vezes, então cada parcela entra em uma fatura (`faturas_ciclo.sql`).
- [x] Dada despesa mensal, quando a rotina roda duas vezes, então não duplica (`recorrencia_e_valor_original.sql`).
- [x] Dada quitação com desconto, quando desfeita, então o valor volta ao original (`recorrencia_e_valor_original.sql`).
- [x] Dado contrato com parte já lançada, então "Gerar parcelas" lança só o que falta (`PagamentosTab.test.tsx`).

## Riscos e limites

- Compras parceladas antigas, presas numa fatura só, são redistribuídas só entre faturas não pagas (decisão do dono,
  2026-12-22). Se a origem ou um destino já recebeu pagamento, a compra inteira fica como está. Situação, valor e datas das
  parcelas não mudam; muda o total de cada fatura.
- O limite usado do cartão passa a contar compra marcada como paga em fatura ainda em aberto.
- Excluir a empresa apaga as linhas, mas não os arquivos do Storage (vale também para os PDFs de proposta).

## Fora do escopo

Pagamento parcial, juros e multa, um Pix para várias contas na conciliação e exportação para Excel: próxima entrega.
