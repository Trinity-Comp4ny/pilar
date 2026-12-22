import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

/** Aba Hoje (SPEC 179): decisões, entregas, obras, agenda e o que a Pilar fez. */

const h = vi.hoisted(() => ({
  can: new Set<string>(),
  ocultos: false,
  pendencias: {} as Record<string, unknown>,
  aditivos: {} as Record<string, unknown>,
  historico: undefined as unknown,
  agenda: { conectado: true } as unknown,
  eventos: [] as unknown[],
}));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ can: (f: string) => h.can.has(f) }) }));
vi.mock("@/contexts/ValoresOcultosContext", () => ({ useValoresOcultos: () => ({ ocultos: h.ocultos }) }));
vi.mock("@/hooks/useMoneyMask", () => ({ useMoneyMask: () => (v: number) => `R$ ${v}` }));
vi.mock("@/hooks/useAgentePendencias", () => ({ useAgentePendencias: () => h.pendencias }));
vi.mock("@/hooks/useEscopos", () => ({ usePendenciasAgentes: () => h.aditivos }));
vi.mock("@/hooks/useAgentesServicos", () => ({ useAgentesHistorico: () => ({ data: h.historico }) }));
vi.mock("@/hooks/useGoogleAgenda", () => ({
  useStatusAgenda: () => ({ data: h.agenda }),
  useEventosAgenda: () => ({ data: h.eventos }),
}));
vi.mock("@/components/confirmacao/ParaResponder", () => ({ ParaResponder: () => null }));

import { DADOS_EXEMPLO } from "@/pages/inicio/painel/exemplo";
import { FaixaIndicadores } from "./FaixaIndicadores";
import { Hoje } from "./Hoje";

const agora = () => new Date().toISOString();
const pend = (id: string, extra: object = {}) => ({
  id,
  titulo: `Pendência ${id}`,
  detalhe: "Detalhe",
  severidade: "high",
  area: "obra",
  acao_sugerida: null,
  link: "/obras",
  dados: {},
  primeira_deteccao: agora(),
  ...extra,
});

const montar = (data = DADOS_EXEMPLO) => {
  render(
    <MemoryRouter>
      <FaixaIndicadores data={data} />
      <Hoje data={data} />
    </MemoryRouter>
  );
  return userEvent.setup();
};
const bloco = (nome: string) => within(screen.getByRole("region", { name: nome }));

beforeEach(() => {
  h.can = new Set(["ai_chat", "obras", "projetos", "propostas", "financeiro"]);
  h.ocultos = false;
  h.pendencias = { data: [], refetch: vi.fn() };
  h.aditivos = { data: [], refetch: vi.fn() };
  h.historico = undefined;
  h.agenda = { conectado: true };
  h.eventos = [];
});

