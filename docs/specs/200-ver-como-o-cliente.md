# SPEC 200: ver como o cliente

**Status:** implementada (22/12/2026). **Origem:** protótipo, quadros `portais-*`.

## Problema

O escritório publicava no portal sem saber o que o cliente ia ver. Para conferir, criava um acesso
com o próprio e-mail ou pedia uma foto da tela ao cliente. Nos dois casos, a conta de teste ficava
esquecida e o "último acesso" do cliente deixava de dizer a verdade.

## O que muda

- "Ver como o cliente" na obra (Cliente e acessos), no cliente (Portal do cliente) e no menu do
  projeto. Abre as mesmas telas do portal, não uma imitação, já no projeto ou na obra de onde a
  pessoa saiu.
- Faixa preta fixa: "Você vê o que Fulano vê. Só leitura.", com "Sair", que volta para a tela de
  origem.
- Funciona mesmo que o cliente ainda não tenha acesso.
- Aprovar, pedir revisão, responder aditivo, mandar mensagem e trocar senha ficam desligados.

## Regras

- **Quem barra é o banco.** A prévia é uma sessão própria (`seguranca.portal_previas`), não a conta
  do cliente. Só as funções de leitura do portal chamam `portal_sessao_leitura`, que aceita as duas.
  As que gravam seguem em `portal_verify_session_readonly`, que não conhece a prévia. Uma função
  nova que grave recusa a prévia sem precisar lembrar dela.
- Dura 30 minutos. Vencida, volta ao app com aviso.
- Abre quem gerencia acessos do portal (dono, admin, coordenador) **e** vê o financeiro: o portal
  mostra parcelas e a conta da obra.
- Não conta como acesso do cliente, não marca mensagem como lida e não derruba a sessão dele.
- Cada abertura fica registrada: quem, qual cliente e quando. O token é guardado só em hash.
- App externo (OAuth) não abre prévia.

## Fora

- "Ver como" do Pilar Campo.
- Mostrar o registro de prévias numa tela.

## Testes

pgTAP `supabase/tests/ver_como_cliente.sql` (18); `useVerComoCliente.test.tsx`,
`ObraClienteTab.test.tsx` e `PortalAditivos.test.tsx`.
