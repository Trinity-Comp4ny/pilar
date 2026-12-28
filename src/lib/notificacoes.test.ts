import { formatCurrency } from "@/lib/format";
import { valoresEmReais } from "@/lib/notificacoes";
import { describe, it, expect } from "vitest";
import { Bell } from "lucide-react";
import {
  CATEGORIAS,
  rotuloCategoria,
  iconeCategoria,
  resolveLink,
  formatTimeAgo,
  toneSeveridade,
  SEVERIDADE_TONE,
  emailPadraoCategoria,
  contarPorCategoria,
  condicoesTipoPortal,
  tipoPortal,
} from "./notificacoes";

describe("emailPadraoCategoria", () => {
  it("liga financeiro, projeto, disciplina e obra; desliga tarefa e desconhecidas", () => {
    expect(["financeiro", "projeto", "disciplina", "obra"].every(emailPadraoCategoria)).toBe(true);
    expect(emailPadraoCategoria("tarefa")).toBe(false);
    expect(emailPadraoCategoria("sistema")).toBe(false);
    expect(emailPadraoCategoria("qualquer")).toBe(false);
  });
});

describe("rotuloCategoria", () => {
  it("tem rótulo para toda categoria conhecida", () => {
    for (const c of CATEGORIAS) {
      expect(rotuloCategoria(c)).toBeTruthy();
    }
  });
  it("cai no fallback para categoria desconhecida", () => {
    expect(rotuloCategoria("qualquer_coisa")).toBe("Notificação");
  });
});

describe("iconeCategoria", () => {
  it("resolve um ícone para categoria conhecida", () => {
    expect(iconeCategoria("tarefa")).toBeTruthy();
  });
  it("cai no ícone Bell para categoria desconhecida", () => {
    expect(iconeCategoria("desconhecida")).toBe(Bell);
  });
});

describe("toneSeveridade", () => {
  it("mapeia severidades conhecidas", () => {
    expect(toneSeveridade("critical")).toBe(SEVERIDADE_TONE.critical);
  });
  it("cai em medium para severidade desconhecida", () => {
    expect(toneSeveridade("xpto")).toBe(SEVERIDADE_TONE.medium);
  });
});

describe("resolveLink", () => {
  it("abre a cotação da resposta de fornecedor, inclusive em avisos já gravados", () => {
    const link = "/obras/obra-1?tab=cotacoes";
    const aviso = { tipo: "cotacao_respondida", referencia_id: "cotacao-1", link };
    expect(resolveLink(aviso)).toBe(link + "&cotacao=cotacao-1");
    expect(resolveLink({ ...aviso, tipo: "outro" })).toBe(link);
    expect(resolveLink({ ...aviso, link: "https://example.com" })).toBe("https://example.com");
  });

  it("devolve o link quando existe", () => {
    expect(resolveLink({ link: "/projetos/1" })).toBe("/projetos/1");
  });
  it("devolve null quando ausente ou vazio", () => {
    expect(resolveLink({ link: null })).toBeNull();
    expect(resolveLink({ link: "  " })).toBeNull();
    expect(resolveLink({})).toBeNull();
  });
});

describe("formatTimeAgo", () => {
  const base = new Date("2026-08-12T12:00:00Z").getTime();
  it("mostra 'agora' abaixo de 1 minuto", () => {
    expect(formatTimeAgo("2026-08-12T11:59:30Z", base)).toBe("agora");
  });
  it("mostra minutos", () => {
    expect(formatTimeAgo("2026-08-12T11:45:00Z", base)).toBe("15min");
  });
  it("mostra horas", () => {
    expect(formatTimeAgo("2026-08-12T09:00:00Z", base)).toBe("3h");
  });
  it("mostra dias", () => {
    expect(formatTimeAgo("2026-08-10T12:00:00Z", base)).toBe("2d");
  });
});

describe("contarPorCategoria", () => {
  it("soma por categoria, incluindo desconhecidas", () => {
    const itens = [{ categoria: "financeiro" }, { categoria: "financeiro" }, { categoria: "obra" }, { categoria: "x" }];
    expect(contarPorCategoria(itens)).toEqual({ financeiro: 2, obra: 1, x: 1 });
  });
  it("devolve objeto vazio sem itens", () => {
    expect(contarPorCategoria([])).toEqual({});
  });
});

describe("tipoPortal", () => {
  it("separa problema e sugestão pelo título e cadastro pelo tipo", () => {
    expect(tipoPortal({ tipo: "feedback_recebido", titulo: "Problema relatado" })).toBe("problema");
    expect(tipoPortal({ tipo: "feedback_recebido", titulo: "Sugestão: filtro por cliente" })).toBe("sugestao");
    expect(tipoPortal({ tipo: "novo_cadastro", titulo: "Nova empresa" })).toBe("cadastro");
    expect(tipoPortal({ tipo: "plano_bloqueado", titulo: "Plano bloqueado" })).toBe("outros");
  });
});

describe("condicoesTipoPortal", () => {
  it("sem tipo não filtra", () => {
    expect(condicoesTipoPortal(null)).toEqual([]);
  });
  it("problema e sugestão filtram tipo e título; outros exclui feedback e cadastro", () => {
    expect(condicoesTipoPortal("problema")).toEqual([
      { coluna: "tipo", operador: "eq", valor: "feedback_recebido" },
      { coluna: "titulo", operador: "eq", valor: "Problema relatado" },
    ]);
    expect(condicoesTipoPortal("sugestao")[1]).toEqual({ coluna: "titulo", operador: "like", valor: "Sugestão:*" });
    expect(condicoesTipoPortal("outros")).toEqual([
      { coluna: "tipo", operador: "not.in", valor: "(feedback_recebido,novo_cadastro)" },
    ]);
  });
});

describe("rotuloCategoria do portal", () => {
  it("chama sistema de Portal", () => {
    expect(rotuloCategoria("sistema")).toBe("Portal");
  });
});

describe("toneNotificacao", () => {
  it("financeiro: receita verde e despesa vermelha, independente da severidade", async () => {
    const { toneNotificacao } = await import("./notificacoes");
    expect(toneNotificacao({ categoria: "financeiro", severidade: "low", referencia_tipo: "receita" })).toContain(
      "success"
    );
    expect(toneNotificacao({ categoria: "financeiro", severidade: "low", referencia_tipo: "despesa" })).toContain(
      "danger"
    );
  });
  it("fora do financeiro, cai na severidade", async () => {
    const { toneNotificacao, SEVERIDADE_TONE } = await import("./notificacoes");
    expect(toneNotificacao({ categoria: "tarefa", severidade: "high", referencia_tipo: "receita" })).toBe(
      SEVERIDADE_TONE.high
    );
  });
});

describe("valoresEmReais", () => {
  it("formata o valor do banco e não mexe no que já está no padrão", () => {
    expect(valoresEmReais("R$ 14040.00 previsto")).toBe(`${formatCurrency(14040)} previsto`);
    expect(valoresEmReais("R$ 14.040,00 e R$ 1.500,00")).toBe("R$ 14.040,00 e R$ 1.500,00");
  });
});
