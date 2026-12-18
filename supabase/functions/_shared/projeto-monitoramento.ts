/**
 * Metadados de fontes externas: evidência, nunca conclusão da disciplina.
 * Uma leitura inicial estabelece baseline; uma leitura incompleta não altera
 * o baseline. O chamador deve isolar por empresa, projeto, fonte e vínculo.
 */
export type EvidenciaArquivo = {
  id: string;
  nome: string;
  modificado_em: string | null;
  versao: string | null;
};
export type LeituraArquivos = { completa: boolean; arquivos: EvidenciaArquivo[] };
export type MudancaArquivo = { tipo: "novo" | "modificado"; arquivo: EvidenciaArquivo };
type Dados = Record<string, unknown>;
function objeto(v: unknown): Dados {
  return v !== null && typeof v === "object" && !Array.isArray(v) ? v as Dados : {};
}
function texto(v: unknown, max = 1024): string | null {
  return typeof v === "string" && v.length > 0 && v.length <= max ? v : null;
}
function instante(v: unknown): string | null {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}T/.test(v)) return null;
  const ms = Date.parse(v);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}
export function evidenciaAutodesk(raw: unknown): EvidenciaArquivo | null {
  const item = objeto(raw);
  if (item.type !== "items") return null;
  const id = texto(item.id);
  const a = objeto(item.attributes);
  const nome = texto(a.displayName) ?? texto(a.name);
  if (!id || !nome) return null;
  const tip = objeto(objeto(objeto(item.relationships).tip).data);
  return { id, nome, modificado_em: instante(a.lastModifiedTime), versao: texto(tip.id) };
}
export function evidenciaDrive(raw: unknown): EvidenciaArquivo | null {
  const item = objeto(raw);
  if (typeof item.mimeType !== "string" || item.mimeType === "application/vnd.google-apps.folder" || item.mimeType === "application/vnd.google-apps.shortcut") return null;
  const id = texto(item.id);
  const nome = texto(item.name);
  if (!id || !nome) return null;
  return { id, nome, modificado_em: instante(item.modifiedTime), versao: texto(item.version) };
}
export function compararArquivos(anterior: LeituraArquivos | null, atual: LeituraArquivos): {
  mudancas: MudancaArquivo[];
  baseline: LeituraArquivos | null;
} {
  // Paginação incompleta, erro ou ausência de permissão não é evidência de mudança.
  if (!atual.completa || new Set(atual.arquivos.map(a => a.id)).size !== atual.arquivos.length) {
    return { mudancas: [], baseline: anterior };
  }
  if (!anterior?.completa) return { mudancas: [], baseline: atual };
  const conhecidos = new Map(anterior.arquivos.map(a => [a.id, a]));
  const mudancas: MudancaArquivo[] = [];
  for (const a of atual.arquivos) {
    const b = conhecidos.get(a.id);
    if (!b) mudancas.push({ tipo: "novo", arquivo: a });
    else if (
      a.nome !== b.nome ||
      (a.versao && b.versao && a.versao !== b.versao) ||
      (a.modificado_em && b.modificado_em && a.modificado_em > b.modificado_em)
    ) mudancas.push({ tipo: "modificado", arquivo: a });
  }
  // Não inferir exclusão: mudança de acesso, filtro ou caminho tem o mesmo sintoma.
  // Guardar itens já conhecidos evita anunciar como novo um item que volta a ser visível.
  for (const a of atual.arquivos) conhecidos.set(a.id, a);
  return { mudancas, baseline: { completa: true, arquivos: [...conhecidos.values()] } };
}
