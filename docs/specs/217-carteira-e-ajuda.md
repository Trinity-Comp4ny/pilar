# SPEC 217: Carteira numa lista direta e Ajuda por assunto

**Data:** 2026-12-28
**Status:** Implementada
**Módulo:** Financeiro (Carteira), Central de ajuda

## Problema

A Carteira escondia o cartão dentro da conta e pedia um clique para ver quanto ainda cabia no limite. O caixa de cada
obra só aparecia abrindo obra por obra. A Central de ajuda era uma lista comprida, com a busca pequena no canto.

## Requisitos

### Carteira

1. **Contas** numa lista só, com banco, Pix e saldo. O saldo total fica no topo.
2. **Caixa das obras** na mesma lista: o saldo da conta de cada obra (aportes menos despesas), com link para o financeiro
   da obra. Só para quem tem acesso a Obras; a permissão do dinheiro continua a do Financeiro.
3. **Cartões** ao lado, um bloco por cartão: fatura que vence primeiro, limite livre e "Pagar fatura". Se houver outras
   faturas em aberto, o bloco diz quantas e quanto somam.
4. Tocar numa conta, num cartão ou numa maquininha abre o painel lateral que já existia, com editar, excluir e faturas.
5. Dá para adicionar cartão direto da tela, sem passar por uma conta.

### Ajuda

6. Busca em destaque no topo da página.
7. Um bloco por assunto, com a quantidade e os títulos dos artigos já à vista.
8. WhatsApp, chamados e feedback juntos num bloco só, no fim.

## Decisões

- **O caixa da obra não entra no saldo total.** É dinheiro do cliente (ADR 0013). Somar os dois faria o escritório achar
  que tem mais do que tem.
- **Obra concluída sai da lista** quando a conta dela zera. Com saldo a acertar, continua.
- **Sem "Mais lidos" na Ajuda.** O protótipo mostra, mas a Pilar não mede leitura de artigo, e inventar a ordem enganaria.
- **Sem mudança no banco.**

## Testes

`financeiro/tabs/Carteira.test.tsx`, `financeiro/hooks/useCaixaDasObras.test.tsx` e `ajuda/Ajuda.test.tsx`.
