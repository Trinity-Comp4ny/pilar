# SPEC: Agentes com consulta aberta e resposta conferida

**Data:** 2026-12-23
**Status:** Em implementação
**Autor:** Matheus (com apoio de agente de IA)
**Módulo:** agentes, conector MCP

Continua a [SPEC 147](./147-chat-do-agente-com-ferramentas-e-proatividade.md) e a
[SPEC 151](./151-conector-mcp-chatgpt-claude.md).

## Problema

Em 23/12 um cliente perguntou o total de m² projetados no ano. O agente respondeu três vezes que a informação não
existia. Existia: a área está cadastrada na maioria dos projetos. As oito ferramentas do chat eram recortes fixos,
nenhuma trazia a área nem somava por período, e o modelo tomou "não veio na consulta" por "não existe". Na mesma conversa,
o total cadastrado saiu como total de 2026. No conector, a área só aparecia abrindo projeto por projeto.

## Objetivo

O usuário pergunta o que quiser sobre os dados do escritório, no chat ou no conector, e recebe um número que veio do
banco, com o critério dito e com aviso do que falta no cadastro e muda o resultado.

**Fora de escopo:** conteúdo de PDF, DWG e outros arquivos; escrita; valores dentro das estimativas de obra. O saldo
das contas entrou na SPEC 214.

## Requisitos

1. **Catálogo único** (`_shared/consulta-dados/catalogo.ts`): projetos, disciplinas, tarefas, escopos e aditivos,
   apontamentos, horas, lançamentos, marcos, folha, fornecedores, propostas, leads, clientes, obras, diário, orçamento,
   custos, cotações, materiais, estimativas e equipe. O que não está no catálogo não é consultável.
2. **Consulta aberta, sem SQL do modelo** (`motor.ts`): o modelo escolhe fonte, filtros, medidas, agrupamento e lista. O
   código valida contra o catálogo, lê e calcula.
3. **Lacunas em toda consulta:** quantos e quais registros ficaram fora da conta por falta do dado (projeto sem área) ou
   fora do filtro por falta da data (concluído sem data de conclusão).
4. **Conta entre resultados** (`calcular`): só aceita número que já veio de consulta ou da pergunta.
5. **Três papéis:** investigador, redator e revisor. O código confere números, datas e links; o revisor confere se responde
   à pergunta, se o critério está dito e se um "não tenho" é verdade. Reprovada, a resposta é corrigida; se não passar,
   sai o resultado das consultas montado por código.
6. **Aviso garantido:** se o texto não citar a lacuna de uma consulta usada na resposta, o código acrescenta.
7. **Conector:** `listar_dados_disponiveis` e `consultar_dados`, com o mesmo motor. Salário e folha não saem para
   aplicativo externo.

Não funcionais:

- **Segurança / RLS:** leitura sempre com o token do usuário, com `empresa_id` explícito, e checagem de módulo,
  financeiro e folha antes de ler. Sem acesso vira "SEM ACESSO", nunca zero. Só GET (o token externo não faz POST).
- **Exatidão:** soma em inteiros; leitura paginada e conferida com o total; acima de 20 mil registros, recusa em vez de
  somar uma parte. Receita com despesa e unidades diferentes não se somam.

## Critérios de aceite

- [x] m² do ano: total certo, projeto sem área nomeado com link, concluído sem data avisado (`motor.test.ts`).
- [x] Os totais do motor batem com SQL direto nos dados do escritório que fez a pergunta.
- [x] Número inventado não chega ao usuário, mesmo que o modelo insista (`redacao.test.ts`).
- [x] Recusa sem ter procurado volta para buscar.
- [x] Perfil sem financeiro recebe aviso de acesso e continua podendo perguntar a área.
- [ ] Evals de resposta com o modelo real (`ai-chat/evals/respostas.ts`).
- [ ] Verificação ao vivo em staging, no chat e no conector, com medição de latência.

## Dados e contratos

- Sem migration. `chat_messages.meta.conferencia` e a ação `conferir_resposta` em `agent_actions` guardam o desfecho.
- SSE: o evento `token` passa a trazer o texto inteiro, depois de conferido.

## Decisões e riscos

- **Motor em vez de SQL livre:** a SPEC 151 proíbe SQL livre no conector, e SQL errado devolve número errado com cara de
  certo. O preço é manter o catálogo: dado novo no produto precisa entrar nele.
- **Papéis em vez de mais agentes por área:** a pergunta cruza áreas, e um agente por área só vê a sua.
- **Fim do texto palavra a palavra na consulta:** não dá para desmentir um número que já apareceu.
- **Latência e custo:** ao menos uma chamada a mais (revisor) e catálogo no prompt. Medir em staging.
- **Limite da conferência:** o código garante que o número veio de uma consulta; que ele está ligado à coisa certa depende
  do revisor, que é um modelo. No conector, o texto final é do ChatGPT ou do Claude e não passa por aqui.
