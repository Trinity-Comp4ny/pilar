import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { CustosIa } from "./custos";
import type { Receita, SaudeEmpresa } from "./time/api";

// Painel do Ultra (SPEC 223): quem entra na lista de risco e com que frase, a mensagem do
// WhatsApp, o mês sem registro (nunca zero inventado), o funil e os avisos que sobram.

const h = vi.hoisted(() => ({
  receita: undefined as unknown,
  saude: undefined as unknown,
  erro: null as Error | null,
  refetch: vi.fn(),
  useReceita: vi.fn(),
  custos: undefined as unknown,
  incidentes: undefined as unknown,
  atendimentos: undefined as number | undefined,
  nome: "Matheus" as string | null,
  ocultos: false,
}));
vi.mock("./time/hooks", () => ({
  useReceita: (dias: number, op: unknown) => {
    h.useReceita(dias, op);
    return { data: h.receita, error: h.erro, refetch: h.refetch };
  },
  useSaudeEmpresas: () => ({ data: h.saude, error: null, refetch: h.refetch }),
}));
vi.mock("./custos", () => ({ useCustosIa: () => ({ data: h.custos }) }));
vi.mock("./hooks", () => ({ useIncidentes: () => ({ data: h.incidentes }) }));
vi.mock("@/hooks/useFeedbackNovosCount", () => ({ useFeedbackNovosCount: () => ({ data: h.atendimentos }) }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ profile: { first_name: h.nome } }) }));
vi.mock("@/contexts/ValoresOcultosContext", () => ({ useValoresOcultos: () => ({ ocultos: h.ocultos }) }));
vi.mock("@/components/PilarPage", () => ({
  PilarPage: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <main>
      <h1>{title}</h1>
      {children}
    </main>
  ),
}));

import Painel from "./Painel";
import { clientesEmRisco, outrosAvisos, receitaPorMes, testesTerminando } from "./painelLib";

const AGORA = new Date(2026, 11, 30, 10, 0);

function receita(over: Partial<Receita> = {}): Receita {
  return {
    dias: 30,
    gerado_em: AGORA.toISOString(),
    cadastros: 0,
    cadastros_anterior: 0,
    ativados: 0,
    ativados_anterior: 0,
    novos_pagantes: 0,
    novos_pagantes_anterior: 0,
    pagantes: 0,
    mrr: 0,
    entrou_valor: 0,
    saiu: 0,
    saiu_valor: 0,
    mensalidades: [],
    historico: ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11"].map((mes) => ({ mes, mrr: 1000 })),
    prospeccao: { empresas: 0, respostas: 0, reunioes: 0 },
    site: { contas: 0, ativadas: 0, pagantes: 0 },
    em_teste: 0,
    checkout_pendente: 0,
    testes_vencendo: [],
    em_atraso: [],
    por_origem: [],
    ...over,
  };
}

function saude(id: string, over: Partial<SaudeEmpresa> = {}): SaudeEmpresa {
  return {
    empresa_id: id,
    empresa_nome: `Empresa ${id}`,
    situacao_cobranca: "pagante",
    nota: 30,
    faixa: "risco",
    ultimo_acesso: AGORA.toISOString(),
    dias_sem_acesso: 1,
    semanas_ativas: 2,
    projetos_ativos: 1,
    usuarios: 1,
    usuarios_ativos_14d: 1,
    feedback_aberto: 0,
    em_atraso: false,
    contato_nome: "Ana Souza",
    contato_telefone: "(14) 99999-0000",
    criada_em: AGORA.toISOString(),
    modulos_usados: 1,
    nota_7d: null,
    estagio: "maduro",
    ...over,
  };
}

const paga = (...ids: Array<[string, number]>) => ids.map(([empresa_id, valor]) => ({ empresa_id, valor }));
const texto = (link: string | null) => decodeURIComponent((link ?? "").split("text=")[1] ?? "");
const custos = (over: Partial<CustosIa> = {}): CustosIa => ({
  porEmpresa: [],
  porAgente: [],
  totais: { custo: 412, receita: 0, chamadas: 1, tokens: 1, anomalias: 0 },
  ...over,
});

