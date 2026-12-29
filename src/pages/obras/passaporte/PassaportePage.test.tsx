import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { fake } from "@/pages/obras/testing/supabaseFake";
import { ambiente, foto, item, obraExemplo } from "@/lib/passaporte/exemplos.fixture";

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/pages/obras/testing/supabaseFake")).fake.supabase,
}));
const permissao = vi.hoisted(() => ({ edita: true }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ can: () => permissao.edita }) }));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ profile: { empresas: { nome: "Escritório", logo_url: null } } }),
}));
vi.mock("@/components/PilarPage", () => ({
  PilarPage: ({
    title,
    actions,
    children,
  }: {
    title: string;
    actions?: React.ReactNode;
    children: React.ReactNode;
  }) => (
    <main>
      <h1>{title}</h1>
      {actions}
      {children}
    </main>
  ),
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
const planta = vi.hoisted(() => ({ valor: null as unknown }));
vi.mock("@/pages/obras/hooks/usePlantaDaObra", () => ({ usePlantaDaObra: () => ({ data: planta.valor }) }));
const pdf = vi.hoisted(() => ({ gerar: vi.fn(), fotos: vi.fn() }));
vi.mock("@/lib/passaporte/pdf", () => ({ gerarPassaportePdf: pdf.gerar }));
vi.mock("@/lib/passaporte/fotos", () => ({
  carregarFotos: pdf.fotos,
  assinarFotos: async (paths: string[]) => new Map(paths.map((p) => [p, `https://x/${p}`])),
}));

import PassaportePage from "./index";
import "./Montagem"; // a página carrega sob demanda; aqui já fica pronta

const registros = [
  { id: "r2", obra_id: "o1", data_registro: "2026-12-10", fotos: ["solta.jpg"], status: "pronto" },
  {
    id: "r1",
    obra_id: "o1",
    data_registro: "2026-11-26",
    fotos: ["pia.jpg", "usada.jpg"],
    status: "pronto",
    antes_fechar: { o_que: "Parede da pia" },
  },
];

let tabelas: Record<string, unknown[]>;
let erroEm: string | null;

function montar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/obras/o1/passaporte"]}>
        <Routes>
          <Route path="/obras/:id/passaporte" element={<PassaportePage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}
const abrir = async (nome: RegExp) =>
  fireEvent.click(within(await screen.findByRole("navigation")).getByRole("button", { name: nome }));
const bloco = (nome: string) => within(screen.getByRole("region", { name: nome }));
const escolherNoMenu = async (linha: string, opcao: string) => {
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: `Mais ações de ${linha}` }));
  await user.click(await screen.findByRole("menuitem", { name: opcao }));
};

