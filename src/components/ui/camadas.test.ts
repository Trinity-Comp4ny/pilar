import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// A lista do Select é portada para o body: quem decide se ela aparece é o z-index.
const camada = (arquivo: string, ancora: string) => {
  const codigo = readFileSync(`src/components/ui/${arquivo}`, "utf8");
  const achado = codigo.match(new RegExp(`"(?:relative )?z-(\\d+) ${ancora}`));
  if (!achado) throw new Error(`z-index não encontrado em ${arquivo}`);
  return Number(achado[1]);
};

describe("camadas de sobreposição", () => {
  it("Select abre acima do Popover (mês/ano do calendário)", () => {
    expect(camada("select.tsx", "max-h-96")).toBeGreaterThan(camada("popover.tsx", "w-72"));
  });
});
