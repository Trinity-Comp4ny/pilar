# SPEC 225: Chat dos agentes, histórico e conversa

- **Status:** em andamento (2026-12-31)
- **Decisão:** [DECISOES 2026-12-31](../strategy/DECISOES.md)
- **Relacionadas:** SPEC 075 (markdown), 147 (links), 214 (conversa útil)

## Problema

A conversa se perdia ao começar outra, a caixa ficava longe do teclado no celular, a avaliação ocupava o balão e a
espera mostrava sempre a mesma frase.

## O que muda

1. **Histórico.** Em Agentes, o menu lateral lista as conversas da pessoa por data, com fixar, renomear, apagar e busca.
   No celular, a mesma lista abre numa gaveta. O título sai da primeira mensagem, sem chamada de IA.
2. **Teclado.** No celular a tela ocupa a área visível (`useAreaVisivel`) e a caixa encosta no teclado.
3. **Ações.** Copiar nas mensagens da pessoa e do agente. Joinhas e responder de novo só na resposta. O voto fica em
   `chat_messages.meta` (`avaliacao`, `motivo_voto`); voto negativo pergunta o motivo em um toque.
4. **Time.** Cinco agentes no início. Escolher um troca as sugestões e manda `agente` no pedido, que vale só para
   consulta: criar e alterar registro continuam no roteamento normal.
5. **Etapas.** O servidor manda `event: etapa` com o passo real (quem assumiu, o que consultou, conferência).

## Dados

`chat_sessions.fixada_em` e `chat_sessions.ultima_mensagem_em` (gatilho em `chat_messages`). A RLS já é por dono.
Apagar a conversa apaga as mensagens; o que foi criado na Pilar fica.

## Arquivos

A pessoa anexa planilha, PDF ou imagem (botão, soltar ou colar). O chat lê com os leitores que o app já tem, diz o que
encontrou e oferece o que dá para fazer. Cada opção abre a tela do próprio app, já com o arquivo.

- Planilha: lida no navegador, sem IA. Vira clientes, fornecedores, lançamentos ou projetos, com os repetidos à parte.
- PDF e imagem: leitura de comprovante (`comprovante-ler`, usa créditos). Dá para lançar a despesa ou anexar a uma que
  já existe; se há despesa do mesmo valor, anexar vem primeiro. Proposta e contrato vão para o importador de projetos.
- O chat não guarda o arquivo: ele fica na memória da aba e só é salvo quando anexado a um lançamento. A conversa
  reaberta mostra o nome e pede o arquivo de novo.
- Só aparecem as opções que o acesso da pessoa permite.

## Formulários

A ficha do chat resume o que o agente preencheu e abre o formulário do app (`src/components/cadastro`, ADR 0055).
Campo novo entra no formulário e aparece nos dois lugares. O teste `preencher.test.ts` reprova se o agente devolver um
campo que o formulário não lê.

## Fora desta entrega

Guardar arquivo em um projeto (o app não tem onde). Categoria, centro de custo, marco e folha seguem com card próprio,
porque não têm formulário no app.
