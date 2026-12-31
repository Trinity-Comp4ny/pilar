/** O mesmo critério do atributo `accept`: o navegador só o aplica no seletor, não no que é solto. */
export function arquivoAceito(arquivo: File, accept: string | undefined): boolean {
  const regras = (accept ?? "")
    .split(",")
    .map((r) => r.trim().toLowerCase())
    .filter(Boolean);
  if (regras.length === 0) return true;
  const nome = arquivo.name.toLowerCase();
  const tipo = arquivo.type.toLowerCase();
  return regras.some((r) => {
    if (r.startsWith(".")) return nome.endsWith(r);
    if (r.endsWith("/*")) return tipo.startsWith(r.slice(0, -1));
    return tipo === r;
  });
}
