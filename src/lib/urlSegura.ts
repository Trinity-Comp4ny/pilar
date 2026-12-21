/**
 * Link digitado ou vindo de fora que vira `<a href>`: só http(s) passa.
 * `javascript:`, `data:` e afins voltam `null`. Sem esquema ("drive.google.com/x"), assume https.
 * A CSP do app já barra `javascript:`, mas o dado fica salvo e o link é aberto por outra pessoa
 * (cliente no portal), então a checagem existe na entrada e na hora de desenhar o link.
 */
export function urlHttp(valor: string | null | undefined): string | null {
  const texto = (valor ?? "").trim();
  if (!texto || /\s/.test(texto)) return null;
  const comEsquema = /^[a-z][a-z0-9+.-]*:/i.test(texto) && !/^[^/]+:\d+(\/|$)/.test(texto);
  try {
    const url = new URL(comEsquema ? texto : `https://${texto}`);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}
