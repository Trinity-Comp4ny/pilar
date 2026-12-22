const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
/** Token de link público: trecho longo sem hífen de palavra, com número no meio. */
const TOKEN = /\/(?=[A-Za-z_]*\d)[A-Za-z0-9_-]{20,}(?=\/|$)/g;

/** Troca id de registro por `:id`: agrupa /projetos/<uuid> numa rota só e não manda id de cliente ao PostHog. */
export function rotaSemIds(pathname: string): string {
  return pathname.replace(UUID, ":id").replace(TOKEN, "/:id");
}
