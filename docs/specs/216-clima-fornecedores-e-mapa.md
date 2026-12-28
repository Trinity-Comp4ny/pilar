# SPEC 216: Clima das obras, entregas do fornecedor e lista do mapa

**Data:** 2026-12-28
**Status:** Implementada
**Módulo:** Obras, Fornecedores, Projetos (Mapa)

## Problema

Três telas mostravam o dado sem dizer o que ele muda. O Clima só falava de um lugar por vez e não sabia o que estava
marcado na obra. O cadastro de fornecedores tinha preço e nota, mas não dizia quem entrega no dia combinado, embora a
data prometida e a chegada já fossem registradas no pedido de compra. No Mapa, achar um projeto exigia abrir a busca ou
passar por cima dos pontos.

## Requisitos

### Clima

1. A tela abre em **Todas as obras**: um cartão por obra em aberto com localização, com a temperatura de agora e a chance
   de chuva dos próximos 7 dias.
2. O cartão avisa quando a chuva (ou o vento, no içamento) cai no período de uma etapa marcada como sensível ao clima, com
   o dia e a etapa, e leva ao cronograma. A regra é a mesma do aviso da página da obra (SPEC 040).
3. Obra com etapa sensível chegando vem primeiro. Se as etapas não carregarem, o cartão diz isso em vez de calar.
4. Tocar no nome da obra abre a previsão completa. Cidades salvas e "Minha localização" continuam.

### Fornecedores

5. A lista ganha **Entrega x prometido**: atraso médio dos pedidos que chegaram e quantos já passaram do dia combinado.
6. O detalhe ganha o indicador **Entrega** e a aba **Entregas**, com a data prometida, a data em que chegou e a diferença.
7. Ninguém preenche nada: as datas vêm da confirmação do pedido e do recebimento na obra (Compras).

### Mapa

8. Ao lado do mapa, a lista **Nesta área** acompanha o que está à vista. O resto fica em **Fora desta área**. No celular a
   lista vem embaixo do mapa.
9. Tocar num item leva o mapa até ele e abre o painel de detalhes.

## Decisões

- **Pedido adiantado conta como no prazo.** Se abatesse o atraso de outro, quem entrega 6 dias antes e 6 depois sairia
  como pontual, e a obra parou do mesmo jeito.
- **Só conta como entregue quando chegou tudo.** Vale a data do último recebimento.
- **O fornecedor sai da proposta vencedora de hoje**, para contar também quem foi escrito como texto e ligado ao cadastro
  depois, em Reconciliar.
- **Com obra em aberto, a tela de Clima não reabre o último lugar visto.** Reabriria sempre na mesma obra e o aviso das
  outras ficaria escondido.
- **Doze obras por vez.** Cada cartão busca uma previsão num serviço de fora.

## Dados

- `rpc_fornecedor_entregas(p_fornecedor_id uuid default null)`: só leitura, só da empresa de quem chama, exige Obras,
  Cotações e Fornecedores, e não devolve valores. Lê `pilar_compras`, que não é acessível direto.

## Testes

`supabase/tests/fornecedor_entregas.sql`, `src/pages/fornecedores/entregas.test.tsx`, `fornecedores/index.test.tsx`,
`fornecedores/[id].test.tsx`, `obras/clima/index.test.tsx`, `MapaTab.test.tsx` e `MapCanvas.test.tsx`.
