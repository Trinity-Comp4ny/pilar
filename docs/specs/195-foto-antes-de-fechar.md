# SPEC 195: foto antes de fechar

**Status:** implementada (22/12/2026). **Origem:** protótipo, quadros `campo-desktop` e `campo-celular`.

## Problema

Depois do reboco, do forro ou do piso, ninguém vê de novo por onde passam a água e a elétrica. A foto
que resolveria isso depende de alguém lembrar no dia certo, e quando existe está perdida no WhatsApp.

## O que muda

1. **No Diário da obra**, o bloco "Antes de fechar": o escritório pede a foto (o que fecha, onde, quando,
   quantas e o que precisa aparecer). Cada pedido mostra quantas fotos chegaram. Faltando foto na véspera,
   no dia ou depois, fica vermelho.
2. **No Pilar Campo**, "Fotografe antes de fechar", logo abaixo dos botões de registrar. A foto tirada ali
   já entra no pedido, pela mesma fila dos registros: sem sinal, fica no aparelho, já conta como tirada e
   sobe sozinha.
3. **"Pode fechar"** só aparece quando chega o mínimo. Dá para fechar sem as fotos pelo menu; o pedido
   continua no histórico dizendo que ficou sem foto.
4. **Últimos 7 dias no canteiro**: registros, dias com registro, pessoas e fotos. Só número contado.

## Regras

- O pedido é da obra; o registro só aponta para pedido da mesma obra (chave composta no banco).
- Pedido apagado ou de outra obra não prende a fila do aparelho: a foto entra sem o vínculo.
- Apagar o pedido não apaga a foto. Apagar o registro tira a foto da conta.
- A contagem vem dos registros, não de um campo guardado.
- Ninguém é avisado por mensagem: o pedido aparece quando a pessoa abre o Pilar Campo, e a tela diz isso.

## Fora

- Vincular ao pedido uma foto que já chegou sem ele.
- Cômodo como cadastro da obra (o protótipo filtra por cômodo; aqui "onde" é texto livre).
- A IA conferir se a foto mostra o que foi pedido.

## Testes

pgTAP `supabase/tests/obra_antes_fechar.sql` (14); `antesDeFechar`, `AntesDeFechar`, `SemanaNoCanteiro`,
`CampoHome` e a entrada da função `campo-registro-criar`.
