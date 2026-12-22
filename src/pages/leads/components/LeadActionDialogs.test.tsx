import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LeadMotivoPerdasDialog } from "./LeadActionDialogs";
import { LeadCnpjConvertDialog } from "./LeadCnpjConvertDialog";

const toastError = vi.fn();
vi.mock("sonner", () => ({ toast: { error: (...a: unknown[]) => toastError(...a), success: vi.fn() } }));

const lookupCNPJ = vi.fn();
vi.mock("@/lib/brasilApi", async (orig) => ({
  ...(await orig<typeof import("@/lib/brasilApi")>()),
  lookupCNPJ: (...a: unknown[]) => lookupCNPJ(...a),
}));

beforeEach(() => {
  toastError.mockClear();
  lookupCNPJ.mockReset();
});

describe("LeadMotivoPerdasDialog", () => {
  const montar = () => {
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();
    render(<LeadMotivoPerdasDialog open onOpenChange={onOpenChange} isPending={false} onConfirm={onConfirm} />);
    return { onConfirm, onOpenChange, user: userEvent.setup() };
  };
  const marcar = () => screen.getByRole("button", { name: "Marcar como perdido" });

  it("um toque no motivo basta; o detalhe entra depois dele", async () => {
    const { onConfirm, user } = montar();
    expect(marcar()).toBeDisabled();
    await user.click(screen.getByRole("radio", { name: "Concorrente" }));
    await user.click(marcar());
    expect(onConfirm).toHaveBeenLastCalledWith("Concorrente");

    await user.type(screen.getByLabelText("Detalhe (opcional)"), " fez por menos ");
    await user.click(marcar());
    expect(onConfirm).toHaveBeenLastCalledWith("Concorrente: fez por menos");
  });

  it("Outro exige dizer qual", async () => {
    const { onConfirm, user } = montar();
    await user.click(screen.getByRole("radio", { name: "Outro" }));
    expect(marcar()).toBeDisabled();
    await user.type(screen.getByLabelText("Qual foi o motivo"), "Mudou de cidade");
    await user.click(marcar());
    expect(onConfirm).toHaveBeenCalledWith("Mudou de cidade");
  });

  it("Cancelar não confirma", async () => {
    const { onConfirm, onOpenChange, user } = montar();
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onConfirm).not.toHaveBeenCalled();
  });
});

describe("LeadCnpjConvertDialog (lead → cliente)", () => {
  const abrir = (props: Partial<Parameters<typeof LeadCnpjConvertDialog>[0]> = {}) => {
    const onConvert = vi.fn();
    const onSkip = vi.fn();
    render(
      <LeadCnpjConvertDialog
        open
        onOpenChange={vi.fn()}
        isPending={false}
        onConvert={onConvert}
        onSkip={onSkip}
        {...props}
      />
    );
    return { onConvert, onSkip };
  };
  const campo = () => screen.getByPlaceholderText("00.000.000/0000-00");
  const buscar = () =>
    screen.getAllByRole("button").find((b) => !b.textContent?.trim() && !b.getAttribute("aria-label"))!;

  it("CNPJ inválido não habilita a busca nem o Criar cliente", async () => {
    const user = userEvent.setup();
    abrir();

    await user.type(campo(), "11222333000100");

    expect(buscar()).toBeDisabled();
    expect(screen.getByRole("button", { name: "Criar cliente" })).toBeDisabled();
    expect(lookupCNPJ).not.toHaveBeenCalled();
  });

  it("CNPJ válido busca na Receita e converte com os dados enriquecidos", async () => {
    lookupCNPJ.mockResolvedValue({
      cnpj: "11222333000181",
      razao_social: "Alfa Engenharia LTDA",
      nome_fantasia: "Alfa",
      logradouro: "Rua A",
      numero: "10",
      bairro: "Centro",
      municipio: "Bauru",
      uf: "SP",
      cep: "17000000",
    });
    const user = userEvent.setup();
    const { onConvert } = abrir();

    await user.type(campo(), "11222333000181");
    expect(campo()).toHaveValue("11.222.333/0001-81");
    await user.click(buscar());

    expect(await screen.findByText("Alfa Engenharia LTDA")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Criar cliente" }));
    expect(onConvert).toHaveBeenCalledWith({
      cnpj: "11222333000181",
      razao_social: "Alfa Engenharia LTDA",
      endereco: "Rua A, 10, Centro, Bauru, SP, 17000000",
    });
  });

  it("CNPJ não encontrado na Receita avisa e mantém Criar cliente travado", async () => {
    lookupCNPJ.mockResolvedValue(null);
    const user = userEvent.setup();
    abrir();

    await user.type(campo(), "11222333000181");
    await user.click(buscar());

    expect(toastError).toHaveBeenCalledWith("CNPJ não encontrado na Receita");
    expect(screen.getByRole("button", { name: "Criar cliente" })).toBeDisabled();
  });

  it("Criar sem CNPJ converte sem enriquecimento; Apenas marcar como Ganho só move", async () => {
    const user = userEvent.setup();
    const { onConvert, onSkip } = abrir();

    await user.click(screen.getByRole("button", { name: "Criar sem CNPJ" }));
    await user.click(screen.getByRole("button", { name: "Apenas marcar como Ganho" }));

    expect(onConvert).toHaveBeenCalledWith(null);
    expect(onSkip).toHaveBeenCalledTimes(1);
  });

  it("convertendo, trava todas as ações", () => {
    abrir({ isPending: true });
    expect(screen.getByRole("button", { name: "Criar sem CNPJ" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Apenas marcar como Ganho" })).toBeDisabled();
    expect(campo()).toBeDisabled();
  });
});
