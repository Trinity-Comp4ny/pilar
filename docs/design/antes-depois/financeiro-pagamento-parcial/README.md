# Pagamento parcial e conciliação de vários (SPEC 204): antes e depois

"Antes" é `origin/staging` na data do PR; "depois" é a branch, na mesma rota e no dado seed (`npm run dev:mock`). O pagamento
parcial do "depois" foi simulado na resposta da API.

- `lancamentos-*.jpg`: título com parte já paga mostra o que falta e o total
- `painel-*.jpg`: quanto falta e cada pagamento feito
- `registrar-pagamento-*.jpg`: valor, juros, multa e desconto, com o resumo do que entra e do que fica em aberto
- `conciliacao-*.jpg`: um Pix que paga duas parcelas

## Lançamentos

![Lançamentos, celular: antes e depois](./lancamentos-390.jpg)

![Lançamentos, computador: antes e depois](./lancamentos-1440.jpg)

## Painel do lançamento

![Painel do lançamento, celular: antes e depois](./painel-390.jpg)

![Painel do lançamento, computador: antes e depois](./painel-1440.jpg)

## Registrar pagamento

![Registrar pagamento, celular: antes e depois](./registrar-pagamento-390.jpg)

![Registrar pagamento, computador: antes e depois](./registrar-pagamento-1440.jpg)

## Conciliação

![Conciliação, celular: antes e depois](./conciliacao-390.jpg)

![Conciliação, computador: antes e depois](./conciliacao-1440.jpg)
