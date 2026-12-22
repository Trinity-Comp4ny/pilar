import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";

/**
 * `virtual:rotulos-ui`: os textos FIXOS da interface (escritos no código), lidos no build.
 *
 * O PostHog precisa saber em qual botão a pessoa clicou, mas botão também mostra dado de
 * cliente ("Abrir projeto Residência Silva"). Um rótulo que está escrito no código não é dado
 * de ninguém, então só esses saem do navegador (ver src/lib/posthogApp.ts). Gerado no build de
 * propósito: botão novo entra sozinho, sem lista para manter.
 */
const PADROES = [
  // Atributos: aria-label="Fechar", title="Exportar"
  /\b(?:aria-label|title|label|\w+Label|\w+Message)=\{?"([^"\n{}]{2,60})"/g,
  // Objetos: { label: "Clientes" }, { title: "Fluxo de caixa" }
  /\b(?:label|title|titulo|rotulo|\w+Label)\s*:\s*"([^"\n]{2,60})"/g,
  // Avisos: toast.error("Não foi possível salvar")
  /\btoast\.\w+\(\s*"([^"\n]{2,60})"/g,
  // Texto em JSX: <Button>Novo projeto</Button>
  />\s*([^<>{}=;()]{2,60}?)\s*</g,
  // Ternário: {aberto ? "Recolher" : "Expandir"}
  /[?:]\s*"([A-ZÀ-Ú][^"\n]{1,59})"/g,
];

/** Mock, seed e teste têm nome de gente e de cliente inventado: ficam de fora. */
const IGNORAR = /\.test\.tsx?$|(^|[\\/])(test|mocks?|__mocks__)[\\/]|mock|seed|types\.ts$/i;

export function extrairRotulos(codigo: string): string[] {
  return PADROES.flatMap((re) => [...codigo.matchAll(re)].map((m) => m[1].replace(/\s+/g, " ").trim())).filter((r) =>
    /\p{L}{2}/u.test(r)
  );
}

export function lerRotulos(raiz: string): string[] {
  const rotulos = new Set<string>();
  for (const arquivo of readdirSync(raiz, { recursive: true, encoding: "utf8" })) {
    if (!/\.tsx?$/.test(arquivo) || IGNORAR.test(arquivo)) continue;
    for (const r of extrairRotulos(readFileSync(path.join(raiz, arquivo), "utf8"))) rotulos.add(r);
  }
  return [...rotulos].sort();
}

export function rotulosUi(raiz: string): Plugin {
  const ID = "virtual:rotulos-ui";
  return {
    name: "pilar-rotulos-ui",
    resolveId: (id) => (id === ID ? `\0${ID}` : undefined),
    load: (id) => (id === `\0${ID}` ? `export default ${JSON.stringify(lerRotulos(raiz))};` : undefined),
  };
}
