/** Limite de bytes antes de decodificar/parsear, inclusive sem Content-Length. */
export const MAX_CORPO_MCP = 64 * 1024;

export type EntradaMcp = { tipo: "ok"; corpo: unknown } | { tipo: "grande" };

export async function lerCorpoMcp(req: Request): Promise<EntradaMcp> {
  const tamanho = req.headers.get("content-length");
  if (tamanho !== null && Number(tamanho) > MAX_CORPO_MCP) return { tipo: "grande" };
  if (!req.body) return { tipo: "ok", corpo: null };
  const leitor = req.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let texto = "";
  try {
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_CORPO_MCP) {
        await leitor.cancel().catch(() => undefined);
        return { tipo: "grande" };
      }
      texto += decoder.decode(value, { stream: true });
    }
    texto += decoder.decode();
    return { tipo: "ok", corpo: JSON.parse(texto) };
  } catch {
    return { tipo: "ok", corpo: null };
  } finally {
    leitor.releaseLock();
  }
}
