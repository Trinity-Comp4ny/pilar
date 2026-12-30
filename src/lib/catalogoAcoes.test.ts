import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CATALOGO } from "../../supabase/functions/_shared/catalogo-acoes";

const ler = (p: string) => readFileSync(p, "utf8");
const trecho = (texto: string, de: string, ate: string) => texto.split(de)[1].split(ate)[0];
const nomes = (texto: string) => [...texto.matchAll(/"([a-z_]+)"/g)].map((m) => m[1]);
const ordenar = (l: string[]) => [...new Set(l)].sort();

const schemas = ler("supabase/functions/ai-chat/schemas.ts");
// "registro" é a porta das ações que o chat faz pelo mecanismo do conector, listadas uma a uma em registrar.ts.
const pelaPorta = nomes(
  trecho(ler("supabase/functions/ai-chat/registrar.ts"), "export const ACOES_DO_CHAT = [", "] as const")
);
const doChat = [
  ...["ENTIDADES_CRIAVEIS", "OPERACOES"]
    .flatMap((lista) => nomes(trecho(schemas, `export const ${lista} = [`, "] as const")))
    .filter((n) => n !== "nao_suportada" && n !== "registro"),
  ...pelaPorta,
];

const cadastro = ler("supabase/functions/mcp/ferramenta-cadastro.ts");
const acoesDoCadastro = [
  ...trecho(cadastro, "export const ACOES = {", "} as const satisfies").matchAll(/^ {2}([a-z_]+):/gm),
].map((m) => m[1]);
// Ferramentas de escrita próprias. As genéricas (preparar_cadastro, confirmar_mudanca) não são uma ação.
const ferramentas = readdirSync("supabase/functions/mcp")
  .filter((f) => /^ferramenta.*\.ts$/.test(f) && !f.endsWith(".test.ts"))
  .flatMap((f) => [...ler(`supabase/functions/mcp/${f}`).matchAll(/"(preparar_[a-z_]+)"/g)].map((m) => m[1]))
  .filter((n) => n !== "preparar_cadastro");

describe("catálogo de ações do chat e do conector", () => {
  it("tem tudo o que o chat faz, e nada a mais", () => {
    expect(ordenar(CATALOGO.flatMap((a) => a.chat))).toEqual(ordenar(doChat));
  });

  it("tem tudo o que o conector faz, e nada a mais", () => {
    expect(ordenar(CATALOGO.flatMap((a) => a.conector))).toEqual(ordenar([...acoesDoCadastro, ...ferramentas]));
  });

  it("toda diferença entre os dois tem motivo", () => {
    const semMotivo = CATALOGO.filter((a) => (!a.chat.length || !a.conector.length) && !a.falta);
    expect(semMotivo.map((a) => a.rotulo)).toEqual([]);
  });

  it("o banco aceita as mesmas ações que o conector anuncia", () => {
    const pasta = "supabase/migrations";
    const ultima = readdirSync(pasta)
      .sort()
      .map((f) => ler(`${pasta}/${f}`))
      .filter((sql) => /FUNCTION public\.mcp_acao_def/.test(sql))
      .pop()!;
    const noBanco = [...ultima.matchAll(/^ {4}\('([a-z_]+)', '\{"dominio"/gm)].map((m) => m[1]);
    expect(ordenar(noBanco)).toEqual(ordenar(acoesDoCadastro));
  });
});
