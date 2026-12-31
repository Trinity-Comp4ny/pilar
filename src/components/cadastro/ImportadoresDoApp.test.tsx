import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// O chat só escolhe o importador e entrega o arquivo: conferir e gravar são do diálogo da tela.

type Props = Record<string, unknown> & { arquivoInicial: File };
const falso = vi.hoisted(() => (nome: string) => (p: Props) => (
  <button onClick={() => ((p.onImported ?? p.onImportado) as () => void)()}>
    {[nome, p.tipo ?? p.tipoInicial, p.arquivoInicial.name, p.existentes].filter(Boolean).join(" ")}
  </button>
));
vi.mock("@/components/ImportarContatosDialog", () => ({ ImportarContatosDialog: falso("contatos") }));
vi.mock("@/pages/financeiro/components/ImportarLancamentosDialog", () => ({
  ImportarLancamentosDialog: falso("lancamentos"),
}));
vi.mock("@/pages/projetos/components/ImportarProjetosDialog", () => ({ ImportarProjetosDialog: falso("projetos") }));
vi.mock("@/hooks/useFluxosDisciplinas", () => ({ useFluxosDisciplinas: () => ({ data: [] }) }));
vi.mock("./nomesDosProjetos", () => ({ nomesDosProjetos: async () => ["Casa Lima"] }));

import { ImportadorDoApp, type TipoDeImportacao } from "./ImportadoresDoApp";

const onImportado = vi.fn();
const montar = (tipo: TipoDeImportacao, nome: string) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ImportadorDoApp tipo={tipo} arquivo={new File(["x"], nome)} onFechar={vi.fn()} onImportado={onImportado} />
    </QueryClientProvider>
  );

beforeEach(() => vi.clearAllMocks());

describe("ImportadorDoApp", () => {
  it.each<[TipoDeImportacao, string, string]>([
    ["clientes", "a.csv", "contatos clientes a.csv"],
    ["fornecedores", "a.csv", "contatos fornecedores a.csv"],
    ["lancamentos", "dezembro.ofx", "lancamentos extrato dezembro.ofx"],
    ["lancamentos", "extrato-dezembro.csv", "lancamentos extrato extrato-dezembro.csv"],
    ["lancamentos", "fatura.pdf", "lancamentos fatura fatura.pdf"],
    ["lancamentos", "gastos.xlsx", "lancamentos planilha gastos.xlsx"],
    ["projetos", "p.xlsx", "projetos p.xlsx Casa Lima"],
  ])("%s com %s", async (tipo, nome, esperado) => {
    montar(tipo, nome);
    fireEvent.click(await screen.findByRole("button", { name: esperado }));
    expect(onImportado).toHaveBeenCalled();
  });
});
