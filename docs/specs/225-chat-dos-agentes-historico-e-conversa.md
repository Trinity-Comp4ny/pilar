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

## Fora desta entrega

Arquivos no chat e formulários compartilhados com o app.
