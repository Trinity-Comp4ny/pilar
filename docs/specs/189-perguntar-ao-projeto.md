# SPEC 189: perguntar ao projeto

Status: implementada (PR #1335). Protótipo: Perguntar ao projeto (V4, P1). Depende das SPECs 186, 187 e 188.

## Problema

Saber o que foi decidido exige abrir atas, apontamentos e lista de documentos um por um.

## O que entra

- Na aba Documentos, **Perguntar ao projeto** abre um painel com a pergunta e três exemplos.
- A função `projeto-perguntar` lê atas, versões de documentos, apontamentos com comentários, escopo e
  disciplinas, e responde só com isso.
- Cada resposta traz o trecho literal de cada fonte, com data e link para a aba.
- Sem trecho que exista mesmo na fonte citada, a resposta é descartada e a tela diz que não há registro.
- Versão substituída ou reprovada só entra quando a pessoa pede, e aparece como obsoleta.

## Regras de segurança

- Tudo é lido com o token de quem pergunta. A RLS separa as empresas. Valor em dinheiro não é enviado à IA.
- Fontes e pergunta são dado, nunca instrução.
- Pergunta, resposta e trechos não ficam guardados. O registro de uso guarda o projeto e as contagens.
- Gasta créditos de IA, com o mesmo limite das outras leituras. Projeto sem nenhum registro não gasta.

## Limites conhecidos

- **Não lê o conteúdo dos arquivos** (PDF, DWG, contrato). A tela diz isso.
- Em projeto com muito texto, a IA lê os registros mais próximos da pergunta por palavra em comum, até
  90 mil caracteres. A tela mostra quantos foram lidos.
- O trecho existe na fonte, mas a pessoa ainda precisa conferir a interpretação.

## Fora do escopo

Indexar PDFs, busca por significado, histórico de perguntas e parecer técnico.

## Testes

`supabase/functions/projeto-perguntar/perguntar.test.ts` e `PerguntarAoProjeto.test.tsx`. A qualidade das
respostas com o modelo real ainda não tem avaliação automática.
