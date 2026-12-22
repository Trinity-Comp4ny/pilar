import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ObraTarefa } from "@/pages/obras/hooks/useObraTarefas";
import { CronogramaSemanas } from "./CronogramaSemanas";

const tarefa = (titulo: string, prazo: string | null, status = "pendente") =>
  ({ id: titulo, titulo, prazo, status, obra_frente_id: null }) as unknown as ObraTarefa;

describe("CronogramaSemanas", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-22T12:00:00"));
  });
  afterEach(() => vi.useRealTimers());

  it("separa o atrasado e conta o que ficou de fora", () => {
    render(
      <CronogramaSemanas
        fases={[]}
        soltas={[
          tarefa("Cobrar box", "2026-12-18"),
          tarefa("Piso", "2026-12-23"),
          tarefa("Demolir", "2026-12-01", "concluida"),
          tarefa("Rejunte", null),
        ]}
        onIrParaLista={vi.fn()}
      />
    );
    expect(within(screen.getByRole("region", { name: "Atrasado" })).getByText("Cobrar box")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Esta semana" })).getByText("23/12")).toBeInTheDocument();
    expect(screen.getByText("1 concluído antes desta semana · 1 sem data")).toBeInTheDocument();
  });

  it("sem data nenhuma, leva para a lista", () => {
    const ir = vi.fn();
    render(<CronogramaSemanas fases={[]} soltas={[tarefa("Rejunte", null)]} onIrParaLista={ir} />);
    expect(screen.getByText("Nenhum item tem data ainda")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ir para a lista" }));
    expect(ir).toHaveBeenCalled();
  });

  it("tudo concluído não parece cronograma vazio", () => {
    render(
      <CronogramaSemanas fases={[]} soltas={[tarefa("Demolir", "2026-12-01", "concluida")]} onIrParaLista={vi.fn()} />
    );
    expect(screen.getByText("Nada pela frente")).toBeInTheDocument();
  });
});
