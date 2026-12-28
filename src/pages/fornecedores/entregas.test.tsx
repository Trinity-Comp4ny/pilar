import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { diasDeDiferenca, resumirEntregas, rotuloAtraso, type Entrega } from "./entregas";
import { EntregaResumida } from "./EntregaResumida";
import { EntregasFornecedor } from "./EntregasFornecedor";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/lib/registrosObra", () => ({ dataLocalIso: () => HOJE }));

const HOJE = "2026-12-28";
const entrega = (prometida_em: string, entregue_em: string | null, descricao = prometida_em): Entrega => ({
  pedido_id: `${descricao}-${entregue_em}`,
  fornecedor_id: "f1",
  obra_id: "o1",
  obra_nome: "Residencial Aurora",
  descricao,
  prometida_em,
  entregue_em,
});

describe("resumo das entregas", () => {
  it("diferença em dias: atrasado, adiantado e pendente até hoje", () => {
    expect(diasDeDiferenca(entrega("2026-12-10", "2026-12-12"), HOJE)).toBe(2);
    expect(diasDeDiferenca(entrega("2026-12-10", "2026-12-07"), HOJE)).toBe(-3);
    expect(diasDeDiferenca(entrega("2026-12-25", null), HOJE)).toBe(3);
  });

  it("adiantado conta como no prazo, sem abater o atraso de outro pedido", () => {
    const r = resumirEntregas([entrega("2026-12-10", "2026-12-16"), entrega("2026-12-10", "2026-12-04")], HOJE);
    expect(r).toEqual({ entregues: 2, atrasoMedio: 3, atrasadas: 0 });
  });

  it("pendente fica fora da média; vencido conta como em atraso e o de hoje não", () => {
    const r = resumirEntregas([entrega("2026-12-20", null), entrega(HOJE, null)], HOJE);
    expect(r).toEqual({ entregues: 0, atrasoMedio: null, atrasadas: 1 });
  });

  it("rótulo do atraso", () => {
    expect(rotuloAtraso(0)).toEqual({ texto: "no prazo", tom: "positive" });
    expect(rotuloAtraso(0.01).texto).toBe("+0,1 dia");
    expect(rotuloAtraso(1.24)).toEqual({ texto: "+1,2 dia", tom: "attention" });
    expect(rotuloAtraso(3)).toEqual({ texto: "+3 dias", tom: "danger" });
  });
});

describe("EntregaResumida", () => {
  it("sem dado mostra traço", () => {
    render(<EntregaResumida resumo={undefined} />);
    expect(screen.getByText("—")).toBeInTheDocument();
  });

  it("média e atrasadas aparecem juntas", () => {
    render(<EntregaResumida resumo={{ entregues: 3, atrasoMedio: 1, atrasadas: 1 }} />);
    expect(screen.getByText("+1 dia")).toBeInTheDocument();
    expect(screen.getByText("1 em atraso")).toBeInTheDocument();
  });

  it("quem só deve entrega não fica com traço", () => {
    render(<EntregaResumida resumo={{ entregues: 0, atrasoMedio: null, atrasadas: 2 }} />);
    expect(screen.getByText("2 em atraso")).toBeInTheDocument();
    expect(screen.queryByText("—")).not.toBeInTheDocument();
  });
});

describe("EntregasFornecedor", () => {
  const abrir = vi.fn();
  const montar = (entregas: Entrega[], erro: Error | null = null) =>
    render(<EntregasFornecedor entregas={entregas} carregando={false} erro={erro} onAbrirObra={abrir} />);

  it("mostra prometida, chegada e a diferença de cada pedido", () => {
    montar([
      entrega("2026-12-10", "2026-12-12", "Cimento"),
      entrega("2026-12-10", "2026-12-10", "Areia"),
      entrega("2026-12-10", "2026-12-09", "Brita"),
      entrega("2026-12-26", null, "Aço"),
      entrega("2026-12-27", null, "Tela"),
      entrega("2026-12-30", null, "Piso"),
    ]);
    for (const t of ["+2 dias", "no prazo", "1 dia antes", "atrasada há 2 dias", "atrasada há 1 dia", "a caminho"]) {
      expect(screen.getByText(t)).toBeInTheDocument();
    }
    expect(screen.getByText("12/12/2026")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Cimento"));
    expect(abrir).toHaveBeenCalledWith("o1");
  });

  it("vazio e erro têm mensagem própria", () => {
    const { unmount } = montar([]);
    expect(screen.getByText("Nenhuma entrega combinada")).toBeInTheDocument();
    unmount();
    montar([], new Error("fora"));
    expect(screen.getByText("Não foi possível carregar as entregas")).toBeInTheDocument();
  });
});