describe("Hoje", () => {
  it("preparado abre na fila e urgente abre na tela de origem; o que pode esperar fica fora", () => {
    h.aditivos = { data: [{ id: "a1", projeto_nome: "Vila Rica" }] };
    h.pendencias = {
      data: [
        pend("1", { acao_sugerida: "enviar_cobranca", dados: { valor: 500 } }),
        pend("2"),
        pend("3", { link: null }),
        pend("4", { severidade: "low" }),
      ],
    };
    montar();
    const b = bloco("Pede sua decisão");
    expect(b.getByRole("link", { name: "Revisar: Aditivo preparado para Vila Rica" })).toBeInTheDocument();
    expect(b.getByRole("link", { name: "Revisar: Pendência 1" })).toHaveAttribute("href", "/agentes?aba=pendencias");
    expect(b.getAllByText("R$ 500").length).toBeGreaterThan(0);
    expect(b.getByRole("link", { name: "Abrir: Pendência 2" })).toHaveAttribute("href", "/obras");
    expect(b.getByRole("link", { name: "Abrir: Pendência 3" })).toHaveAttribute("href", "/agentes?aba=pendencias");
    expect(b.queryByText("Pendência 4")).not.toBeInTheDocument();
  });

  it("fila longa mostra seis e leva ao resto", () => {
    h.pendencias = { data: Array.from({ length: 8 }, (_, i) => pend(String(i))) };
    montar();
    expect(bloco("Pede sua decisão").getAllByRole("listitem")).toHaveLength(6);
    expect(screen.getByRole("link", { name: "Ver as 8" })).toBeInTheDocument();
  });

  it("vazio, carregando e erro têm cada um a sua resposta", async () => {
    montar();
    expect(screen.getByText("Nada esperando você agora.")).toBeInTheDocument();
  });

  it("erro na fila não vira fila vazia", async () => {
    const refetch = vi.fn();
    h.pendencias = { isError: true, refetch };
    const user = montar();
    expect(screen.queryByText("Nada esperando você agora.")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(refetch).toHaveBeenCalledOnce();
  });

  it("carregando não diz que está vazio", () => {
    h.pendencias = { isPending: true };
    montar();
    expect(screen.queryByText("Nada esperando você agora.")).not.toBeInTheDocument();
  });

  it("entregas e obras dizem o prazo e o último diário por extenso", () => {
    const p = DADOS_EXEMPLO.projetos.prazos15Dias[0];
    const prazos15Dias = [-1, 0, 1].map((dias) => ({ ...p, disciplinaId: `d${dias}`, dias, responsavel: null }));
    const rdo = DADOS_EXEMPLO.obras.rdoPorObra;
    montar({
      ...DADOS_EXEMPLO,
      projetos: { ...DADOS_EXEMPLO.projetos, prazos15Dias },
      obras: { ...DADOS_EXEMPLO.obras, rdoPorObra: [rdo[0], rdo[1], { ...rdo[2], diasSemRdo: 0 }] },
    });
    const e = bloco("Próximas entregas");
    for (const t of ["venceu há 1 dia", "hoje", "amanhã"]) expect(e.getByText(t)).toBeInTheDocument();
    const o = bloco("Obras em execução");
    for (const t of ["sem diário", "diário há 6 dias", "diário hoje", "85%"])
      expect(o.getByText(t)).toBeInTheDocument();
  });

  it("agenda mostra só o dia de hoje e some sem conta conectada", () => {
    h.eventos = [
      { id: "1", titulo: "Reunião de hoje", inicio: agora(), dia_inteiro: false },
      { id: "2", titulo: "Outro dia", inicio: "2020-01-01T10:00:00Z", dia_inteiro: false },
      { id: "3", titulo: "Feriado antigo", inicio: "2020-01-01", dia_inteiro: true },
    ];
    montar();
    expect(screen.getByText("Reunião de hoje")).toBeInTheDocument();
    expect(screen.queryByText("Outro dia")).not.toBeInTheDocument();
    expect(screen.queryByText("Feriado antigo")).not.toBeInTheDocument();
  });

  it("feito pela Pilar lista o histórico com falha visível", () => {
    h.historico = {
      pages: [[{ id: "h1", titulo: "Elétrica", evento: "pedido", falha: true, quando: agora(), link: null }]],
    };
    montar();
    expect(bloco("Feito pela Pilar").getByRole("link", { name: /Elétrica/ })).toHaveAttribute(
      "href",
      "/agentes?aba=historico"
    );
  });

  it("módulo sem permissão não aparece, nem o número dele", () => {
    h.can = new Set(["projetos"]);
    h.agenda = { conectado: false };
    montar({ ...DADOS_EXEMPLO, projetos: { ...DADOS_EXEMPLO.projetos, prazos15Dias: [] } });
    expect(screen.getAllByRole("region")).toHaveLength(1);
    expect(screen.getByText("Nenhuma disciplina vence nos próximos 15 dias.")).toBeInTheDocument();
    expect(screen.queryByText("Recebido no mês")).not.toBeInTheDocument();
    expect(screen.queryByText("Obras em andamento")).not.toBeInTheDocument();
  });

  it("com valores ocultos o dinheiro do mês não aparece", () => {
    h.ocultos = true;
    montar();
    expect(screen.queryByText(/186\.000|174\.000/)).not.toBeInTheDocument();
    expect(screen.getByText("7 de 16")).toBeInTheDocument();
  });
});
