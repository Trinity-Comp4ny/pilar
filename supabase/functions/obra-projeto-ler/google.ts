// Dispara o job do leitor no Cloud Run (ADR 0067) sem chave guardada: o Google troca o login do
// Pilar por um token (Workload Identity Federation) que só pode executar o job.

export async function executarJob(login: string, provedor: string, job: string, buscar: typeof fetch = fetch) {
  const troca = await buscar("https://sts.googleapis.com/v1/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      audience: `//iam.googleapis.com/${provedor}`,
      grantType: "urn:ietf:params:oauth:grant-type:token-exchange",
      requestedTokenType: "urn:ietf:params:oauth:token-type:access_token",
      scope: "https://www.googleapis.com/auth/cloud-platform",
      subjectTokenType: "urn:ietf:params:oauth:token-type:jwt",
      subjectToken: login,
    }),
  });
  if (!troca.ok) throw new Error(`token do Google: ${troca.status}`);
  const { access_token } = await troca.json();
  // sem overrides: o papel não permite trocar o ambiente do job
  const resposta = await buscar(`https://run.googleapis.com/v2/${job}:run`, {
    method: "POST",
    headers: { Authorization: `Bearer ${access_token}`, "Content-Type": "application/json" },
    body: "{}",
  });
  if (!resposta.ok) throw new Error(`execução do job: ${resposta.status}`);
}
