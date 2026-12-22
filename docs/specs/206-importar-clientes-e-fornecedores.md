# SPEC 206: importar clientes e fornecedores por planilha

**Status:** implementada (22/12/2026). **Origem:** protótipo, quadros `f2-setup` e `modais-cadastros`.

## Problema

Quem chega já tem a lista de clientes e fornecedores numa planilha e precisava digitar um por um.

## O que muda

- "Importar planilha" em Clientes e em Fornecedores aceita .xlsx, .xls e .csv.
- Só o nome é obrigatório. As outras colunas são achadas pelo título, em qualquer ordem.
- Antes de gravar, a tela mostra quem entra, quantos já existem e o que não confere.

## Regras

- Já cadastrado não entra e não muda. Quem diz se é o mesmo é o CPF ou CNPJ; sem documento, é o nome.
- Documento ou e-mail que não confere não barra a linha: ela entra sem o dado, com aviso.
- Ou entra tudo, ou não entra nada. Até 1.000 nomes novos por vez.
- Vale a mesma permissão de criar pela tela. Não há IA nem migration.
- O arquivo é lido no navegador e não é enviado nem guardado.

## Fora

- Atualizar cadastro existente, importar projetos e desfazer em bloco.

## Testes

`importarContatos.test.ts`, `planilha.test.ts` e `ImportarContatosDialog.test.tsx`.
