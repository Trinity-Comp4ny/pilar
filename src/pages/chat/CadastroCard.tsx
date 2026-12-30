import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/format";
import { getSafeErrorMessage } from "@/lib/safeError";

const TITULOS: Record<string, string> = {
  proposta_retorno: "Registrar retorno da proposta",
  cotacao_criar: "Criar cotação",
  cotacao_editar: "Alterar cotação",
  material_criar: "Cadastrar material",
  material_movimento: "Movimentar material",
  diario_criar: "Registrar diário de obra",
  diario_editar: "Alterar diário de obra",
  impedimento_criar: "Registrar impedimento",
  obra_editar: "Alterar obra",
  documento_criar: "Criar documento",
  documento_editar: "Alterar documento",
  pessoa_editar: "Alterar pessoa",
};

const CAMPOS: Record<string, string> = {
  atividades: "Atividades",
  categoria: "Categoria",
  canal: "Canal",
  cargo: "Cargo",
  clima: "Clima",
  codigo: "Código",
  condicao_trabalho: "Condição de trabalho",
  data: "Data",
  data_fim_prevista: "Fim previsto",
  data_inicio_prevista: "Início previsto",
  descricao: "Descrição",
  disciplina_id: "Disciplina",
  efetivo: "Efetivo",
  horas_semanais: "Horas por semana",
  nome: "Nome",
  obra_id: "Obra",
  obra_material_id: "Material",
  observacoes: "Observações",
  ocorrencias: "Ocorrências",
  pendencias: "Pendências",
  prazo_necessidade: "Precisa até",
  prazo: "Prazo",
  projeto_id: "Projeto",
  proposta_id: "Proposta",
  quantidade: "Quantidade",
  responsavel: "Responsável",
  rdo_id: "Diário",
  status: "Situação",
  telefone: "Telefone",
  texto: "Texto",
  tipo: "Tipo",
  titulo: "Título",
  unidade: "Unidade",
};

type Mudanca = {
  acao?: string;
  titulo?: string;
  antes?: Record<string, unknown> | null;
  depois?: Record<string, unknown>;
  nomes?: Record<string, string>;
  desfeito_em?: string;
  /** Só na tarefa: nome do projeto. */
  projeto?: string;
};

function exibir(valor: unknown): string {
  if (valor === null || valor === undefined || valor === "") return "vazio";
  const texto = String(valor);
  if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) return formatDate(texto);
  // Valores de lista vêm como são gravados ("em_andamento"); o resto passa igual.
  return /^[a-z]+(_[a-z]+)+$/.test(texto) ? texto.replace(/_/g, " ") : texto;
}

async function mensagemDaFuncao(erro: unknown): Promise<string | null> {
  const resposta = (erro as { context?: Response })?.context;
  try {
    const corpo = await resposta?.clone().json();
    return typeof corpo?.error === "string" ? corpo.error : null;
  } catch {
    return null;
  }
}

/** O pedido de cadastro feito no chat: mostra o que muda e só grava com o sim. */
export function CadastroCard({ runId }: { runId: string }) {
  const cache = useQueryClient();
  const [agindo, setAgindo] = useState<"confirmar" | "cancelar" | "desfazer" | null>(null);
  const chave = ["cadastro-do-chat", runId];
  const { data, isError } = useQuery({
    queryKey: chave,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("agent_runs")
        .select("status, result, agent_type")
        .eq("id", runId)
        .single();
      if (error) throw error;
      return data;
    },
  });

  if (isError)
    return <p className="text-sm text-muted-foreground">Não foi possível abrir este pedido. Peça de novo.</p>;
  if (!data) return <Esqueleto forma="lista" linhas={3} label="Carregando pedido" />;

  const mudanca = (data.result ?? {}) as Mudanca;
  const tarefa = data.agent_type === "mcp_tarefa_edicao";
  const campos = Object.entries(mudanca.depois ?? {}).filter(([campo]) => campo !== "responsavel_id");

  const responder = async (aprovar: boolean) => {
    setAgindo(aprovar ? "confirmar" : "cancelar");
    try {
      const { error } = await supabase.functions.invoke("ai-chat", { body: { confirmacao: { runId, aprovar } } });
      if (error) throw error;
      await cache.invalidateQueries();
    } catch (e) {
      toast.error("Não foi possível responder", {
        description: (await mensagemDaFuncao(e)) ?? getSafeErrorMessage(e, "Peça de novo no chat."),
      });
      await cache.invalidateQueries({ queryKey: chave });
    } finally {
      setAgindo(null);
    }
  };

  const desfazer = async () => {
    setAgindo("desfazer");
    try {
      const funcao = tarefa ? "mcp_tarefa_edicao_desfazer" : "mcp_acao_desfazer";
      const { error } = await supabase.rpc(funcao, { p_run_id: runId });
      if (error) throw error;
      toast.success("Desfeito");
      await cache.invalidateQueries();
    } catch (e) {
      toast.error("Não foi possível desfazer", {
        description: getSafeErrorMessage(e, "Pode ter mudado depois. Ajuste direto na Pilar."),
      });
    } finally {
      setAgindo(null);
    }
  };

  const titulo = tarefa
    ? mudanca.acao === "criar"
      ? "Criar tarefa"
      : "Alterar tarefa"
    : (TITULOS[mudanca.acao ?? ""] ?? "Pedido");
  const contexto = tarefa ? mudanca.projeto : mudanca.antes ? mudanca.titulo : undefined;

  return (
    <Card className="min-w-0 flex-1">
      <CardContent className="space-y-3 p-4">
        <div className="space-y-0.5">
          <h3 className="text-sm font-semibold text-ink">{titulo}</h3>
          {contexto && <p className="break-words text-xs text-muted-foreground">{exibir(contexto)}</p>}
        </div>

        <dl className="divide-y divide-border rounded-lg border border-border-subtle">
          {campos.map(([campo, valor]) => (
            <div key={campo} className="grid grid-cols-[7rem_1fr] gap-3 sm:grid-cols-[9rem_1fr] p-2.5 text-sm">
              <dt className="text-muted-foreground">{CAMPOS[campo] ?? campo}</dt>
              <dd className="break-words text-ink">
                {mudanca.antes && (
                  <span className="text-muted-foreground">
                    <s>{exibir(mudanca.antes[campo])}</s> →{" "}
                  </span>
                )}
                {mudanca.nomes?.[campo] ? exibir(mudanca.nomes[campo]) : exibir(valor)}
              </dd>
            </div>
          ))}
        </dl>

        {data.status === "pending_review" ? (
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              loading={agindo === "cancelar"}
              disabled={agindo !== null}
              onClick={() => void responder(false)}
            >
              Cancelar
            </Button>
            <Button
              variant="brand"
              size="sm"
              loading={agindo === "confirmar"}
              disabled={agindo !== null}
              onClick={() => void responder(true)}
            >
              Confirmar
            </Button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              {data.status === "rejected" ? "Cancelado. Nada mudou." : mudanca.desfeito_em ? "Desfeito" : "Feito"}
            </p>
            {data.status === "executed" && !mudanca.desfeito_em && (
              <Button variant="outline" size="sm" loading={agindo === "desfazer"} onClick={() => void desfazer()}>
                Desfazer
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
