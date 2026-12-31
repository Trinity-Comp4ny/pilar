import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { EntidadeComFormulario, Preenchido } from "@/components/cadastro/FormulariosDoApp";
import type { Draft, DraftCampos } from "./useChat";

// A ficha resume, cria com um toque quando nada falta e, para mudar, abre o formulário do app.

const h = vi.hoisted(() => ({ aux: { loading: false } as Record<string, unknown>, form: null as unknown }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/hooks/useLeads", () => ({ useLeadMembers: () => ({ data: [] }) }));
vi.mock("@/components/cadastro/FormulariosDoApp", async () => ({
  ...(await import("@/pages/financeiro/lib/lancamentoFormSchema").then((m) => ({
    lancamentoSchema: m.schema,
    lancamentoPadrao: m.defaultValues,
  }))),
  useFinanceAuxData: () => h.aux,
  prepararFormulario: vi.fn(),
  FormularioDoApp: (p: { preenchido: Preenchido; anexos?: unknown[]; onCriado: (id: string, g?: string) => void }) => {
    h.form = p;
    return <button onClick={() => p.onCriado("novo", "grupo")}>formulário do app</button>;
  },
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { lembrarArquivo } from "./arquivos";
import { FichaCard } from "./FichaCard";

const chat = { confirmarDraft: vi.fn(), registrarCriado: vi.fn(), cancelarDraft: vi.fn(), desfazer: vi.fn() };

function montar(entidade: EntidadeComFormulario, campos: DraftCampos, over: Partial<Draft> = {}) {
  const draft: Draft = { runId: "r1", entidade, campos, custoCreditos: 1, status: "pendente", ...over };
  return render(
    <MemoryRouter>
      <FichaCard draft={draft} entidade={entidade} chat={chat as never} />
    </MemoryRouter>
  );
}
const DESPESA: DraftCampos = { descricao: "Papel A1", valor: 248.9, data_vencimento: "2027-01-10" };

beforeEach(() => {
  vi.clearAllMocks();
  h.aux = { loading: false, fornecedores: [], categorias: [], projetos: [], contas: [], cartoes: [] };
  h.form = null;
});

describe("FichaCard", () => {
  it("completa: cria com um toque", async () => {
    montar("despesa", DESPESA);
    expect(screen.getByText("Para conferir")).toBeInTheDocument();
    expect(screen.getByText("Papel A1")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Lançar despesa" }));
    expect(chat.confirmarDraft).toHaveBeenCalledWith("r1", "despesa", expect.objectContaining({ valor: 248.9 }));
  });

  it("falha ao criar mostra o motivo", async () => {
    chat.confirmarDraft.mockRejectedValueOnce(new Error("Projeto não pertence à empresa"));
    montar("despesa", DESPESA);
    await userEvent.click(screen.getByRole("button", { name: "Lançar despesa" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Não foi possível criar", expect.anything()));
  });

  it("editar abre o formulário do app já preenchido e registra o que ele criou", async () => {
    montar("despesa", DESPESA);
    await userEvent.click(screen.getByRole("button", { name: "Editar" }));
    expect(h.form).toMatchObject({ preenchido: { entidade: "despesa", inicial: { descricao: "Papel A1" } } });
    await userEvent.click(screen.getByText("formulário do app"));
    expect(chat.registrarCriado).toHaveBeenCalledWith("r1", "despesa", expect.anything(), "novo", "grupo");
    expect(chat.confirmarDraft).not.toHaveBeenCalled();
  });

  it("faltando algo, diz o que é e o caminho é o formulário", async () => {
    montar("conta", { nome: "Principal" });
    expect(screen.getByText("Informe o banco.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Editar" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Conferir e salvar" }));
    expect(screen.getByText("formulário do app")).toBeInTheDocument();
  });

  it("veio de arquivo: só o formulário cria, com o arquivo anexado", async () => {
    lembrarArquivo("local:1", new File(["x"], "comprovante-pix.pdf", { type: "application/pdf" }));
    montar("despesa", DESPESA, { runId: "local:1" });
    await userEvent.click(screen.getByRole("button", { name: "Conferir e salvar" }));
    expect(h.form).toMatchObject({ anexos: [{ tipo: "comprovante" }] });
  });

  it("enquanto as listas carregam não deixa criar", () => {
    h.aux = { loading: true };
    montar("despesa", DESPESA);
    expect(screen.getByRole("button", { name: "Lançar despesa" })).toBeDisabled();
  });

  it("criada: atalho para a tela e desfazer do grupo todo", async () => {
    montar("despesa", { ...DESPESA, em_grupo: true }, { status: "criado", entityId: "g1" });
    expect(screen.getByText("Despesa lançada")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver no Financeiro" })).toHaveAttribute("href", "/gestao/financeiro");
    await userEvent.click(screen.getByRole("button", { name: "Desfazer" }));
    expect(chat.desfazer).toHaveBeenCalledWith("r1", "despesa", "g1", true);
  });

  it("salva pelo formulário não repete os dados do rascunho", () => {
    montar("despesa", { ...DESPESA, pelo_formulario: true }, { status: "criado", entityId: "d1" });
    expect(screen.queryByText("Papel A1")).not.toBeInTheDocument();
  });

  it("criada sem id avisa; descartar e estados finais", async () => {
    const semId = montar("cliente", { nome: "Lima" }, { status: "criado" });
    await userEvent.click(screen.getByRole("button", { name: "Desfazer" }));
    expect(chat.desfazer).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalled();
    semId.unmount();
    const aberto = montar("cliente", { nome: "Lima" });
    await userEvent.click(screen.getByRole("button", { name: "Descartar" }));
    expect(chat.cancelarDraft).toHaveBeenCalledWith("r1");
    aberto.unmount();
    montar("cliente", {}, { status: "cancelado", desfeito: true });
    expect(screen.getByText("Criação desfeita.")).toBeInTheDocument();
  });
});
