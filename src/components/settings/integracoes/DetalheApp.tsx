import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { usePermissions } from "@/hooks/usePermissions";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PedidosDoApp } from "../PedidosDoApp";
import { type AppDeIa, type Cadastro, CADASTROS, type Conexao, type Dominio, revogarConexao } from "./appsDeIa";

type Decisao = { acao: "habilitar" | "revogar"; dominio: Dominio };

const DOMINIOS = [
  { dominio: "projetos", nome: "Projetos", como: "Confirma na conversa" },
  { dominio: "tarefas", nome: "Tarefas", como: "Confirma na conversa" },
  { dominio: "leads", nome: "Leads", como: "Confirma na conversa" },
  { dominio: "clientes", nome: "Clientes", como: "Confirma na conversa" },
  { dominio: "propostas", nome: "Propostas", como: "Confirma na conversa" },
  { dominio: "disciplinas", nome: "Disciplinas", como: "Confirma na conversa" },
  { dominio: "obras", nome: "Obras e compras", como: "Confirma na conversa" },
  { dominio: "documentos", nome: "Documentos", como: "Confirma na conversa" },
  { dominio: "pessoas", nome: "Pessoas", como: "Confirma na conversa" },
  { dominio: "novos_projetos", nome: "Novos projetos", como: "Confirma na conversa" },
  { dominio: "apoio_financeiro", nome: "Fornecedores e categorias", como: "Confirma na conversa" },
  { dominio: "financeiro", nome: "Financeiro", como: "Aprova na Pilar" },
] as const;

const cadastro = (dominio: Dominio): dominio is Cadastro => (CADASTROS as readonly string[]).includes(dominio);
const estadoDe = (c: Conexao, dominio: Dominio) => (cadastro(dominio) ? c.cadastros[dominio] : c[dominio]);
/** Qual módulo de acesso libera cada linha. */
const MODULO = {
  tarefas: "projetos",
  disciplinas: "projetos",
  documentos: "projetos",
  novos_projetos: "projetos",
  apoio_financeiro: "financeiro",
} as const;

type Props = {
  app: AppDeIa;
  /** Conexões dos outros apps: os pedidos delas ficam de fora daqui. */
  outras: string[];
  onMudou: () => Promise<unknown>;
  onVerHistorico: () => void;
};

export function DetalheApp({ app, outras, onMudou, onVerHistorico }: Props) {
  const { can, isImpersonating, isAdmin } = usePermissions();
  const [decisao, setDecisao] = useState<Decisao | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [limpando, setLimpando] = useState(false);

  const confirmar = async () => {
    if (!decisao) return;
    setSalvando(true);
    try {
      const { dominio } = decisao;
      const permitir = decisao.acao === "habilitar";
      // Desligar vale para todas as conexões do app; ligar, só para a atual.
      const alvos = permitir ? [app.atual] : [app.atual, ...app.antigas.filter((c) => estadoDe(c, dominio))];
      for (const { id } of alvos) {
        const { error, data } = cadastro(dominio)
          ? await supabase.rpc("mcp_acao_definir_permissao", {
              p_client_id: id,
              p_dominio: dominio,
              p_permitir: permitir,
            })
          : await supabase.rpc(`mcp_${dominio}_definir_permissao`, { p_client_id: id, p_permitir: permitir });
        if (error || data !== permitir) throw error ?? new Error("Permissão não alterada");
      }
      setDecisao(null);
      toast.success("Conexão atualizada");
    } catch {
      toast.error("Não foi possível atualizar a conexão", { description: "Confira as permissões e tente novamente." });
    } finally {
      await onMudou();
      setSalvando(false);
    }
  };

  const limpar = async () => {
    setLimpando(true);
    try {
      for (const { id } of app.antigas) await revogarConexao(id);
      toast.success("Conexões antigas desconectadas");
    } catch {
      toast.error("Não foi possível desconectar", { description: "Tente novamente." });
    } finally {
      await onMudou();
      setLimpando(false);
    }
  };

  return (
    <div className="space-y-3">
      <ul className="divide-y divide-border rounded-xl border border-border bg-card">
        {DOMINIOS.map(({ dominio, nome, como }) => {
          const ligado = estadoDe(app.atual, dominio);
          const modulo = MODULO[dominio as keyof typeof MODULO] ?? dominio;
          return (
            <li key={dominio} className="flex items-center justify-between gap-3 px-3 py-2.5">
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">{nome}</p>
                <p className="text-xs text-muted-foreground">
                  {ligado === null ? "Indisponível" : ligado ? como : "Só consulta"}
                </p>
              </div>
              <Switch
                aria-label={`${nome}: permitir mudanças`}
                checked={ligado === true}
                disabled={
                  ligado === null ||
                  (!ligado &&
                    (!can(modulo, "edit") ||
                      isImpersonating ||
                      ((dominio === "projetos" || dominio === "tarefas") && !isAdmin) ||
                      (dominio === "tarefas" && app.atual.projetos !== true)))
                }
                onCheckedChange={(ligar) => setDecisao({ dominio, acao: ligar ? "habilitar" : "revogar" })}
              />
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted-foreground">
        Sempre na Pilar: dinheiro, envio ao cliente, exclusão e mais de 5 mudanças.
      </p>
      <div className="rounded-xl border border-border bg-card px-4">
        <PedidosDoApp excluir={outras} />
        <button
          type="button"
          onClick={onVerHistorico}
          className="flex min-h-11 w-full items-center justify-between border-t border-border py-3 text-sm font-medium text-ink"
        >
          Ver histórico
          <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden />
        </button>
      </div>
      {app.antigas.length > 0 && (
        <Button variant="outline" size="sm" loading={limpando} onClick={() => void limpar()}>
          Desconectar conexões antigas ({app.antigas.length})
        </Button>
      )}
      <ConfirmDialog
        open={!!decisao}
        onOpenChange={(open) => {
          if (!open && !salvando) setDecisao(null);
        }}
        title={`${decisao?.acao === "habilitar" ? "Permitir" : "Desligar"} ${
          DOMINIOS.find((d) => d.dominio === decisao?.dominio)?.nome.toLowerCase() ?? "mudanças"
        }?`}
        description={
          decisao?.acao === "habilitar"
            ? decisao.dominio === "financeiro"
              ? "O app prepara lançamentos. Você aprova cada um na Pilar."
              : decisao.dominio === "leads"
                ? "O app cria leads e muda a etapa depois do seu sim na conversa. Dá para desfazer aqui."
                : decisao && cadastro(decisao.dominio)
                  ? "O app cadastra e altera depois do seu sim na conversa. Dá para desfazer aqui."
                  : "O app muda status depois do seu sim na conversa. Dá para desfazer aqui."
            : "O app volta a só consultar."
        }
        itemName={app.nome}
        confirmText={decisao?.acao === "habilitar" ? "Autorizar" : "Revogar"}
        variant={decisao?.acao === "habilitar" ? "default" : "destructive"}
        loading={salvando}
        keepOpen
        onConfirm={() => void confirmar()}
      />
    </div>
  );
}
