# SPEC 222: Passaporte da obra no portal do cliente

**Data:** 2026-12-29
**Status:** Implementada
**Módulo:** Portal do cliente (aba Passaporte da obra) e Obras (tela do passaporte)

## Problema

O PDF do passaporte (SPEC 221) se perde na conversa ou no computador do cliente. Quando ele precisa saber onde passa o
cano, volta a ligar para o escritório.

## Requisitos

1. Na tela do passaporte, "Enviar ao cliente" publica a versão daquele momento no portal.
2. O cliente vê a aba Passaporte na obra só depois do envio: ambientes com fotos, materiais e garantias, mais o mesmo PDF.
3. O que o escritório muda depois não chega ao cliente até "Enviar de novo". A tela avisa que há mudança.
4. O escritório vê se o cliente já abriu aquela versão, quem e quando. A prévia do escritório não conta.
5. "Tirar do portal" esconde o passaporte do cliente e não apaga o que foi preenchido.
6. Só vale para obra por administração visível no portal. Nas outras, a tela explica e o caminho é o PDF.

## Decisões

- **O cliente lê uma cópia.** Rascunho de escritório não aparece para o dono da obra no meio da digitação.
- **Uma versão por obra.** Enviar de novo troca a anterior e zera o "aberta por".
- **A planta fica só no PDF.** Na tela do celular ela não ajuda a achar o ambiente. Vai sem estrutura, elétrica e
  hidráulica, com os nomes que o escritório deu.
- **Foto apagada do diário some da cópia.** Quem apagou o registro não espera que o cliente continue vendo.
- **Fica fora:** e-mail avisando o cliente e obra a preço fechado, que o portal ainda não mostra.

## Dados

- `obra_passaporte_envio`: uma linha por obra, com o conteúdo, a planta, quem enviou e quem abriu. A empresa só lê;
  gravar é pelas RPCs. Entra na exportação de dados.
- Escritório: `obra_passaporte_enviar`, `obra_passaporte_retirar` (exigem editar o portal do cliente) e
  `obra_passaporte_situacao`.
- Cliente: `portal_passaporte_obra` e `portal_passaporte_visto`. Conferem o token e repetem o portão da obra: do cliente,
  da empresa, por administração e visível no portal.
- As fotos saem da edge `portal-obra-fotos`, com endereço que vale 5 minutos, só para as fotos da cópia.

## Testes

`supabase/tests/passaporte_no_portal.sql`, `src/pages/cliente/PassaportePortal.test.tsx`,
`src/pages/obras/passaporte/EnvioAoCliente.test.tsx` e `supabase/functions/portal-obra-fotos/entrada.test.ts`.
