import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { ModeloDiarioDeObra } from "./ModeloDiarioDeObra";

describe("modelo de diário de obra", () => {
  it("oferece Word, Excel e PDF, e os arquivos existem em public/", () => {
    render(
      <MemoryRouter>
        <ModeloDiarioDeObra />
      </MemoryRouter>
    );
    for (const rotulo of ["Baixar em Word", "Baixar em Excel", "Baixar em PDF"]) {
      const href = screen.getByRole("link", { name: rotulo }).getAttribute("href")!;
      expect(existsSync(resolve(process.cwd(), "apps/marketing/public", `.${href}`)), href).toBe(true);
    }
  });
});
