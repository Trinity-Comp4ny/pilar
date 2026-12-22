# SPEC 188: documentos com versões

Status: implementada (PR #1335). Protótipo: Arquivos com versões (V4, P0). Liga com a SPEC 186.

## Problema

A pasta mostra arquivos soltos. Ninguém sabe qual revisão vale, e o cliente pode abrir a errada.

## O que entra

- Aba **Documentos** no projeto: lista mestra com código, título, disciplina, última versão, situação e o
  que o cliente vê.
- Situações da versão: rascunho, em revisão, liberada, reprovada e substituída.
- Quem edita o projeto guarda a versão e envia para revisão. A coordenação é avisada.
- Só a coordenação libera ou reprova. Reprovar pede motivo. Quem enviou recebe o aviso.
- Liberar marca a anterior como substituída. O banco aceita uma única versão liberada por documento.
- A coordenação escolhe quais documentos aparecem no portal. O cliente vê só a versão liberada.
- O apontamento pode citar uma versão, e avisa quando ela já foi substituída.

## Regras

- Versão não se edita. Corrige-se com outra.
- Sem disciplina, a versão não entra em revisão.
- O arquivo fica na origem (Drive, Autodesk, OneDrive ou outro). A Pilar guarda o endereço `https`.
- Sem IA e sem custo de créditos.

## Limites conhecidos

- Quem troca o arquivo no mesmo endereço muda o que já foi liberado. A tela avisa para usar um endereço por
  versão.
- O cliente só abre o arquivo se a origem permitir o acesso dele.
- A Pilar não confere se o arquivo ainda existe na origem.

## Fora do escopo

Envio de arquivo para a Pilar, criação automática de versão a partir do Drive, comparação visual entre
revisões e exibição no aplicativo de campo.

## Testes

`supabase/tests/documentos_versoes.sql`, `documentos.test.ts`, `useDocumentos.test.tsx`,
`DocumentosTab.test.tsx`, `PortalDocumentos.test.tsx`.
