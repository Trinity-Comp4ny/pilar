import { Workflow } from "lucide-react";
import { toast } from "sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { Prop } from "./DisciplinaProp";
import { opcoesDeEtapa, vizinhasNoFluxo } from "@/pages/projetos/lib/etapaDisciplina";

const SEM_ETAPA = "sem";

/**
 * Etapa da disciplina dentro deste projeto (SPEC 175). Carrega as irmãs sozinho, para não
 * depender de quem abriu a disciplina. Escolher aqui marca `etapa_manual`.
 */
export function DisciplinaEtapaCampo({ disciplinaId }: { disciplinaId: string }) {
  const qc = useQueryClient();
  const chave = ["projeto-disciplinas", "etapa", disciplinaId];

  const { data: irmas = [] } = useQuery({
    queryKey: chave,
    queryFn: async () => {
      const { data: atual, error } = await supabase
        .from("projeto_disciplinas")
        .select("projeto_id")
        .eq("id", disciplinaId)
        .maybeSingle();
      if (error) throw error;
      if (!atual) return [];
      const { data, error: erroIrmas } = await supabase
        .from("projeto_disciplinas")
        .select("id, nome, ordem_etapa")
        .eq("projeto_id", atual.projeto_id);
      if (erroIrmas) throw erroIrmas;
      return data ?? [];
    },
  });

  const mudar = useMutation({
    mutationFn: async (ordem: number | null) => {
      const { error } = await supabase
        .from("projeto_disciplinas")
        .update({ ordem_etapa: ordem, etapa_manual: true, updated_at: new Date().toISOString() })
        .eq("id", disciplinaId);
      if (error) throw error;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["projeto-disciplinas"] });
      void qc.invalidateQueries({ queryKey: ["projetos"] });
    },
    onError: () => toast.error("Não foi possível mudar a etapa. Tente de novo."),
  });

  const atual = irmas.find((d) => d.id === disciplinaId);
  if (!atual) return null;

  const { dependeDe, libera } = vizinhasNoFluxo(irmas, disciplinaId);

  return (
    <Prop icon={Workflow} label="Etapa" className="md:col-span-2">
      <Select
        value={atual.ordem_etapa === null ? SEM_ETAPA : String(atual.ordem_etapa)}
        onValueChange={(v) => mudar.mutate(v === SEM_ETAPA ? null : Number(v))}
        disabled={mudar.isPending}
      >
        <SelectTrigger className="h-9 w-full sm:w-80" aria-label="Etapa">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {opcoesDeEtapa(irmas, disciplinaId).map((o) => (
            <SelectItem key={o.ordem} value={String(o.ordem)}>
              {o.rotulo}
            </SelectItem>
          ))}
          <SelectItem value={SEM_ETAPA}>Sem etapa (corre em paralelo)</SelectItem>
        </SelectContent>
      </Select>
      {atual.ordem_etapa !== null && (
        <p className="mt-1 text-xs text-muted-foreground">
          Depende de: {dependeDe.join(", ") || "nada"}. Libera: {libera.join(", ") || "nada"}.
        </p>
      )}
    </Prop>
  );
}
