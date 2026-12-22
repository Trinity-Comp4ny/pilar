import { describe, expect, it } from "vitest";
import type { Evidencia } from "@/hooks/useConfirmacoes";
import { formatDateLocal } from "@/lib/businessDays";
import type { DisciplinaResponsavel, Projeto } from "@/types/projetos";
import { disciplinaAtual, resumirEvidencias, situacaoDoProjeto, semFonteVinculada } from "./situacaoProjeto";

const em = (dias: number) => {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  return formatDateLocal(d);
};
const projeto = (p: Partial<Projeto>) => ({ status: "Em andamento", ...p }) as Projeto;
const texto = (p: Partial<Projeto>, sem = 0) =>
  situacaoDoProjeto(projeto(p), sem ? { arquivo: null, semConfirmacao: sem, comFonte: true } : undefined).texto;

describe("situação do projeto", () => {
  it("atraso vem antes da falta de confirmação", () => {
    expect(texto({ data_previsao: em(-3) }, 1)).toBe("3 dias de atraso");
    expect(texto({ data_previsao: em(-1) })).toBe("1 dia de atraso");
    expect(texto({ data_previsao: em(60) }, 1)).toBe("Sem confirmação");
  });

  it("encerrado, sem prazo e no prazo", () => {
    expect(texto({ status: "Cancelado" }, 1)).toBe("Cancelado");
    expect(texto({ status: "Concluído" })).toBe("Concluído");
    expect(texto({ status: "Concluído", data_previsao: em(0), data_final: em(-1) })).toBe("Concluído");
    expect(texto({ status: "Concluído", data_previsao: em(-5), data_final: em(-1) })).toBe("Concluído com atraso");
    expect(texto({})).toBe("Sem prazo");
    expect(texto({ data_previsao: em(60) })).toBe("No prazo");
    expect(texto({ data_previsao: em(2) })).toBe("Vence em 2 dias");
  });
});

describe("disciplina da vez", () => {
  const d = (disciplina: string, status: string, data_previsao?: string, data_final?: string) =>
    ({ disciplina, status, data_previsao, data_final }) as DisciplinaResponsavel;

  it("quem já começou vem antes da parada, e o prazo desempata", () => {
    expect(
      disciplinaAtual([
        d("Parada", "Não Iniciado", "2026-01-01"),
        d("Longe", "Em Andamento", "2027-05-01"),
        d("Sem prazo", "Em Andamento"),
        d("Perto", "Em Andamento", "2027-01-01"),
        d("Feita", "Concluído", "2025-01-01"),
      ])?.disciplina
    ).toBe("Perto");
  });

  it("tudo entregue ou lista vazia não tem disciplina da vez", () => {
    expect(disciplinaAtual([d("Feita", "Em Andamento", undefined, "2026-01-01")])).toBeNull();
    expect(disciplinaAtual(undefined)).toBeNull();
  });
});

describe("resumo das evidências", () => {
  it("guarda a mudança de arquivo mais nova e soma o que falta confirmar", () => {
    const e = (disciplina_id: string, x: Partial<Evidencia>) =>
      [disciplina_id, { disciplina_id, projeto_id: "p1", ...x } as Evidencia] as const;
    const r = resumirEvidencias(
      new Map([
        e("d1", { arquivo_em: "2026-12-10", fonte: "drive", sem_confirmacao: true }),
        e("d2", { arquivo_em: "2026-12-18", fonte: "drive" }),
        e("d3", { sem_confirmacao: true }),
      ])
    ).get("p1");
    expect(r?.arquivo?.disciplina_id).toBe("d2");
    expect(r).toMatchObject({ semConfirmacao: 2, comFonte: true });
    expect(resumirEvidencias(undefined).size).toBe(0);
  });
});

describe("fonte vinculada", () => {
  it("sem fonte só quando há disciplina aberta e nenhuma pasta ligada", () => {
    expect(semFonteVinculada({ arquivo: null, semConfirmacao: 0, comFonte: false })).toBe(true);
    expect(semFonteVinculada({ arquivo: null, semConfirmacao: 0, comFonte: true })).toBe(false);
    expect(semFonteVinculada(undefined)).toBe(false);
  });
});
