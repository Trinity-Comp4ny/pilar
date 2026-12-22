import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getPortalToken } from "@/hooks/useClienteAuth";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/format";

/** O que o escritório publicou sobre o andamento (SPEC 184): a mais recente aberta, as outras a um toque. */
export function PortalAtualizacoes({ projetoId }: { projetoId: string }) {
  const token = getPortalToken();
  const [todas, setTodas] = useState(false);
  const { data = [] } = useQuery({
    queryKey: ["portal-atualizacoes", token, projetoId],
    enabled: !!token,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("portal_listar_atualizacoes", {
        p_token: token!,
        p_projeto_id: projetoId,
      });
      if (error) throw error;
      return data ?? [];
    },
  });
  if (!data.length) return null;

  return (
    <section className="space-y-3" aria-label="Atualizações do escritório">
      {(todas ? data : data.slice(0, 1)).map((a) => (
        <Card key={a.id}>
          <CardContent className="space-y-2 p-4">
            <p className="text-xs text-muted-foreground">{`Atualização de ${formatDate(a.publicada_em)}`}</p>
            <p className="whitespace-pre-line text-sm leading-relaxed text-ink">{a.texto}</p>
          </CardContent>
        </Card>
      ))}
      {data.length > 1 && (
        <Button variant="ghost" size="sm" aria-expanded={todas} onClick={() => setTodas((v) => !v)}>
          {todas ? "Ver só a última" : "Ver anteriores"}
        </Button>
      )}
    </section>
  );
}
