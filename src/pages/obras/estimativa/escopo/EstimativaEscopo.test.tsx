import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import EstimativaEscopo from "./EstimativaEscopo";
import { recotar } from "./hooks";

const banco = vi.hoisted(() => ({
  gravado: [] as Record<string, unknown>[],
  versoes: [] as Record<string, unknown>[],
  salva: null as unknown,
}));

vi.mock("@/integrations/supabase/client", () => {
  const composicoes = [{ codigo: 10, mes_base: "2026-10-01", custos: { SP: 800 } }];
  return {
    supabase: {
      rpc: async (nome: string) =>
        nome === "get_user_empresa_id"
          ? { data: "empresa", error: null }
          : {
              data: [{ codigo: 10, descricao: "CONCRETO DE MURO", unidade: "m3", mes_base: "2026-10-01", valor: 700 }],
              error: null,
            },
      from: (tabela: string) => ({
        select: () => ({
          eq: () => ({
            in: async () => ({ data: composicoes, error: null }),
            maybeSingle: async () => ({ data: tabela === "estimativas_obra" ? banco.salva : null, error: null }),
          }),
        }),
        update: () => ({ eq: () => ({ select: async () => ({ data: [{ id: "e1" }], error: null }) }) }),
        insert: (campos: Record<string, unknown>) => {
          if (tabela === "estimativa_obra_versoes") {
            banco.versoes.push(campos);
            return Promise.resolve({ error: null });
          }
          banco.gravado.push(campos);
          return { select: () => ({ single: async () => ({ data: { id: "nova" }, error: null }) }) };
        },
      }),
    },
  };
});
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ profile: { empresas: { nome: "Escritório" } } }) }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ can: () => true }) }));
vi.mock("@/components/PilarPage", () => ({
  PilarPage: ({ children, actions }: { children: React.ReactNode; actions?: React.ReactNode }) => (
    <div>
      {actions}
      {children}
    </div>
  ),
}));

// O Select do Radix usa APIs de ponteiro que o jsdom não tem.
Element.prototype.scrollIntoView ??= () => {};
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= () => {};

const abrir = (rota: string) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[rota]}>
        <Routes>
          <Route path="/obras/estimativas/escopo/nova" element={<EstimativaEscopo />} />
          <Route path="/obras/estimativas/escopo/:id" element={<EstimativaEscopo />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );

