import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

/** Aba Hoje (SPEC 179): o que resolver, a semana e o que a Pilar fez. */

const h = vi.hoisted(() => ({
  can: new Set<string>(),
  ocultos: false,
  pendencias: {} as Record<string, unknown>,
  aditivos: {} as Record<string, unknown>,
  historico: undefined as unknown,
  agenda: { conectado: true } as unknown,
  eventos: [] as unknown[],
  painel: undefined as unknown,
}));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ can: (f: string) => h.can.has(f) }) }));
vi.mock("@/contexts/ValoresOcultosContext", () => ({ useValoresOcultos: () => ({ ocultos: h.ocultos }) }));
vi.mock("@/hooks/useMoneyMask", () => ({ useMoneyMask: () => (v: number) => `R$ ${v}` }));
vi.mock("@/hooks/useAgentePendencias", () => ({ useAgentePendencias: () => h.pendencias }));
vi.mock("@/pages/inicio/hooks/usePainelGestao", () => ({ usePainelGestao: () => ({ data: h.painel }) }));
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
  h.painel = data;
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

const semDiarios = { ...DADOS_EXEMPLO, obras: { ...DADOS_EXEMPLO.obras, rdoPorObra: [] } };

describe("Hoje", () => {
  it("a linha inteira é o link: preparado abre na fila, urgente na origem e o que pode esperar fica fora", () => {
    h.aditivos = { data: [{ id: "a1", projeto_nome: "Vila Rica" }] };
    h.pendencias = {
      data: [
        pend("1", { acao_sugerida: "enviar_cobranca", area: "financeiro", dados: { valor: 500 } }),
        pend("2"),
        pend("3", { link: null, detalhe: null }),
        pend("4", { severidade: "low" }),
      ],
    };
    montar(semDiarios);
    const b = bloco("Para resolver");
    expect(b.getByRole("link", { name: /Aditivo de Vila Rica/ })).toHaveAttribute("href", "/agentes?aba=pendencias");
    expect(b.getByRole("link", { name: /Pendência 1.*R\$ 500/ })).toHaveAttribute("href", "/agentes?aba=pendencias");
    expect(b.getByRole("link", { name: /Pendência 2/ })).toHaveAttribute("href", "/obras");
    expect(b.getByRole("link", { name: /Pendência 3.*Nova hoje/ })).toHaveAttribute("href", "/agentes?aba=pendencias");
    expect(b.queryByText("Pendência 4")).not.toBeInTheDocument();
    expect(b.queryByRole("link", { name: /Revisar|Abrir/ })).not.toBeInTheDocument();
    expect(screen.getByText(/4 coisas esperam você/)).toBeInTheDocument();
  });

  it("o filtro por assunto mostra só o que é dele", async () => {
    h.pendencias = { data: [pend("1", { area: "financeiro" }), pend("2", { area: "prazos" })] };
    const user = montar(semDiarios);
    const b = bloco("Para resolver");
    await user.click(b.getByRole("button", { name: /Dinheiro/ }));
    expect(b.getAllByRole("listitem")).toHaveLength(1);
    expect(b.getByText("Pendência 1")).toBeInTheDocument();
  });

  it("fila longa mostra cinco e leva ao resto", () => {
    h.pendencias = { data: Array.from({ length: 8 }, (_, i) => pend(String(i))) };
    montar(semDiarios);
    expect(bloco("Para resolver").getAllByRole("listitem")).toHaveLength(5);
    expect(screen.getByRole("link", { name: "Ver os 8" })).toBeInTheDocument();
  });

  it("obra sem diário há mais de três dias entra na lista", () => {
    const rdo = DADOS_EXEMPLO.obras.rdoPorObra[0];
    montar({
      ...DADOS_EXEMPLO,
      obras: {
        ...DADOS_EXEMPLO.obras,
        rdoPorObra: [
          { ...rdo, obraId: "o1", obra: "Atrasada", diasSemRdo: 6 },
          { ...rdo, obraId: "o2", obra: "Em dia", diasSemRdo: 0 },
        ],
      },
    });
    const b = bloco("Para resolver");
    expect(b.getByRole("link", { name: /Atrasada.*Sem diário há 6 dias/ })).toHaveAttribute("href", "/obras/o1");
    expect(b.queryByText("Em dia")).not.toBeInTheDocument();
  });

  it("vazio diz que está vazio", () => {
    montar(semDiarios);
    expect(bloco("Para resolver").getByText("Nada esperando você agora.")).toBeInTheDocument();
  });

  it("erro na fila não vira fila vazia", async () => {
    const refetch = vi.fn();
    h.pendencias = { isError: true, refetch };
    const user = montar(semDiarios);
    expect(screen.queryByText("Nada esperando você agora.")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(refetch).toHaveBeenCalledOnce();
  });

  it("carregando não diz que está vazio", () => {
    h.pendencias = { isPending: true };
    montar(semDiarios);
    expect(screen.queryByText("Nada esperando você agora.")).not.toBeInTheDocument();
  });

  it("a semana junta agenda e entregas, com o atraso em hoje", async () => {
    const p = DADOS_EXEMPLO.projetos.prazos15Dias[0];
    const prazos15Dias = [-2, 1].map((dias) => ({ ...p, disciplinaId: `d${dias}`, disciplina: `D${dias}`, dias }));
    h.eventos = [
      { id: "1", titulo: "Reunião de hoje", inicio: agora(), dia_inteiro: false },
      { id: "2", titulo: "Outro dia", inicio: "2020-01-01T10:00:00Z", dia_inteiro: false },
    ];
    const user = montar({ ...semDiarios, projetos: { ...DADOS_EXEMPLO.projetos, prazos15Dias } });
    const s = bloco("Sua semana");
    expect(s.getByText("Reunião de hoje")).toBeInTheDocument();
    expect(s.getByText("há 2 dias")).toBeInTheDocument();
    expect(s.queryByText("Outro dia")).not.toBeInTheDocument();
    await user.click(s.getAllByRole("button")[1]);
    expect(s.getByText(/^D1,/)).toBeInTheDocument();
    expect(s.queryByText("Reunião de hoje")).not.toBeInTheDocument();
  });

  it("feito pela Pilar resume a semana e avisa falha", () => {
    h.historico = {
      pages: [[{ id: "h1", titulo: "Elétrica", evento: "pedido", falha: true, quando: agora(), link: null }]],
    };
    montar(semDiarios);
    expect(screen.getByRole("link", { name: /A Pilar fez 1 coisa esta semana.*1 falhou/ })).toHaveAttribute(
      "href",
      "/agentes?aba=historico"
    );
  });

  it("sem permissão e sem agenda não sobra bloco nem número", () => {
    h.can = new Set();
    h.agenda = { conectado: false };
    montar();
    expect(screen.queryAllByRole("region")).toHaveLength(0);
    expect(screen.queryByText("Recebido no mês")).not.toBeInTheDocument();
  });

  it("com valores ocultos o dinheiro do mês não aparece", () => {
    h.ocultos = true;
    montar();
    expect(screen.queryByText(/186\.000|174\.000/)).not.toBeInTheDocument();
    expect(screen.getByText("7 de 16")).toBeInTheDocument();
  });
});
