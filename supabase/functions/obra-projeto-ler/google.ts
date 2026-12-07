// Dispara o job do leitor no Cloud Run (ADR 0067) com uma conta de serviço que só pode executá-lo.

export type ContaGoogle = { client_email: string; private_key: string };

const base64url = (dados: Uint8Array | string) => {
  const bytes = typeof dados === "string" ? new TextEncoder().encode(dados) : dados;
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
};

export async function assinarJwt(conta: ContaGoogle, agora = Math.floor(Date.now() / 1000)) {
  const pem = conta.private_key.replace(/-----[^-]+-----|\s/g, "");
  const chave = await crypto.subtle.importKey(
    "pkcs8",
    Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const corpo = `${base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${base64url(
    JSON.stringify({
      iss: conta.client_email,
      scope: "https://www.googleapis.com/auth/cloud-platform",
      aud: "https://oauth2.googleapis.com/token",
      iat: agora,
      exp: agora + 600,
    })
  )}`;
  const assinatura = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", chave, new TextEncoder().encode(corpo));
  return `${corpo}.${base64url(new Uint8Array(assinatura))}`;
}

/** Sem overrides de propósito: quem tiver a chave não consegue trocar o ambiente do job. */
export async function executarJob(conta: ContaGoogle, job: string, buscar: typeof fetch = fetch) {
  const token = await buscar("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: await assinarJwt(conta),
    }),
  });
  if (!token.ok) throw new Error(`token do Google: ${token.status}`);
  const { access_token } = await token.json();
  const resposta = await buscar(`https://run.googleapis.com/v2/${job}:run`, {
    method: "POST",
    headers: { Authorization: `Bearer ${access_token}`, "Content-Type": "application/json" },
    body: "{}",
  });
  if (!resposta.ok) throw new Error(`execução do job: ${resposta.status}`);
}
