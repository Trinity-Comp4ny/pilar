// Escreve o firebase.json de uma publicação a partir do firebase.*.json gerado.
// Uso (na pasta do site): node scripts/preparar-firebase-deploy.mjs <firebase.*.json>
// Lê SITE_ID, CANAL e ALVO do ambiente.
//
// O Firebase não condiciona header por host, e o mesmo firebase.app.json atende staging e
// produção. Por isso o noindex entra aqui: só no app e só quando o canal não é `live`.
import { readFileSync, writeFileSync } from "node:fs";

const [entrada] = process.argv.slice(2);
const { SITE_ID, CANAL, ALVO } = process.env;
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

writeFileSync("firebase.json", JSON.stringify(config, null, 2) + "\n");
