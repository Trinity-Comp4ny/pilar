import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Completar o cadastro pela conversa: só campos da lista, só onde continua vazio, uma linha que
// falha não derruba as outras, e número inválido não salva.

const h = vi.hoisted(() => ({
  chamadas: [] as { tabela: string; patch: unknown; id: string; filtro: unknown[] }[],
  recusar: [] as string[],
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (tabela: string) => ({
      update: (patch: unknown) => ({
        eq: (_c: string, id: string) => {
          const fim = (...filtro: unknown[]) => ({
            select: async () => {
              h.chamadas.push({ tabela, patch, id, filtro });
              return { data: h.recusar.includes(id) ? [] : [{ id }], error: null };
            },
          });
          return { is: fim, or: fim };
        },
      }),
    }),
  },
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/lib/analytics", () => ({ analytics: { track: vi.fn() } }));

import { CompletarCadastro } from "./CompletarCadastro";
import { type Completar, lerNumero, preencher, semPreenchidos } from "./completar";
import { sugestoes } from "./sugestoes";

const AREA: Completar = {
  fonte: "projetos",
  campo: "area_m2",
  rotulo: "área",
  quantidade: 2,
  registros: [
    { id: "p1", nome: "Loja Centro" },
    { id: "p2", nome: "Clínica Sul" },
  ],
};
const cache = () => new QueryClient();

beforeEach(() => {
  vi.clearAllMocks();
  h.chamadas = [];
  h.recusar = [];
});

describe("lerNumero", () => {
  it("lê número brasileiro e recusa o resto", () => {
    expect(["1.234,5", "250.5", "1.234", "80"].map(lerNumero)).toEqual([1234.5, 250.5, 1234, 80]);
    expect(["", "0", "-5", "abc", "12m"].map(lerNumero)).toEqual([null, null, null, null, null]);
  });
});

describe("preencher", () => {
  it("grava só onde continua vazio", async () => {
    await preencher(AREA, { p1: 80 }, cache());
    expect(h.chamadas).toEqual([
      { tabela: "projetos", patch: { area_m2: 80 }, id: "p1", filtro: ["area_m2.is.null,area_m2.eq.0"] },
    ]);
    await preencher({ ...AREA, campo: "data_conclusao" }, { p1: "2026-05-01" }, cache());
    expect(h.chamadas[1]).toMatchObject({ patch: { data_final: "2026-05-01" }, filtro: ["data_final", null] });
  });

  it("campo fora da lista não grava", async () => {
    await expect(preencher({ ...AREA, campo: "status" }, { p1: "x" }, cache())).rejects.toThrow();
    expect(h.chamadas).toEqual([]);
  });
});

describe("semPreenchidos", () => {
  it("tira só os registros feitos, no campo certo", () => {
    const outro = { ...AREA, campo: "data_inicio" };
    const [a, b] = semPreenchidos([AREA, outro], AREA, ["p1"]);
    expect([a.quantidade, a.registros.map((r) => r.id)]).toEqual([1, ["p2"]]);
    expect(b).toEqual(outro);
  });
});

describe("CompletarCadastro", () => {
  const montar = (props = {}) => {
    const onPreenchidos = vi.fn();
    render(
      <QueryClientProvider client={cache()}>
        <CompletarCadastro
          itens={[AREA]}
          onPreenchidos={onPreenchidos}
          onRefazer={vi.fn()}
          preencheu={false}
          ocupado={false}
          {...props}
        />
      </QueryClientProvider>
    );
    return onPreenchidos;
  };

  it("salva os preenchidos e avisa da linha que não pôde alterar", async () => {
    const user = userEvent.setup();
    h.recusar = ["p2"];
    const onPreenchidos = montar();
    await user.click(screen.getByRole("button", { name: "Preencher área de 2 projetos" }));
    await user.type(screen.getByLabelText("Loja Centro"), "250,5");
    await user.type(screen.getByLabelText("Clínica Sul"), "80");
    await user.click(screen.getByRole("button", { name: "Salvar 2 projetos" }));
    await waitFor(() => expect(onPreenchidos).toHaveBeenCalledWith(AREA, ["p1"]));
    expect(toast.success).toHaveBeenCalledWith("1 projeto com área");
    expect(toast.error).toHaveBeenCalledWith("1 projeto sem alteração", expect.anything());
  });

  it("número inválido bloqueia o salvar e explica", async () => {
    const user = userEvent.setup();
    montar();
    await user.click(screen.getByRole("button", { name: "Preencher área de 2 projetos" }));
    await user.type(screen.getByLabelText("Loja Centro"), "abc");
    expect(screen.getByRole("alert")).toHaveTextContent("maior que zero");
    expect(screen.getByRole("button", { name: "Salvar" })).toBeDisabled();
  });
});

describe("sugestoes", () => {
  it("mais grave primeiro, junta tipos parecidos e completa com perguntas gerais", () => {
    const s = sugestoes([
      { tipo: "lead_previsao_vencida", severidade: "low" },
      { tipo: "recebimento_atrasado", severidade: "critical" },
      { tipo: "cobranca_pronta", severidade: "high" },
    ]);
    expect(s.map((x) => x.texto)).toEqual([
      "2 recebimentos atrasados",
      "1 lead com previsão vencida",
      "Quantos projetos e m² concluímos este ano?",
    ]);
  });
});
