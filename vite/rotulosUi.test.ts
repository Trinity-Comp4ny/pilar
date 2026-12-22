import path from "node:path";
import { describe, expect, it } from "vitest";
import { extrairRotulos, lerRotulos } from "./rotulosUi";

describe("rótulos fixos da interface", () => {
  it("lê texto, atributo, objeto, aviso e ternário, e ignora valor dinâmico", () => {
    const codigo = `
      <Button aria-label="Fechar painel">
        Novo projeto
      </Button>
      <Button>{cliente.nome}</Button>
      <Button aria-label={\`Abrir \${cliente.nome}\`} />
      const item = { label: "Fluxo de caixa" };
      toast.error("Não foi possível salvar");
      {aberto ? "Recolher" : "Expandir"}`;
    const rotulos = extrairRotulos(codigo);
    expect(rotulos).toEqual(
      expect.arrayContaining([
        "Fechar painel",
        "Novo projeto",
        "Fluxo de caixa",
        "Não foi possível salvar",
        "Recolher",
        "Expandir",
      ])
    );
    expect(rotulos.join()).not.toContain("cliente");
  });

  it("acha os botões e o menu reais do app", () => {
    const rotulos = lerRotulos(path.join(process.cwd(), "src"));
    expect(rotulos).toEqual(expect.arrayContaining(["Novo projeto", "Clientes", "Cancelar", "Salvar"]));
  });
});
