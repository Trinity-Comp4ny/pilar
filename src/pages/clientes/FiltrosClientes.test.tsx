import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FiltrosClientes } from "./FiltrosClientes";

const VALOR = { tipo: "all", origem: "all", projeto: "all" as const, portal: "all" as const };

describe("FiltrosClientes", () => {
  it("escolhe cada filtro e limpa tudo", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<FiltrosClientes valor={{ ...VALOR, tipo: "PF" }} origens={["site"]} onChange={onChange} />);
    await user.click(screen.getByRole("button", { name: /Filtros/ }));
    await user.click(screen.getByRole("button", { name: "Empresa" }));
    expect(onChange).toHaveBeenLastCalledWith({ ...VALOR, tipo: "PJ" });
    await user.click(screen.getByRole("button", { name: "site" }));
    expect(onChange).toHaveBeenLastCalledWith({ ...VALOR, tipo: "PF", origem: "site" });
    await user.click(screen.getByRole("button", { name: "Com projeto" }));
    expect(onChange).toHaveBeenLastCalledWith({ ...VALOR, tipo: "PF", projeto: "com" });
    await user.click(screen.getByRole("button", { name: "Sem portal" }));
    expect(onChange).toHaveBeenLastCalledWith({ ...VALOR, tipo: "PF", portal: "sem" });
    await user.click(screen.getByRole("button", { name: /Limpar/ }));
    expect(onChange).toHaveBeenLastCalledWith(VALOR);
  });
});
