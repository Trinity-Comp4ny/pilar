# SPEC 220: Obra por cômodo

**Data:** 2026-12-29
**Status:** Implementada
**Módulo:** Obras (aba Projeto)

## Problema

A planta lida já abre na obra, mas não diz o que falta em cada ambiente. Para saber como está a cozinha, alguém liga para
o mestre.

## Requisitos

1. Na aba Projeto, tocar num ambiente mostra as cinco etapas: alvenaria, instalações, contrapiso, revestimento e pintura.
2. Cada etapa fica em a fazer, em execução, pronta ou não se aplica. Só quem edita a obra muda; os outros leem.
3. A planta pinta cada ambiente conforme o avanço e escreve o percentual, ou "Pronto". Um botão volta para uso e área.
4. Abaixo da planta, a lista dos ambientes do pavimento com o avanço de cada um e quantos já estão prontos.
5. Planta lida de novo mantém o que foi marcado. Marcação que não encontra lugar na planta nova é listada, não some.

## Decisões

- **Conta:** etapa pronta vale 1, em execução vale metade, e a que não se aplica sai da conta. Todas as etapas pesam igual.
- **Sem marcação não é 0%.** Ambiente que ninguém marcou aparece como "Sem marcação".
- **As etapas são fixas** e as mesmas do requisito 5 da SPEC 174. Lista por empresa só se alguém pedir.
- **Não mexe no avanço físico da obra**, que continua saindo das tarefas. São duas leituras: por serviço e por lugar.
- **Fica fora:** gasto por ambiente (DECISOES 2026-08-26, orçamento não é por ambiente), fotos por ambiente, registro
  pelo diário e o cliente ver o andamento.

## Dados

- `obra_ambiente_etapa`: uma linha por ambiente e etapa, presa a `obra_planta_ambiente`, que já guarda a identidade do
  ambiente entre leituras. RLS por empresa e módulo Obras. Quem marcou e quando saem do banco. Entra na exportação.
- `rpc_obra_ambiente_marcar`: acha o ambiente (mesmo pavimento e nome lido, a menos de 1,5 m) ou guarda, e grava a etapa.
  Roda com as permissões de quem chama.

## Testes

`supabase/tests/obra_por_comodo.sql`, `obras/lib/avancoPorAmbiente.test.ts` e
`obras/components/AvancoDoAmbiente.test.tsx`.