describe("clientesEmRisco", () => {
  it("só entra quem paga e está em risco ou em atraso, maior mensalidade primeiro", () => {
    const r = receita({
      mensalidades: paga(["a", 490], ["b", 690], ["c", 1290], ["d", 200]),
      em_atraso: [{ empresa_id: "d", empresa_nome: "D", desde: null, contato_nome: null, contato_telefone: null }],
    });
    const lista = clientesEmRisco(
      r,
      [saude("a"), saude("b"), saude("c", { faixa: "atencao" }), saude("d", { faixa: "saudavel" }), saude("teste")],
      "Matheus",
      AGORA
    );
    expect(lista.map((c) => c.id)).toEqual(["b", "a", "d"]);
    expect(lista[2].motivo).toBe("Pagamento atrasado");
  });

  it.each([
    [{ dias_sem_acesso: 21 }, "Ninguém entra há 21 dias"],
    [{ dias_sem_acesso: null as unknown as number }, "Ninguém entrou ainda"],
    [{ usuarios: 5, usuarios_ativos_14d: 1 }, "Só 1 das 5 pessoas usou em 14 dias"],
    [{ usuarios: 5, usuarios_ativos_14d: 2 }, "Só 2 das 5 pessoas usaram em 14 dias"],
    [{ usuarios: 5, usuarios_ativos_14d: 0 }, "Ninguém usou em 14 dias"],
    [{ projetos_ativos: 0 }, "Nenhum projeto ativo"],
    [{}, "Usou em 2 das últimas 4 semanas"],
  ])("motivo em uma frase: %o", (over, motivo) => {
    const [c] = clientesEmRisco(receita({ mensalidades: paga(["a", 1]) }), [saude("a", over)], "M", AGORA);
    expect(c.motivo).toBe(motivo);
  });

  it("a mensagem combina com o motivo e sem telefone não há link", () => {
    const r = receita({
      mensalidades: paga(["a", 4], ["b", 3], ["c", 2], ["d", 1]),
      em_atraso: [
        {
          empresa_id: "a",
          empresa_nome: "Empresa a",
          desde: new Date(2026, 11, 24, 9).toISOString(),
          contato_nome: null,
          contato_telefone: null,
        },
      ],
    });
    const [a, b, c, d] = clientesEmRisco(
      r,
      [saude("a"), saude("b", { dias_sem_acesso: 21 }), saude("c"), saude("d", { contato_telefone: "" })],
      "Matheus",
      AGORA
    );
    expect(a.motivo).toBe("Pagamento atrasado há 6 dias");
    expect(texto(a.whatsapp)).toContain("O pagamento da assinatura da Empresa a ficou em aberto");
    expect(texto(b.whatsapp)).toContain("Oi Ana, aqui é Matheus, da Pilar. Faz 21 dias");
    expect(texto(c.whatsapp)).toContain("tem usado pouco o sistema");
    expect(d.whatsapp).toBeNull();
  });

  it("nota antiga só aparece quando mudou de verdade", () => {
    const r = receita({ mensalidades: paga(["a", 2], ["b", 1]) });
    const [a, b] = clientesEmRisco(r, [saude("a", { nota_7d: 47 }), saude("b", { nota_7d: 32 })], "M", AGORA);
    expect(a.nota).toBe("nota 30, era 47");
    expect(b.nota).toBe("nota 30");
  });
});

describe("receitaPorMes, testes e avisos", () => {
  it("o mês atual é a receita de agora e mês sem registro continua vazio", () => {
    const m = receitaPorMes(receita({ mrr: 6010, historico: [{ mes: "2026-11", mrr: null }] }));
    expect(m).toEqual([
      { mes: "2026-11", rotulo: "nov", valor: null },
      { mes: "2026-12", rotulo: "dez", valor: 6010 },
    ]);
  });

  it("vira o ano depois de dezembro", () => {
    expect(receitaPorMes(receita({ historico: [{ mes: "2026-12", mrr: 1 }] }))[1]).toMatchObject({
      mes: "2027-01",
      rotulo: "jan",
    });
  });

  it("teste terminando diz quando e o que já foi feito", () => {
    const t = (projetos: number, dia: number) => ({
      empresa_id: `t${projetos}`,
      empresa_nome: "Studio",
      vence_em: new Date(2026, 11, dia, 12).toISOString(),
      projetos,
      contato_nome: "Bia",
      contato_telefone: "14999990000",
    });
    const l = testesTerminando(receita({ testes_vencendo: [t(4, 31), t(1, 30), t(0, 30)] }), "Matheus", AGORA);
    expect(l.map((x) => x.motivo)).toEqual([
      "Termina amanhã. Já cadastrou 4 projetos",
      "Termina hoje. Já cadastrou 1 projeto",
      "Termina hoje. Ainda sem projeto",
    ]);
    expect(texto(l[0].whatsapp)).toContain("Oi Bia");
  });

  it("junta atendimentos, incidentes, gasto de IA e só leitura, e nada quando está tudo bem", () => {
    const linha = { empresaId: "x", empresaNome: "Xis", anomaliaGasto: true } as CustosIa["porEmpresa"][number];
    expect(
      outrosAvisos({
        saude: [saude("v", { situacao_cobranca: "teste_vencido" })],
        custos: custos({ porEmpresa: [linha, { ...linha, anomaliaGasto: false }] }),
        atendimentosNovos: 1,
        incidentesAbertos: 2,
      }).map((a) => a.texto)
    ).toEqual([
      "1 atendimento sem triagem",
      "2 incidentes abertos",
      "Xis: gasto de IA fora do normal hoje",
      "1 empresa só leitura depois do teste",
    ]);
    expect(outrosAvisos({ saude: [], custos: undefined, atendimentosNovos: 0, incidentesAbertos: 0 })).toEqual([]);
  });
});

