import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { AvisoNaoEquivalente } from "./AvisoNaoEquivalente";

describe("AvisoNaoEquivalente", () => {
  it("lista as diferenças, orienta quem pode editar e some quando nada diverge", () => {
    const { rerender, container } = render(<AvisoNaoEquivalente diferencas={["Unidades diferentes."]} editavel />);
    expect(screen.getByRole("note")).toHaveTextContent("As propostas não são equivalentes");
    expect(screen.getByText(/Edite a proposta/)).toBeInTheDocument();
    rerender(<AvisoNaoEquivalente diferencas={["Unidades diferentes."]} editavel={false} />);
    expect(screen.queryByText(/Edite a proposta/)).not.toBeInTheDocument();
    rerender(<AvisoNaoEquivalente diferencas={[]} editavel />);
    expect(container).toBeEmptyDOMElement();
  });
});
