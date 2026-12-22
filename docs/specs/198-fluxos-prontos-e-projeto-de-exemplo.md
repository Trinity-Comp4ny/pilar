# SPEC 198: Fluxos prontos, projeto de exemplo, logo e foto no onboarding

**Data:** 2026-12-22
**Status:** Em implementação
**Módulo:** cadastro, Projetos, Obras

Fase 2 da [SPEC 194](./194-onboarding-que-monta-o-aplicativo.md).

## Problema

O primeiro fluxo nascia só com nomes, quem faz obra não ganhava nada pronto, o projeto de exemplo vinha vazio e a
marca do escritório só entrava depois, em Configurações.

## Requisitos

1. **Fluxo de projeto com conteúdo.** Cada disciplina (ou etapa, no sob medida) vem com tarefas e duração em dias
   úteis. Fonte: `src/lib/onboarding/fluxosProntos.ts`.
2. **Pergunta nova: "Que obra vocês fazem?"** Só para quem executa obra. Cada opção (construção do zero, reforma,
   interiores e lojas) vira um cronograma pronto em `fluxos_obra`, em dias corridos. Só cria se a empresa não tiver nenhum.
3. **Projeto de exemplo em andamento,** montado com o fluxo do próprio escritório: primeira etapa pronta, segunda no
   começo. Sem valor e sem cliente. Nunca nasce atrasado.
4. O exemplo só existe com Projetos no menu e se a empresa não tiver projeto. Preenche o vazio que o cadastro
   self-serve cria, em vez de criar outro.
5. "Olhar antes de cadastrar" abre o projeto de exemplo.
6. O exemplo tem um aviso no topo com "Excluir exemplo". Nada é apagado sozinho.
7. O exemplo não vira notificação, pendência nem número do resumo da semana (migration `20261271000000`). Vale enquanto
   ele se chama "Projeto de exemplo": quem renomeia está usando de verdade.
8. **Escritório:** logo e e-mail na etapa "Confirme seu escritório". O logo sai no topo dos PDFs; o e-mail recebe a
   resposta do cliente e é exigido para enviar proposta por e-mail.
9. **Foto de perfil** na etapa de acesso, para dono e convidado.
10. Logo, foto, e-mail e exemplo são opcionais: faltar ou falhar não impede a entrada.
11. Logo em SVG ou WebP vira PNG no envio (o PDF só aceita PNG e JPG), e o PDF não estica mais logo larga.

## Fora do escopo

- Telefone e cidade: nada no aplicativo usa esses campos hoje, então não viram pergunta (regra da SPEC 194). Seguem em
  Configurações, e a cidade continua vindo da Receita pelo CNPJ.
- Obra de exemplo: `obras` não tem a marca de exemplo e contaria no limite do teste.

## A validar

As durações e tarefas são estimativas iniciais para trabalho pequeno a médio. O dono revisa.

## Testes

`exemplo.test.ts` (todos os dias do ano), `criarExemplo.test.ts`, `CompanySetup.test.tsx`, `ProfileSetup.test.tsx` e
`supabase/tests/projeto_de_exemplo_sem_aviso.sql`.
