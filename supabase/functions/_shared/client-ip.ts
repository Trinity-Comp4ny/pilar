/**
 * IP do cliente para rate limit, auditoria e Turnstile.
 *
 * `x-forwarded-for` e `x-real-ip` chegam com o que o cliente mandou: quem manda
 * `X-Forwarded-For: <qualquer coisa>` escolhe o primeiro hop e ganha um balde de rate limit novo a
 * cada chamada (pentest 20/12/2026, F1/F2/F7). `cf-connecting-ip` é escrito pelo Cloudflare, que
 * descarta o valor do cliente, então vale primeiro. Sem ele cai no comportamento antigo.
 */
export function clientIp(req: Request): string | null {
  const cf = req.headers.get("cf-connecting-ip")?.trim();
  if (cf) return cf;
  const real = req.headers.get("x-real-ip")?.trim();
  if (real) return real;
  const primeiro = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return primeiro || null;
}
