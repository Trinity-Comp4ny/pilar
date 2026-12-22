import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Lead } from "@/hooks/useLeads";
import type { LeadEtapa } from "@/pages/leads/hooks/useLeadEtapas";
import { LeadPagina } from "./LeadPagina";

/** Botão "Estimar obra" do lead (SPEC 136, BEZ-24): só aparece com a estimativa ligada e em lead ainda vivo. */

vi.mock("./LeadAtividadesPanel", () => ({ LeadAtividadesPanel: () => <div>Histórico do lead</div> }));
vi.mock("./LeadPropostasPanel", () => ({ LeadPropostasPanel: () => <div>PDFs do lead</div> }));
vi.mock("../hooks/useLeadAtividades", () => ({ useLeadAtividades: () => ({ adicionar: { mutate: vi.fn() } }) }));
vi.mock("@/components/PilarPage", () => ({
  PilarPage: ({ actions, children }: { actions?: ReactNode; children: ReactNode }) => (
    <div>
      {actions}
      {children}
    </div>
  ),
}));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ can: () => true }) }));

const lead = (status: Lead["status"]): Lead => ({ id: "l1", nome: "Família", sobrenome: "Almeida", status });

const abrir = (status: Lead["status"], onEstimar?: () => void) =>
  render(
    <LeadPagina
      etapas={[]}
      onMoverEtapa={vi.fn()}
      lead={lead(status)}
      canEdit
      members={[]}
      onEdit={vi.fn()}
      onDelete={vi.fn()}
      onSalvarPasso={vi.fn()}
      onPerder={vi.fn()}
      onCreateProposta={vi.fn()}
      onConvert={vi.fn()}
      onEstimar={onEstimar}
    />
  );

describe("LeadPagina: estimar obra", () => {
  it("oferece Estimar obra e chama a ação", async () => {
    const onEstimar = vi.fn();
    const user = userEvent.setup();
    abrir("Em contato", onEstimar);
    expect(screen.getByText("Estimar a obra")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Estimar obra" }));
    expect(onEstimar).toHaveBeenCalledTimes(1);
  });

  it("sem a ação (empresa sem estimativa), não mostra o bloco", () => {
    abrir("Em contato");
    expect(screen.queryByText("Estimar a obra")).not.toBeInTheDocument();
  });

  it("lead perdido não oferece estimar", () => {
    abrir("Perdido", vi.fn());
    expect(screen.queryByRole("button", { name: "Estimar obra" })).not.toBeInTheDocument();
  });
});

describe("LeadPagina: etapa e contato em um toque", () => {
  const etapa = (id: string, nome: string, tipo: string): LeadEtapa => ({ id, nome, tipo }) as unknown as LeadEtapa;
  const montar = (canEdit: boolean, onMoverEtapa = vi.fn()) => {
    render(
      <LeadPagina
        etapas={[etapa("e1", "Primeiro contato", "x"), etapa("e2", "Visita marcada", "y")]}
        onMoverEtapa={onMoverEtapa}
        lead={{ ...lead("Em contato"), etapa_id: "e1", contato: "(11) 98888-7777", email: "a@x.com" } as Lead}
        canEdit={canEdit}
        members={[]}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onSalvarPasso={vi.fn()}
        onPerder={vi.fn()}
        onCreateProposta={vi.fn()}
        onConvert={vi.fn()}
      />
    );
    return onMoverEtapa;
  };

  it("a etapa abre as outras e move com um toque", async () => {
    const mover = montar(true);
    await userEvent.click(screen.getByRole("button", { name: /^Etapa: Primeiro contato/ }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Visita marcada" }));
    expect(mover).toHaveBeenCalledWith(expect.objectContaining({ id: "e2" }));
  });

  it("quem só lê vê a etapa sem botão, e ainda pode falar com o lead", () => {
    montar(false);
    expect(screen.queryByRole("button", { name: /^Etapa:/ })).not.toBeInTheDocument();
    expect(screen.getByText("Primeiro contato")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ligar" })).toHaveAttribute("href", "tel:+5511988887777");
    expect(screen.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", "https://wa.me/5511988887777");
    expect(screen.getByRole("link", { name: "E-mail" })).toHaveAttribute("href", "mailto:a@x.com");
  });
});