describe("Painel", () => {
  const montar = () =>
    render(
      <MemoryRouter>
        <Painel />
      </MemoryRouter>
    );
  const bloco = (nome: string) => within(screen.getByRole("region", { name: nome }));

  beforeEach(() => {
    h.useReceita.mockClear();
    h.refetch.mockClear();
    h.erro = null;
    h.receita = receita();
    h.saude = [];
    h.custos = undefined;
    h.incidentes = undefined;
    h.atendimentos = undefined;
    h.nome = "Matheus";
    h.ocultos = false;
  });

  it("começo do negócio: zeros honestos e nenhum aviso", () => {
    montar();
    expect(screen.getByText("Igual a 30 dias atrás")).toBeInTheDocument();
    expect(screen.getByText("0 entraram, 0 saíram")).toBeInTheDocument();
    expect(screen.getByText("Nenhum cliente pagante em risco.")).toBeInTheDocument();
    expect(screen.getByText("Nenhum teste termina nas próximas 48 horas.")).toBeInTheDocument();
    expect(bloco("Vendas").queryByText(/%/)).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Também pede atenção" })).not.toBeInTheDocument();
    expect(screen.queryByText(/Mês com traço/)).not.toBeInTheDocument();
  });

  it("mostra receita, risco, vendas, testes e avisos", () => {
    h.nome = null;
    h.receita = receita({
      mrr: 6010,
      pagantes: 9,
      novos_pagantes: 1,
      entrou_valor: 1180,
      saiu: 1,
      saiu_valor: 490,
      em_teste: 6,
      mensalidades: paga(["a", 690], ["b", 490]),
      historico: [{ mes: "2026-11", mrr: null }],
      prospeccao: { empresas: 120, respostas: 19, reunioes: 6 },
      testes_vencendo: [
        {
          empresa_id: "t",
          empresa_nome: "Studio",
          vence_em: new Date().toISOString(),
          projetos: 0,
          contato_nome: null,
          contato_telefone: "14999990000",
        },
      ],
    });
    h.saude = [saude("a", { dias_sem_acesso: 21 }), saude("b", { contato_telefone: "" })];
    h.custos = custos();
    h.atendimentos = 3;
    h.incidentes = [{ status: "investigando" }, { status: "resolvido" }];
    montar();

    expect(screen.getByText(/R\$\s690 a mais que há 30 dias/)).toBeInTheDocument();
    expect(screen.getByText("1 entrou, 1 saiu")).toBeInTheDocument();
    expect(screen.getByText(/R\$\s1\.180 por mês/)).toBeInTheDocument();
    expect(screen.getByText("1 termina em 48 horas")).toBeInTheDocument();

    const risco = bloco("Clientes em risco de sair");
    expect(risco.getByRole("link", { name: "Chamar Empresa a no WhatsApp" })).toHaveAttribute(
      "href",
      expect.stringContaining("https://wa.me/5514999990000?text=")
    );
    expect(risco.getByRole("link", { name: "Ver Empresa b, sem telefone no cadastro" })).toHaveAttribute(
      "href",
      "/ultra-admin/empresas/b"
    );
    const mensal = bloco("Receita mês a mês");
    expect(mensal.getByText("6,0")).toBeInTheDocument();
    expect(mensal.getByText(/Mês com traço/)).toBeInTheDocument();
    expect(mensal.getByText(/R\$\s412/)).toBeInTheDocument();
    expect(bloco("Vendas").getByText("16%")).toBeInTheDocument();
    expect(bloco("Também pede atenção").getByRole("link", { name: "1 incidente aberto" })).toHaveAttribute(
      "href",
      "/ultra-admin/incidentes"
    );
  });

  it("receita que caiu diz 'a menos' e valores ocultos não aparecem no gráfico", () => {
    h.receita = receita({ mrr: 1000, saiu: 2, saiu_valor: 500, novos_pagantes: 2 });
    const { unmount } = montar();
    expect(screen.getByText(/R\$\s500 a menos que há 30 dias/)).toBeInTheDocument();
    expect(screen.getByText("2 entraram, 2 saíram")).toBeInTheDocument();
    unmount();
    h.ocultos = true;
    montar();
    expect(bloco("Receita mês a mês").queryByText("1,0")).not.toBeInTheDocument();
  });

  it("trocar o período pede 90 dias mantendo o que está na tela", async () => {
    montar();
    await userEvent.click(screen.getByRole("radio", { name: "90 dias" }));
    expect(h.useReceita).toHaveBeenLastCalledWith(90, { manterAnterior: true });
    // O retorno ainda é de 30 dias: a legenda diz o período do número, não o do botão.
    expect(screen.getByText("últimos 30 dias")).toBeInTheDocument();
  });

  it("carregando mostra o esqueleto; erro oferece tentar de novo", async () => {
    h.receita = undefined;
    const { unmount } = montar();
    expect(screen.getByRole("status")).toHaveAttribute("data-esqueleto", "painel");
    unmount();
    h.erro = new Error("x");
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(h.refetch).toHaveBeenCalledTimes(2);
  });
});
