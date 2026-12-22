import { describe, expect, it } from "vitest";
import type { Evidencia } from "@/hooks/useConfirmacoes";
import { montarRascunho } from "./atualizacaoCliente";

const HOJE = "2026-12-22";
const disc = (id: string, nome: string, status: string, extra = {}) => ({
  id,
  nome,
  status,
  data_inicio: null,
  data_fim_real: null,
  ...extra,
});
const ev = (id: string, extra: Partial<Evidencia>): [string, Evidencia] => [
  id,
  { disciplina_id: id, confirmado_em: "2026-12-20T10:00:00Z", sem_confirmacao: false, ...extra } as Evidencia,
];

describe("montarRascunho", () => {
  it("junta as concluídas e escreve só o confirmado, com a previsão informada", () => {
    const r = montarRascunho(
      [
        disc("1", "Levantamento", "Concluído"),
        disc("2", "Arquitetônico", "Em Andamento", { data_fim_real: "2026-11-14" }),
        disc("3", "Estrutural", "Em Andamento"),
        disc("4", "Elétrico", "Em Andamento"),
        disc("5", "Hidráulico", "Pausada"),
        disc("6", "Paisagismo", "Não Iniciado", { data_inicio: "2027-01-05" }),
      ],
      new Map([
        ev("3", { resposta: "em_revisao", previsao: "2027-02-05" }),
        ev("5", { resposta: "bloqueada", previsao: "2027-03-01", observacao: "cliente não pagou" }),
      ]),
      HOJE
    );
    expect(r.texto).toBe(
      [
        "Concluídas: Levantamento e Arquitetônico.",
        "Estrutural: em revisão, previsão 05/02/2027.",
        "Elétrico: situação ainda não confirmada pela equipe.",
        "Hidráulico: em pausa no momento.",
        "Paisagismo: a iniciar em 05/01/2027.",
      ].join("\n")
    );
    expect(r).toMatchObject({ iniciadas: 5, confirmadas: 4, semConfirmacao: [{ id: "4", nome: "Elétrico" }] });
  });

  it("confirmação vencida, 'não sei' e início que já passou ficam sem confirmação", () => {
    const r = montarRascunho(
      [
        disc("1", "A", "Em Andamento"),
        disc("2", "B", "Em Andamento"),
        disc("3", "C", "Não Iniciado", { data_inicio: "2026-12-01" }),
      ],
      new Map([ev("1", { resposta: "em_andamento", sem_confirmacao: true }), ev("2", { resposta: "nao_sei" })]),
      HOJE
    );
    expect(r.confirmadas).toBe(0);
    expect(r.semConfirmacao).toHaveLength(3);
  });

  it("uma concluída no singular e a fazer sem data", () => {
    const r = montarRascunho(
      [disc("1", "A", "Concluído"), disc("2", "B", "Não Iniciado")],
      new Map([ev("2", { resposta: "a_fazer" })]),
      HOJE
    );
    expect(r.texto).toBe("Concluída: A.\nB: a iniciar.");
  });
});