describe("EstimativaEscopo", () => {
  beforeEach(() => {
    banco.gravado = [];
    banco.versoes = [];
    banco.salva = null;
  });

  it("monta um serviço do SINAPI, soma e grava", async () => {
    const usuario = userEvent.setup();
    abrir("/obras/estimativas/escopo/nova");
    await usuario.type(screen.getByLabelText("Nome da estimativa"), "Muro");
    await usuario.click(screen.getByRole("button", { name: "Adicionar serviço" }));
    await usuario.type(screen.getByLabelText("Buscar no SINAPI"), "muro");
    await usuario.click(await screen.findByRole("button", { name: /CONCRETO DE MURO/ }));
    await usuario.type(screen.getByLabelText("Etapa"), "Estrutura");
    await usuario.type(screen.getByLabelText("Quantidade"), "10");
    await usuario.click(screen.getByRole("button", { name: "Adicionar" }));
    expect(screen.getByRole("heading", { name: "Estrutura" })).toBeInTheDocument();
    expect(screen.getByText("Informe o BDI")).toBeInTheDocument();
    await usuario.type(screen.getByLabelText("BDI (%)"), "25");
    await usuario.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(banco.gravado).toHaveLength(1));
    expect(banco.gravado[0]).toMatchObject({ nome: "Muro", resultado: { total: 8750, custoDireto: 7000 } });
  });

  it("confirma a premissa pendente de uma estimativa salva", async () => {
    banco.salva = {
      id: "e1",
      nome: "Fundação",
      cliente_nome: null,
      ficha: {
        modo: "escopo",
        uf: "SP",
        regime: "onerado",
        descricao: "",
        bdiPct: 20,
        linhas: [
          {
            id: "l1",
            etapa: "Fundação",
            descricao: "Aço",
            unidade: "kg",
            quantidade: 100,
            origem: "premissa",
            base: "padrão do escritório",
            precoSinapi: 10,
          },
        ],
      },
    };
    const usuario = userEvent.setup();
    abrir("/obras/estimativas/escopo/e1");
    await usuario.click(await screen.findByRole("button", { name: /Confirmar/ }));
    expect(screen.queryByRole("button", { name: /Confirmar/ })).not.toBeInTheDocument();
  });

  it("edita dados, monta item à mão, edita, remove e troca a folha", async () => {
    const usuario = userEvent.setup();
    abrir("/obras/estimativas/escopo/nova");
    await usuario.type(screen.getByLabelText("Cliente"), "Cliente");
    await usuario.type(screen.getByLabelText("O que será feito"), "Reforma");

    await usuario.click(screen.getByRole("button", { name: "Adicionar serviço" }));
    await usuario.type(screen.getByLabelText("Buscar no SINAPI"), "muro");
    await usuario.click(await screen.findByRole("button", { name: /CONCRETO DE MURO/ }));
    await usuario.click(screen.getByRole("button", { name: "Escrever à mão" }));
    await usuario.clear(screen.getByLabelText("Serviço"));
    await usuario.type(screen.getByLabelText("Serviço"), "Limpeza");
    await usuario.clear(screen.getByLabelText("Unidade"));
    await usuario.type(screen.getByLabelText("Unidade"), "vb");
    await usuario.type(screen.getByLabelText("Etapa"), "Serviços");
    await usuario.type(screen.getByLabelText("Quantidade"), "2");
    await usuario.type(screen.getByLabelText("Observação sobre a quantidade"), "duas visitas");
    await usuario.type(screen.getByLabelText("Preço próprio ou cotado (opcional)"), "5000");
    await usuario.click(screen.getByRole("button", { name: "Adicionar" }));
    expect(screen.getByText("Limpeza")).toBeInTheDocument();

    await usuario.click(screen.getByRole("button", { name: "Adicionar serviço" }));
    await usuario.click(screen.getByRole("button", { name: "Serviços" }));
    await usuario.click(screen.getByRole("button", { name: "Cancelar" }));

    await usuario.click(screen.getByRole("button", { name: "Editar Limpeza" }));
    await usuario.click(screen.getByLabelText("De onde veio a quantidade"));
    await usuario.click(await screen.findByRole("option", { name: "A definir" }));
    await usuario.click(screen.getByRole("button", { name: "Salvar", hidden: false }));
    expect(screen.getByText("Não orçada")).toBeInTheDocument();

    await usuario.click(screen.getByRole("switch"));
    await usuario.click(screen.getByLabelText("UF"));
    await usuario.click(await screen.findByRole("option", { name: "AC" }));

    // Sem nome não grava.
    await usuario.click(screen.getByRole("button", { name: "Salvar" }));
    expect(banco.gravado).toHaveLength(0);

    await usuario.click(screen.getByRole("button", { name: "Remover Limpeza" }));
    expect(screen.queryByText("Limpeza")).not.toBeInTheDocument();
  });

  it("segura o documento até confirmar a premissa e salva a versão ao baixar", async () => {
    banco.salva = {
      id: "e1",
      nome: "Fundação",
      cliente_nome: null,
      ficha: {
        modo: "escopo",
        uf: "SP",
        regime: "onerado",
        descricao: "",
        bdiPct: 20,
        linhas: [
          {
            id: "l1",
            etapa: "Fundação",
            descricao: "Aço",
            unidade: "kg",
            quantidade: 100,
            origem: "premissa",
            base: "padrão",
            precoSinapi: 10,
          },
        ],
      },
    };
    URL.createObjectURL = vi.fn(() => "blob:x");
    URL.revokeObjectURL = vi.fn();
    const usuario = userEvent.setup();
    abrir("/obras/estimativas/escopo/e1");
    const botao = await screen.findByRole("button", { name: "Documento do cliente" });
    expect(botao).toBeDisabled();
    await usuario.click(screen.getByRole("button", { name: /Confirmar/ }));
    await usuario.type(screen.getByLabelText("Não está incluído (um item por linha)"), "sondagem");
    await usuario.click(botao);
    expect(screen.getByRole("heading", { name: "Premissas consideradas" })).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Baixar PDF" }));
    await waitFor(() => expect(banco.versoes).toHaveLength(1));
    expect(banco.versoes[0]).toMatchObject({ estimativa_id: "e1", ficha: { exclusoes: ["sondagem"] } });
  });

  it("estimativa inexistente avisa", async () => {
    abrir("/obras/estimativas/escopo/x");
    expect(await screen.findByText("Estimativa não encontrada")).toBeInTheDocument();
  });

  it("recota pelo regime e deixa sem preço o que a UF não tem", async () => {
    const linha = {
      id: "l",
      etapa: "e",
      descricao: "d",
      unidade: "m3",
      quantidade: 1,
      origem: "informada" as const,
      precoSinapi: 700,
    };
    const lidas = await recotar([{ ...linha, codigo: 10 }, linha], "SP", "desonerado");
    expect(lidas.map((l) => l.precoSinapi)).toEqual([800, 700]);
    expect((await recotar([{ ...linha, codigo: 10 }], "AC", "onerado"))[0].precoSinapi).toBeNull();
  });
});
