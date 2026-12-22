# SPEC 193: fontes com o estado à vista e comparativo que acusa diferença

Status: implementada (PR #1335). Protótipo: V3, Projetos, Arquivos, Fornecedores e Rotinas; V4, Integrações e
Agentes externos.

## Comparativo de cotação

- Se as propostas têm unidade, quantidade ou itens diferentes, a cotação diz o que diverge e não marca "menor".
- Usa só o que foi informado. Proposta sem quantidade não acusa diferença.
- A Pilar não corrige, não escolhe e não fala com fornecedor. A escolha continua liberada: o aviso informa.
- Regra em `src/pages/obras/lib/comparativoCotacao.ts`.

## Projetos

- Novos recortes **Sem confirmação** e **Sem fonte**. O segundo só aparece para quem já ligou alguma pasta.
- A lista mostra "Sem fonte vinculada" nesses projetos. Não é atraso nem avanço: a situação é desconhecida.

## Arquivos e integrações

- Leitura que falhou aparece em vermelho, com a última leitura boa e o que fazer.
- Configurações, Integrações abre com **Fontes**: o que a Pilar faz com cada uma e o estado agora. Fonte que não
  respondeu não aparece como conectada.
- Desconectar a Autodesk pede confirmação.
- Cada aplicativo de IA externo mostra os últimos cinco pedidos de alteração e o desfecho. São os pedidos da própria
  pessoa, pelas regras de acesso que já existiam em `agent_runs`.

## Fora do escopo

- WhatsApp e ligação direta com o banco: não existem.
- Conversão automática de unidade (rolo para metro).

## Modais que viraram painel

Cotação, dia da obra (RDO), disciplina, parcelas, fechamento da folha e reconciliação de fornecedores abrem em painel
lateral, com a tela de origem à vista. As preferências de notificação têm um lugar só: Configurações, Notificações.
O sino e o link do rodapé dos e-mails levam para lá.
