// Conta desativada ou empresa suspensa/arquivada não age por edge function, mesmo
// com token ainda válido. A exportação de dados fica de fora de propósito: o admin
// leva a cópia dele mesmo suspenso (LGPD art. 18).

type Perfil = {
  role?: string | null;
  desativado_em?: string | null;
  empresas?: { status?: string | null } | null;
} | null;

type Leitor = {
  from(tabela: "profiles"): {
    select(colunas: string): {
      eq(coluna: "id", valor: string): { maybeSingle(): PromiseLike<{ data: unknown }> };
    };
  };
};

export function perfilBloqueado(perfil: Perfil): boolean {
  if (!perfil) return false;
  if (perfil.desativado_em) return true;
  const status = perfil.empresas?.status;
  return !!status && status !== "active" && perfil.role !== "ultra_admin";
}

/** Lê o perfil do caller. Falha de leitura não barra aqui: a RLS continua valendo no banco. */
export async function contaBloqueada(cliente: unknown, userId: string): Promise<boolean> {
  try {
    const { data } = await (cliente as Leitor)
      .from("profiles")
      .select("role, desativado_em, empresas(status)")
      .eq("id", userId)
      .maybeSingle();
    return perfilBloqueado(data as Perfil);
  } catch {
    return false;
  }
}
