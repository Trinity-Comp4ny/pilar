import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LeadFormData } from "./LeadFormDialog";

// Mesmo cadastro na tela de Leads e no chat: quem chama recebe o id do lead criado.

const h = vi.hoisted(() => ({ criar: vi.fn(), leads: [] as { email: string }[] }));
vi.mock("@/hooks/useLeads", () => ({
  useLeads: () => ({ data: h.leads }),
  useLeadMembers: () => ({ data: [] }),
  useCreateLead: () => ({ mutate: h.criar, isPending: false }),
}));
vi.mock("@/hooks/useNivelConfianca", () => ({ useNivelConfianca: () => ({ isAdmin: true }) }));
vi.mock("@/components/trial/DesbloqueioNivel", () => ({ DesbloqueioNivel: () => null }));
vi.mock("@/lib/analytics", () => ({ analytics: { track: vi.fn() } }));
vi.mock("./LeadFormDialog", () => ({
  EMPTY_LEAD_FORM: { nome: "", email: "", valor_estimado: "" },
  LeadFormDialog: (p: Record<string, unknown> & { formData: LeadFormData }) => (
    <button onClick={() => (Object.entries(p).find(([k]) => k.startsWith("onS"))![1] as () => void)()}>
      {p.formData.nome}
    </button>
  ),
}));
const toast = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { NovoLeadDialog } from "./NovoLeadDialog";

const onCriado = vi.fn();
const onOpenChange = vi.fn();
const salvar = (inicial: Partial<LeadFormData>) => {
  render(<NovoLeadDialog open onOpenChange={onOpenChange} inicial={inicial} onCriado={onCriado} />);
  fireEvent.click(screen.getByRole("button", { name: inicial.nome }));
};

beforeEach(() => {
  vi.clearAllMocks();
  h.leads = [];
});

describe("NovoLeadDialog", () => {
  it("abre preenchido, grava e devolve o id", () => {
    h.criar.mockImplementation((_lead, { onSuccess }) => onSuccess({ id: "l1" }));
    salvar({ nome: "Marina", email: "marina@exemplo.com", valor_estimado: "R$ 42.000,00" });
    expect(h.criar.mock.calls[0][0]).toMatchObject({ nome: "Marina", valor_estimado: 42000 });
    expect(onCriado).toHaveBeenCalledWith("l1");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("e-mail repetido não grava", () => {
    h.leads = [{ email: "MARINA@exemplo.com" }];
    salvar({ nome: "Marina", email: "marina@exemplo.com" });
    expect(h.criar).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalled();
  });
});
