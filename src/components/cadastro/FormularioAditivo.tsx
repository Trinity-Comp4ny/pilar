import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { NovoAditivoProjeto } from "@/components/AditivoProjetoDialogs";
import { FormDialog } from "@/components/FormDialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import type { AditivoInicial } from "./FormulariosDoApp";

type Props = { inicial: AditivoInicial; onFechar: () => void; onCriado: (id: string) => void };

/** Formulário de aditivo do projeto. Fora da tela do projeto, primeiro pergunta em qual. */
export function FormularioAditivo({ inicial, onFechar, onCriado }: Props) {
  const [projetoId, setProjetoId] = useState(inicial.projetoId ?? "");
  const [escolhido, setEscolhido] = useState(!!inicial.projetoId);
  const { data: projetos = [], isLoading } = useQuery({
    queryKey: ["aditivo-projetos"],
    enabled: !escolhido,
    queryFn: async () => {
      const { data, error } = await supabase.from("projetos").select("id, nome").is("deleted_at", null).order("nome");
      if (error) throw error;
      return data ?? [];
    },
  });

  if (escolhido)
    return (
      <NovoAditivoProjeto
        projetoId={projetoId}
        origem={{ descricao: inicial.descricao, motivo: inicial.motivo }}
        valorInicial={inicial.valor}
        fechar={onFechar}
        criado={onCriado}
      />
    );

  return (
    <FormDialog
      open
      title="Novo aditivo"
      description="Em qual projeto entra este aditivo?"
      onOpenChange={(aberto) => !aberto && onFechar()}
      onSubmit={() => setEscolhido(true)}
      submitLabel="Continuar"
      submitDisabled={!projetoId}
    >
      <div className="space-y-1.5">
        <Label htmlFor="aditivo-projeto">Projeto</Label>
        <Select value={projetoId} onValueChange={setProjetoId}>
          <SelectTrigger id="aditivo-projeto">
            <SelectValue placeholder={isLoading ? "Carregando…" : "Selecione o projeto"} />
          </SelectTrigger>
          <SelectContent>
            {projetos.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </FormDialog>
  );
}
