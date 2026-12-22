import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Evidencia } from "@/hooks/useConfirmacoes";
import { EvidenciaArquivo, UltimaConfirmacao } from "./EvidenciaDisciplina";
import { useAcoesDeConfirmacao } from "./useAcoesDeConfirmacao";

const h = vi.hoisted(() => ({ pedir: vi.fn(), aplicar: vi.fn(), ok: vi.fn(), erro: vi.fn() }));
vi.mock("@/hooks/useConfirmacoes", () => ({
  usePedirConfirmacao: () => ({ mutateAsync: h.pedir, isPending: false }),
  useAplicarPrevisao: () => ({ mutateAsync: h.aplicar }),
}));
vi.mock("@/components/confirmacao/ConfirmarDisciplinaDialog", () => ({
  ConfirmarDisciplinaDialog: ({ alvo }: { alvo: { disciplina: string } | null }) =>
    alvo && <div role="dialog">{alvo.disciplina}</div>,
}));
vi.mock("sonner", () => ({ toast: { success: h.ok, error: h.erro } }));

const e = (x: Partial<Evidencia>) => x as Evidencia;
const hoje = new Date().toISOString();

beforeEach(() => vi.clearAllMocks());

describe("evidência da disciplina", () => {
  it("diz a pasta, a mudança e quando a leitura falhou", () => {
    const { rerender } = render(<EvidenciaArquivo e={undefined} />);
    expect(screen.getByText("Sem pasta ligada")).toBeInTheDocument();
    rerender(<EvidenciaArquivo e={e({ fonte: "drive", leitura_ok: true })} />);
    expect(screen.getByText("Nenhuma mudança vista")).toBeInTheDocument();
    rerender(
      <EvidenciaArquivo
        e={e({ fonte: "autodesk", arquivo_em: hoje, arquivos_novos: 2, leitura_ok: false, arquivo_sem_resposta: true })}
      />
    );
    expect(screen.getByText("2 arquivos novos")).toBeInTheDocument();
    expect(screen.getByText("Autodesk · hoje · leitura falhou")).toBeInTheDocument();
  });

  it("mostra pedido aberto, resposta com previsão ou a falta de confirmação", () => {
    const { rerender } = render(<UltimaConfirmacao e={undefined} />);
    expect(screen.getByText("—")).toBeInTheDocument();
    rerender(<UltimaConfirmacao e={e({ sem_confirmacao: true })} />);
    expect(screen.getByText("Sem confirmação")).toBeInTheDocument();
    rerender(<UltimaConfirmacao e={e({ pedido_id: "c1", pedido_a: "Rafael", pedido_em: hoje })} />);
    expect(screen.getByText("Pedido a Rafael")).toBeInTheDocument();
    rerender(
      <UltimaConfirmacao
        e={e({ confirmado_em: hoje, confirmado_por: "Juliana", resposta: "em_revisao", previsao: "2027-01-10" })}
      />
    );
    expect(screen.getByText(/^Em revisão · prevê 10\/01/)).toBeInTheDocument();
    expect(screen.getByText("Juliana · hoje")).toBeInTheDocument();
  });
});

describe("ações de confirmação", () => {
  function Tela({ evidencia }: { evidencia?: Evidencia }) {
    const { acoes, dialogo } = useAcoesDeConfirmacao();
    return (
      <>
        {acoes({ disciplinaId: "d1", disciplina: "Elétrico" }, evidencia)
          .filter((a) => !a.hidden)
          .map((a) => (
            <button key={a.label} disabled={a.disabled} onClick={a.onClick}>
              {a.label}
            </button>
          ))}
        {dialogo}
      </>
    );
  }

  it("registrar abre o diálogo; pedir avisa que foi enviado", async () => {
    const user = userEvent.setup();
    render(<Tela />);
    expect(screen.queryByRole("button", { name: /Usar previsão/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Registrar situação" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("Elétrico");
    await user.click(screen.getByRole("button", { name: "Pedir confirmação" }));
    expect(h.pedir).toHaveBeenCalledWith("d1");
    expect(h.ok).toHaveBeenCalledWith("Pedido enviado ao responsável");
  });

  it("não repete pedido aberto; falha ao aplicar a previsão é dita", async () => {
    h.aplicar.mockRejectedValue(new Error("x"));
    const user = userEvent.setup();
    render(<Tela evidencia={e({ pedido_id: "c0", confirmacao_id: "c1", previsao: "2027-01-10" })} />);
    expect(screen.getByRole("button", { name: "Pedido já enviado" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: /^Usar previsão de 10\/01/ }));
    expect(h.aplicar).toHaveBeenCalledWith({ confirmacaoId: "c1" });
    expect(h.erro).toHaveBeenCalledWith("Prazo não atualizado", expect.anything());
    expect(h.ok).not.toHaveBeenCalled();
  });
});
