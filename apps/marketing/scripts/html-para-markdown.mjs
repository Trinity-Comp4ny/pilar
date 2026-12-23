// Versão em Markdown de uma página pré-renderizada, para quem pede `Accept: text/markdown`.
// Sai do mesmo <main> que o visitante vê, então não há segunda cópia do texto para manter.
// `data-cena` marca desenho de produto com dado de exemplo, que um agente leria como fato.

const FORA =
  "script,style,svg,canvas,button,form,input,select,textarea,noscript,[aria-hidden=true],[inert],[data-cena]";
const BLOCOS = new Set(
  "ADDRESS ARTICLE ASIDE DETAILS DIV DL DT DD FIGURE FIGCAPTION FOOTER HEADER LI MAIN NAV OL P SECTION SUMMARY TABLE TR UL BLOCKQUOTE".split(
    " "
  )
);

const limpar = (texto) => texto.replace(/[ \t\r\n\u00a0]+/g, " ");

function converter(no, base) {
  if (no.nodeType === 3) return limpar(no.textContent);
  if (no.nodeType !== 1) return "";
  const filhos = [...no.childNodes].map((f) => converter(f, base)).join("");
  const texto = limpar(filhos).trim();
  const titulo = no.tagName.match(/^H([1-6])$/);
  if (titulo) return texto ? `\n\n${"#".repeat(Number(titulo[1]))} ${texto}\n\n` : "";
  if (no.tagName === "A") {
    const href = no.getAttribute("href");
    return texto && href ? ` [${texto}](${new URL(href, base).href}) ` : filhos;
  }
  if (no.tagName === "LI") return texto ? `\n- ${texto.replace(/#{1,6} /g, "")}` : "";
  if (no.tagName === "BR") return " ";
  if (BLOCOS.has(no.tagName)) return `\n\n${filhos}\n\n`;
  // <span> vizinhos sem espaço no HTML (flex com gap) não podem grudar as palavras.
  return ` ${filhos} `;
}

// No FAQ as respostas fechadas não estão no DOM: saem do FAQPage que a própria página publica.
function perguntas(documento) {
  const blocos = [...documento.querySelectorAll('script[type="application/ld+json"]')].map((s) =>
    JSON.parse(s.textContent)
  );
  const faq = blocos.find((b) => b["@type"] === "FAQPage");
  if (!faq) return "";
  return faq.mainEntity.map((q) => `### ${q.name}\n\n${q.acceptedAnswer.text}`).join("\n\n");
}

/** `documento` é o DOM da página pronta; `base` é a URL dela. */
export function paginaEmMarkdown(documento, base) {
  const main = documento.querySelector("main");
  if (!main) throw new Error(`${base}: página sem <main>, não há o que converter`);
  const copia = main.cloneNode(true);
  copia.querySelectorAll(FORA).forEach((el) => el.remove());
  const corpo = converter(copia, base)
    .split("\n")
    .map((linha) =>
      linha
        .replace(/ {2,}/g, " ")
        .replace(/ ([,.;:!?])(?=\s|$)/g, "$1")
        .trim()
    )
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^(- .*)\n\n(?=- )/gm, "$1\n")
    .trim();
  const descricao = documento.querySelector('meta[name="description"]')?.getAttribute("content");
  const origem = new URL("/", base).origin;
  return [
    descricao ? `> ${descricao}` : "",
    corpo,
    perguntas(documento),
    "---",
    new URL(base).pathname === "/" ? "Os valores citados na demonstração são de exemplo, não de clientes." : "",
    `Mais: [llms.txt](${origem}/llms.txt) · [conteúdo completo](${origem}/llms-full.txt) · [planos em texto](${origem}/pricing.md) · [sitemap](${origem}/sitemap.xml)`,
  ]
    .filter(Boolean)
    .join("\n\n")
    .concat("\n");
}
