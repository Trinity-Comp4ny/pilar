import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { getPortalToken } from "@/hooks/useClienteAuth";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/format";

/** Documentos que o escritório publicou, sempre na versão liberada (SPEC 188). Sem nada, não ocupa a tela. */
export function PortalDocumentos({ projetoId }: { projetoId: string }) {
  const token = getPortalToken();
  const { data = [] } = useQuery({
    queryKey: ["portal-documentos", token, projetoId],
    enabled: !!token,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("portal_listar_documentos", {
        p_token: token!,
        p_projeto_id: projetoId,
      });
      if (error) throw error;
      return data ?? [];
    },
  });
  if (!data.length) return null;

  return (
    <Card>
      <CardContent className="p-4">
        <h3 className="text-sm font-semibold text-ink">Documentos liberados</h3>
        <ul className="divide-y">
          {data.map((d) => (
            <li key={d.id}>
              <a
                href={d.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-14 items-center gap-3 py-2 text-sm hover:underline"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-ink">{d.titulo}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {[d.codigo, d.disciplina, `${d.revisao}, liberada em ${formatDate(d.liberada_em)}`]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              </a>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
