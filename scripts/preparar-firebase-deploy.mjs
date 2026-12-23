// Escreve o firebase.json de uma publicação a partir do firebase.*.json gerado.
// Uso (na pasta do site): node scripts/preparar-firebase-deploy.mjs <firebase.*.json>
// Lê SITE_ID, CANAL e ALVO do ambiente.
//
// O Firebase não condiciona header por host, e o mesmo firebase.app.json atende staging e
// produção. Por isso o noindex entra aqui: só no app e só quando o canal não é `live`.
import { readFileSync, writeFileSync } from "node:fs";

const [entrada] = process.argv.slice(2);
const { SITE_ID, CANAL, ALVO, MARKDOWN_SERVICE, MARKDOWN_REGION } = process.env;
if (!entrada || !SITE_ID || !CANAL || !ALVO) {
  console.error("Informe o firebase.*.json e as variáveis SITE_ID, CANAL e ALVO.");
  process.exit(2);
}

const config = JSON.parse(readFileSync(entrada, "utf8"));
// O id do site entra aqui para o repo não carregar o id do projeto.
config.hosting.site = SITE_ID;

if (ALVO === "app" && CANAL !== "live") {
  const base = config.hosting.headers.find((h) => h.source === "**");
  if (!base) throw new Error(`${entrada}: regra de header "**" ausente, o noindex não seria aplicado.`);
  base.headers.push({ key: "X-Robots-Tag", value: "noindex, nofollow" });
}

// Só quando o serviço de Markdown está ligado: a home e as URLs inexistentes vão para o
// Cloud Run. Arquivo estático tem prioridade sobre rewrite, por isso os dois ficam de fora.
if (ALVO === "marketing" && MARKDOWN_SERVICE) {
  config.hosting.ignore = ["firebase.json", "index.html", "404.html"];
  config.hosting.rewrites = [
    {
      source: "**",
      run: { serviceId: MARKDOWN_SERVICE, region: MARKDOWN_REGION || "southamerica-east1", pinTag: true },
    },
  ];
}

writeFileSync("firebase.json", JSON.stringify(config, null, 2) + "\n");
