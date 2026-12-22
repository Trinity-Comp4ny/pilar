# SPEC 197: cadastros que nascem no campo e ficam num lugar só

**Status:** implementada (22/12/2026). **Origem:** protótipo, quadros `modais-campo-criavel` e `modais-cadastros`.

## Problema

Para lançar uma despesa com categoria nova, a pessoa abria "gerenciar", que abria outro modal por
cima, criava, fechava e voltava para escolher: 5 passos em 2 modais. O mesmo valia para centro de
custo. Fornecedor e cliente nem isso tinham: era preciso sair do lançamento. E ninguém sabia quantos
lançamentos usavam uma categoria antes de excluir.

## O que muda

1. **`CampoCriavel`** (`src/components/forms/CampoCriavel.tsx`): busca enquanto a pessoa digita, sem
   diferenciar acento, e oferece "Adicionar "X" como categoria de despesa" quando o nome não existe.
   Enter cria e já escolhe. Usado em categoria, centro de custo, fornecedor e cliente do lançamento,
   no cliente do projeto, no fornecedor da conta da obra e no link de cotação.
2. **Configurações > Cadastros**: categorias e centros de custo com o número de lançamentos, renomear,
   pausar centro, juntar e excluir. Nomes parecidos (acento, plural, pontuação) são acusados; quem
   decide juntar é a pessoa.
3. **Excluir em uso pergunta para onde vão os lançamentos.** Dá para deixar sem classificação, mas é
   uma escolha, não um efeito colateral.
4. Saem os dois modais "gerenciar" do lançamento.

## Regras

- Criar segue a permissão da área: financeiro para categoria, centro e fornecedor; clientes para
  cliente. Sem permissão o campo só busca.
- `juntar_cadastro_financeiro` roda numa transação, com as permissões de quem chama (RLS), só entre
  cadastros do mesmo tipo e da mesma empresa. Lançamento rateado entre os dois centros fica com uma
  linha só, com a soma das partes.
- Juntar não se desfaz; o diálogo diz isso e mostra quantos lançamentos mudam.
- No link de cotação, o fornecedor novo só é cadastrado quando o link é gerado.

## Fora

- Disciplinas, etapas do funil e etapas de projeto continuam onde já são editadas (fluxos e quadros).
- Lançamento na lixeira guarda a categoria antiga; se for restaurado, volta sem categoria visível.

## Testes

pgTAP `supabase/tests/cadastros_financeiros.sql` (16); `CampoCriavel`, `useCadastroRapido`,
`cadastrosParecidos` e `CadastrosPanel`.
