import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// As telas de entrada têm um visual só (o pilar, sem vídeo) e não repetem o discurso antigo (BEZ-401).

const TELAS_DE_ENTRADA = [
  "src/pages/Login.tsx",
  "src/pages/Signup.tsx",
  "src/pages/ForgotPassword.tsx",
  "src/pages/PasswordReset.tsx",
  "src/pages/MfaSetupPage.tsx",
  "src/pages/MfaChallengePage.tsx",
  "src/pages/ProfileSetup.tsx",
  "src/pages/CompanySetup.tsx",
  "src/pages/cliente/ClienteLogin.tsx",
  "src/pages/campo/CampoLogin.tsx",
  "src/pages/cliente/ClienteConvite.tsx",
  "src/pages/campo/CampoConvite.tsx",
  "src/pages/convidado/EsqueciSenhaConvidado.tsx",
];

const raiz = process.cwd();

function fontes(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) return fontes(caminho);
    return /\.tsx?$/.test(nome) && !/\.test\.tsx?$/.test(nome) ? [caminho] : [];
  });
}

describe("telas de entrada", () => {
  it.each(TELAS_DE_ENTRADA)("%s usa o pilar, sem vídeo", (rel) => {
    const fonte = readFileSync(join(raiz, rel), "utf8");
    expect(fonte).toMatch(/<(AuthShell|PainelPilar)\b/);
    expect(fonte).not.toContain("<video");
  });

  it("o login diz a frase da marca", () => {
    expect(readFileSync(join(raiz, "src/pages/Login.tsx"), "utf8")).toContain(
      "Gestão para quem entrega projetos e obras."
    );
  });

  it("o discurso antigo não aparece mais em nenhuma tela", () => {
    const antigo = [
      "alicerce onde grandes empresas",
      "Controle Financeiro Integrado",
      "CRM e Relacionamento",
      "Uma empresa bem configurada vira processo",
      "Antes do primeiro dashboard",
    ];
    const achados = fontes(join(raiz, "src")).flatMap((f) => {
      const texto = readFileSync(f, "utf8");
      return antigo.filter((a) => texto.includes(a)).map((a) => `${f}: ${a}`);
    });
    expect(achados).toEqual([]);
  });
});
