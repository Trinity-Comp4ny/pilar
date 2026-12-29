# SPEC 221: Passaporte da obra

**Data:** 2026-12-29
**Status:** Implementada (PDF). O passaporte no portal do cliente é a [SPEC 222](./222-passaporte-no-portal.md).
**Módulo:** Obras (aba Relatórios, rota `/obras/:id/passaporte`)

## Problema

Anos depois da entrega, o dono liga para saber onde passa o cano, qual era a tinta ou quem responde pela bancada. A
resposta está espalhada em conversas, notas e na memória do mestre.

## Requisitos

1. Na aba Relatórios da obra, "Abrir passaporte" leva à tela de montagem. Dá para preencher aos poucos, durante a obra.
2. O escritório cria os ambientes à mão ou traz os da planta lida. Trazer de novo só acrescenta os que faltam.
3. Em cada ambiente: fotos escolhidas do diário, materiais, garantias, manutenção e observações.
4. Para a obra toda: foto da capa, quem fez cada serviço, garantias e manutenção gerais. "Trazer das etapas" copia os
   fornecedores ligados às etapas do cronograma.
5. O PDF sai com capa, uma página por ambiente, garantias e manutenção juntas, a última planta lida, os ambientes sem
   registro e o que o documento é e não é.
6. Quem só vê a obra baixa o PDF, mas não muda nada.

## Decisões

- **Só entra o que alguém escolheu.** Nenhuma foto vai sozinha. O texto do registro do diário não vai: é anotação interna.
  Preço não tem campo.
- **Lacuna aparece.** Ambiente sem nada vai para "Sem registro", e campo vazio de tabela sai como "Não informado".
- **Não é laudo nem certificado.** O documento diz isso, e que a garantia é de quem fez ou fabricou.
- **Foto técnica sai inteira**, sem corte. Só a da capa é recortada.
- **Foto que não abre interrompe o PDF.** Documento de entrega não sai incompleto sem avisar.
- **O ambiente é do passaporte**, e não `obra_planta_ambiente`: obra sem planta também tem passaporte.
- **O PDF é feito no aparelho** e a Pilar não guarda o arquivo.
- **Fica fora:** fotos anexadas direto no RDO (só as dos registros do diário), reordenar pela tela, assinatura e o portal.

## Dados

- `obra_passaporte_ambiente`, `obra_passaporte_item` (material, garantia, manutenção ou equipe) e `obra_passaporte_foto`.
  Sem ambiente, vale para a obra toda; a foto sem ambiente é a capa, uma por obra.
- RLS por empresa e módulo Obras; escrever exige editar obras. O banco recusa ambiente de outra obra e foto que não seja
  de um registro da própria obra. As três entram na exportação de dados.
- Apagar o registro do diário tira a foto do passaporte, e o aviso de exclusão diz isso.

## Testes

`supabase/tests/passaporte_da_obra.sql`, `src/lib/passaporte/*.test.ts` e `src/pages/obras/passaporte/*.test.tsx`.
