# SPEC 192: pedido do cliente e registro da obra viram apontamento; portal pensado para o celular

Status: implementada (PR #1335). Protótipo: V4, Portal do cliente e Campo; Celular, Portal.

## Pedido e registro viram apontamento

O cliente pede pelo portal, a obra relata pelo Pilar Campo, e a coordenação do projeto só ficava sabendo se
alguém copiasse o texto.

- Cada mensagem do cliente (projeto ou obra) e cada registro da obra ganham **Criar apontamento**. A pessoa revisa
  título, disciplinas e prioridade antes de criar.
- O apontamento guarda a origem. Depois de criado, o botão vira o código (AP-003) e leva à aba Coordenação.
- A mesma origem não gera dois apontamentos.
- Obra sem projeto ligado não mostra o botão, porque o apontamento é do projeto.
- Mensagem do cliente exige acesso de edição ao portal e ao projeto. O histórico diz "pedido do cliente no portal"
  sem copiar a mensagem. A descrição leva só o que a pessoa deixou no formulário.
- Nada acontece sozinho e o cliente não vê o apontamento.

## Portal do cliente

- O início mostra primeiro **Precisa de você**, com o aditivo resumido (nome, valor, prazo). O formulário abre em
  **Ver e responder**.
- Obra e projeto aparecem com o avanço em número grande e a data prevista. O cartão inteiro é o link.
- A obra abre com **Esta semana na obra**: só o que o escritório liberou nos últimos sete dias. Semana sem registro
  diz isso e mostra a data do último.

## Fora do escopo

- Avanço por cômodo: a obra é controlada por etapa, e estimar por cômodo seria inventar número.
- Foto ou áudio do registro anexados ao apontamento.
