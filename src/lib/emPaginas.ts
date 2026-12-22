const PAGINA = 1000;

/**
 * Lê todas as linhas de uma consulta. A API devolve no máximo 1.000 por vez e não avisa que cortou:
 * uma soma feita sobre a primeira página sai menor que o real. A consulta precisa de ordem estável.
 */
export async function emPaginas<T>(
  consulta: (de: number, ate: number) => PromiseLike<{ data: T[] | null; error: Error | null }>
): Promise<T[]> {
  const todas: T[] = [];
  for (let de = 0; ; de += PAGINA) {
    const { data, error } = await consulta(de, de + PAGINA - 1);
    if (error) throw error;
    todas.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGINA) return todas;
  }
}