describe("Passaporte da obra", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    permissao.edita = true;
    planta.valor = null;
    erroEm = null;
    fake.reset();
    tabelas = {
      obra_passaporte_ambiente: [
        ambiente("a1", "Cozinha", { pavimento: "Térreo", area_m2: 18 }),
        ambiente("a2", "Varanda"),
      ],
      obra_passaporte_item: [
        item("equipe", "Hidráulica", { responsavel: "Hidro Souza" }),
        item("material", "Porcelanato", { ambiente_id: "a1", onde: "Piso", referencia: "Portobello" }),
        item("garantia", "Bancada", { ambiente_id: "a1", vale_ate: "2027-12-10" }),
      ],
      obra_passaporte_foto: [foto("f1", "a1", "usada.jpg", "Parede da pia")],
      obra_registro: registros,
    };
    fake.responder((c) => {
      if (erroEm === `${c.op}:${c.tabela}`) return { data: null, error: { message: "falhou" } };
      if (c.tabela === "obras") return { data: { id: "o1", empresa_id: "e1", ...obraExemplo }, error: null };
      if (c.op === "insert" && c.tabela === "obra_passaporte_ambiente") return { data: [{ id: "a1" }], error: null };
      if (c.op === "select" && tabelas[c.tabela]) return { data: tabelas[c.tabela], error: null };
      return undefined;
    });
  });

  it("lista os ambientes com o que cada um já tem", async () => {
    montar();
    const partes = within(await screen.findByRole("navigation"));
    expect(partes.getByRole("button", { name: /Cozinha/ })).toHaveTextContent("1 foto · 2 itens");
    expect(partes.getByRole("button", { name: /Varanda/ })).toHaveTextContent("Sem registro");
    expect(bloco("Quem fez").getByText("Hidro Souza")).toBeInTheDocument();
  });

  it("adiciona material no ambiente aberto", async () => {
    montar();
    await abrir(/Cozinha/);
    expect(bloco("Materiais usados").getByText("Piso · Portobello")).toBeInTheDocument();
    fireEvent.click(bloco("Materiais usados").getByRole("button", { name: "Adicionar" }));
    expect(screen.getByRole("button", { name: "Salvar" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Material"), { target: { value: " Tinta fosca " } });
    fireEvent.change(screen.getByLabelText("Marca e referência"), { target: { value: "Suvinil" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(fake.escritas("obra_passaporte_item")).toHaveLength(1));
    expect(fake.escritas("obra_passaporte_item")[0]).toMatchObject({
      op: "insert",
      payload: {
        tipo: "material",
        titulo: "Tinta fosca",
        onde: null,
        referencia: "Suvinil",
        ambiente_id: "a1",
        obra_id: "o1",
        ordem: 2,
      },
    });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("edita a garantia sem mandar tipo nem ambiente, e exclui com confirmação", async () => {
    montar();
    await abrir(/Cozinha/);
    await escolherNoMenu("Bancada", "Editar");
    fireEvent.change(await screen.findByLabelText("Quem responde"), { target: { value: "Marmoraria Silva" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(fake.escritas("obra_passaporte_item")).toHaveLength(1));
    expect(fake.escritas("obra_passaporte_item")[0]).toMatchObject({
      op: "update",
      payload: { titulo: "Bancada", responsavel: "Marmoraria Silva", vale_ate: "2027-12-10" },
    });
    expect(fake.escritas("obra_passaporte_item")[0].payload).not.toHaveProperty("tipo");

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await escolherNoMenu("Bancada", "Excluir");
    fireEvent.click(await screen.findByRole("button", { name: "Excluir" }));
    await waitFor(() => expect(fake.escritas("obra_passaporte_item").at(-1)?.op).toBe("delete"));
  });

  it("escolhe fotos: antes de fechar primeiro, sem repetir a usada, com a legenda do pedido", async () => {
    montar();
    await abrir(/Cozinha/);
    fireEvent.click(screen.getByRole("button", { name: "Escolher fotos" }));
    const opcoes = await screen.findAllByRole("button", { name: /^Foto / });
    expect(opcoes.map((o) => o.getAttribute("aria-label"))).toEqual([
      "Foto Parede da pia · 26/11/2026",
      "Foto 10/12/2026",
    ]);
    fireEvent.click(opcoes[0]);
    fireEvent.click(opcoes[1]);
    fireEvent.click(opcoes[1]);
    fireEvent.click(screen.getByRole("button", { name: "Adicionar 1" }));
    await waitFor(() => expect(fake.escritas("obra_passaporte_foto")).toHaveLength(1));
    expect(fake.escritas("obra_passaporte_foto")[0].payload).toEqual([
      { registro_id: "r1", path: "pia.jpg", legenda: "Parede da pia", obra_id: "o1", ambiente_id: "a1", ordem: 2 },
    ]);
  });

  it("muda a legenda ao sair do campo e tira a foto", async () => {
    montar();
    await abrir(/Cozinha/);
    const legenda = screen.getByLabelText("Legenda da foto");
    fireEvent.blur(legenda);
    expect(fake.escritas()).toHaveLength(0);
    fireEvent.change(legenda, { target: { value: "" } });
    fireEvent.blur(legenda);
    await waitFor(() => expect(fake.escritas("obra_passaporte_foto")[0]?.payload).toEqual({ legenda: null }));
    erroEm = "delete:obra_passaporte_foto";
    fireEvent.click(screen.getByRole("button", { name: /Tirar foto/ }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Não foi possível tirar a foto", expect.anything()));
  });

  it("capa: escolhe uma só, troca a que existe e tira", async () => {
    const primeira = montar();
    fireEvent.click(await screen.findByRole("button", { name: "Escolher foto" }));
    const opcoes = await screen.findAllByRole("button", { name: /^Foto / });
    fireEvent.click(opcoes[0]);
    fireEvent.click(opcoes[1]);
    expect(opcoes[0]).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(screen.getByRole("button", { name: "Usar na capa" }));
    await waitFor(() =>
      expect(fake.escritas("obra_passaporte_foto")[0]).toMatchObject({ op: "insert", payload: { path: "usada.jpg" } })
    );
    primeira.unmount();

    tabelas.obra_passaporte_foto = [foto("f0", null, "solta.jpg")];
    montar();
    fireEvent.click(await screen.findByRole("button", { name: "Trocar" }));
    fireEvent.click((await screen.findAllByRole("button", { name: /^Foto / }))[0]);
    fireEvent.click(screen.getByRole("button", { name: "Usar na capa" }));
    await waitFor(() =>
      expect(fake.escritas("obra_passaporte_foto").at(-1)).toMatchObject({
        op: "update",
        payload: { path: "pia.jpg", registro_id: "r1" },
      })
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Tirar" }));
    await waitFor(() => expect(fake.escritas("obra_passaporte_foto").at(-1)?.op).toBe("delete"));
  });

  it("traz da planta só o que falta", async () => {
    const comodo = (n: string) => ({ n, a: 10, x: 0, y: 0 });
    planta.valor = { obra: "o1", pavs: [{ nome: "Térreo", base: [], comodos: [comodo("Cozinha"), comodo("Sala")] }] };
    montar();
    fireEvent.click(await screen.findByRole("button", { name: "Trazer 1 da planta" }));
    await waitFor(() =>
      expect(fake.escritas("obra_passaporte_ambiente")[0]?.payload).toEqual([
        { nome: "Sala", pavimento: "Térreo", area_m2: 10, obra_id: "o1", ordem: 2 },
      ])
    );
  });

  it("cria ambiente e já abre", async () => {
    montar();
    fireEvent.click(await screen.findByRole("button", { name: "Ambiente" }));
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Lavabo" } });
    fireEvent.change(screen.getByLabelText("Área"), { target: { value: "2,5" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByRole("heading", { level: 2, name: "Cozinha" })).toBeInTheDocument();
    expect(fake.escritas("obra_passaporte_ambiente")[0].payload).toMatchObject([
      { nome: "Lavabo", pavimento: null, area_m2: 2.5, observacoes: null },
    ]);
  });

  it("edita e exclui o ambiente, e volta para a obra toda", async () => {
    montar();
    await abrir(/Cozinha/);
    await escolherNoMenu("Cozinha", "Editar nome, área e observações");
    fireEvent.change(await screen.findByLabelText("Observações"), { target: { value: "Sobrou tinta" } });
    erroEm = "update:obra_passaporte_ambiente";
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    erroEm = null;
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() =>
      expect(fake.escritas("obra_passaporte_ambiente").at(-1)?.payload).toMatchObject({ observacoes: "Sobrou tinta" })
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await escolherNoMenu("Cozinha", "Excluir");
    fireEvent.click(await screen.findByRole("button", { name: "Excluir" }));
    expect(await screen.findByRole("region", { name: "Foto da capa" })).toBeInTheDocument();
  });

  it("traz os fornecedores das etapas e avisa quando não há novo", async () => {
    tabelas.obra_frente = [{ nome: "Pintura", fornecedor: { nome: "Cores", telefone: "11 9" } }];
    montar();
    fireEvent.click(await screen.findByRole("button", { name: "Trazer das etapas" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("1 fornecedor adicionado"));
    expect(fake.escritas("obra_passaporte_item")[0].payload).toEqual([
      { titulo: "Pintura", responsavel: "Cores", contato: "11 9", tipo: "equipe", obra_id: "o1", ordem: 2 },
    ]);
    tabelas.obra_frente = [];
    fireEvent.click(screen.getByRole("button", { name: "Trazer das etapas" }));
    await waitFor(() => expect(toast.info).toHaveBeenCalled());
  });

  it("baixa o PDF com as fotos escolhidas", async () => {
    pdf.fotos.mockResolvedValue({ fotos: new Map(), capa: null });
    pdf.gerar.mockResolvedValue(new Blob(["x"]));
    URL.createObjectURL = vi.fn(() => "blob:x");
    URL.revokeObjectURL = vi.fn();
    const clicar = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    montar();
    const baixar = await screen.findByRole("button", { name: "Baixar PDF" });
    await waitFor(() => expect(baixar).toBeEnabled());
    fireEvent.click(baixar);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Passaporte baixado"));
    expect(pdf.fotos).toHaveBeenCalledWith(["usada.jpg"], null, undefined);
    expect(clicar).toHaveBeenCalled();
    clicar.mockRestore();
  });

  it("foto que não abre: avisa e não baixa", async () => {
    pdf.fotos.mockRejectedValue(new Error("Foto não abriu"));
    montar();
    const baixar = await screen.findByRole("button", { name: "Baixar PDF" });
    await waitFor(() => expect(baixar).toBeEnabled());
    fireEvent.click(baixar);
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Não foi possível gerar o passaporte", expect.anything())
    );
    expect(pdf.gerar).not.toHaveBeenCalled();
  });

  it("quem só vê baixa o PDF, mas não muda nada", async () => {
    permissao.edita = false;
    montar();
    await abrir(/Cozinha/);
    expect(screen.getByRole("button", { name: "Baixar PDF" })).toBeInTheDocument();
    expect(screen.getByText("Parede da pia")).toBeInTheDocument();
    for (const nome of ["Adicionar", "Escolher fotos", "Ambiente"])
      expect(screen.queryByRole("button", { name: nome })).not.toBeInTheDocument();
  });

  it("erro ao carregar oferece tentar de novo", async () => {
    erroEm = "select:obra_passaporte_item";
    montar();
    expect(await screen.findByRole("alert")).toHaveTextContent("Não deu para carregar o passaporte.");
    erroEm = null;
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByRole("navigation")).toBeInTheDocument();
  });
});
