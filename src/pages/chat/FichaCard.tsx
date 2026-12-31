import { useEffect, useMemo, useState } from "react";
import { NavLink } from "react-router-dom";
import { toast } from "sonner";
import {
  FormularioDoApp,
  prepararFormulario,
  useFinanceAuxData,
  type EntidadeComFormulario,
} from "@/components/cadastro/FormulariosDoApp";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useLeadMembers } from "@/hooks/useLeads";
import { cn } from "@/lib/utils";
import { palpiteTipo } from "@/lib/anexosLancamento";
import { arquivoDo } from "./arquivos";
import { ehLocal } from "./chatTipos";
import { msgErro } from "./erros";
import { preencher, type Listas } from "./preencher";
import type { Draft, useChat } from "./useChat";

type Rotulos = { novo: string; feito: string; acao: string; onde: string; rota: string };

const ROTULOS: Record<EntidadeComFormulario, Rotulos> = {
  receita: r("Nova receita", "Receita lançada", "Lançar receita", "Ver no Financeiro", "/gestao/financeiro"),
  despesa: r("Nova despesa", "Despesa lançada", "Lançar despesa", "Ver no Financeiro", "/gestao/financeiro"),
  cliente: r("Novo cliente", "Cliente criado", "Criar cliente", "Ver em Clientes", "/clientes"),
  fornecedor: r("Novo fornecedor", "Fornecedor criado", "Criar fornecedor", "Ver em Fornecedores", "/fornecedores"),
  pessoa: r("Nova pessoa", "Pessoa cadastrada", "Cadastrar pessoa", "Ver em Pessoas", "/equipe"),
  lead: r("Novo lead", "Lead criado", "Criar lead", "Ver em Leads", "/gestao/leads"),
  conta: r("Nova conta", "Conta cadastrada", "Cadastrar conta", "Ver no Financeiro", "/gestao/financeiro"),
  cartao: r("Novo cartão", "Cartão cadastrado", "Cadastrar cartão", "Ver no Financeiro", "/gestao/financeiro"),
  projeto: r("Novo projeto", "Projeto criado", "Criar projeto", "Ver em Projetos", "/projetos"),
  aditivo: r("Novo aditivo", "Aditivo salvo como rascunho", "Criar aditivo", "Ver em Projetos", "/projetos"),
};
function r(novo: string, feito: string, acao: string, onde: string, rota: string): Rotulos {
  return { novo, feito, acao, onde, rota };
}

type Props = {
  draft: Draft;
  entidade: EntidadeComFormulario;
  chat: Pick<ReturnType<typeof useChat>, "confirmarDraft" | "registrarCriado" | "cancelarDraft" | "desfazer">;
};

/** Nomes que o agente ouviu viram registros de verdade: as listas são as mesmas do Financeiro. */
function useListas(entidade: EntidadeComFormulario, ativo: boolean): { listas: Listas; carregando: boolean } {
  const receita = useFinanceAuxData(entidade === "receita" || entidade === "projeto" ? "receita" : "despesa");
  const { data: membros = [] } = useLeadMembers();
  const usa = ativo && ["receita", "despesa", "projeto", "aditivo", "cartao"].includes(entidade);
  const listas = useMemo<Listas>(
    () => ({
      ...receita,
      responsaveis: membros.map((m) => ({ id: m.id, nome: `${m.first_name} ${m.last_name}`.trim() })),
    }),
    [receita, membros]
  );
  return { listas, carregando: usa && receita.loading };
}

/**
 * Resumo do que o agente preparou. Dá para criar com um toque quando nada falta; para mudar
 * qualquer coisa, abre o formulário do próprio app, já preenchido.
 */
export function FichaCard({ draft, entidade, chat }: Props) {
  const pendente = draft.status === "pendente";
  const { listas, carregando } = useListas(entidade, pendente);
  const ficha = useMemo(() => preencher(entidade, draft.campos, listas), [entidade, draft.campos, listas]);
  const [aberto, setAberto] = useState(false);
  const [ocupado, setOcupado] = useState<"criar" | "cancelar" | "desfazer" | null>(null);
  const rotulos = ROTULOS[entidade];
  const arquivo = arquivoDo(draft.runId);
  // Sem pedido do agente no banco (veio de arquivo) só o formulário cria, e ele leva o anexo junto.
  const soFormulario = !!ficha.falta || ehLocal(draft.runId);

  useEffect(() => {
    if (pendente) prepararFormulario(entidade);
  }, [pendente, entidade]);

  const rodar = async (qual: NonNullable<typeof ocupado>, erro: string, fazer: () => Promise<unknown>) => {
    setOcupado(qual);
    try {
      await fazer();
    } catch (e) {
      toast.error(erro, { description: msgErro(e) });
    } finally {
      setOcupado(null);
    }
  };
  const criar = () =>
    rodar("criar", "Não foi possível criar", () => chat.confirmarDraft(draft.runId, entidade, ficha.campos));
  const cancelar = () => rodar("cancelar", "Não foi possível descartar", () => chat.cancelarDraft(draft.runId));
  const desfazer = () => {
    const id = draft.entityId;
    if (!id) {
      toast.error("Não foi possível desfazer", { description: "Exclua pela tela correspondente." });
      return;
    }
    void rodar("desfazer", "Não foi possível desfazer", () =>
      chat.desfazer(draft.runId, entidade, id, !!draft.campos.em_grupo || Number(draft.campos.parcelas ?? 1) > 1)
    );
  };

  if (draft.status === "cancelado")
    return (
      <p className="text-sm text-muted-foreground">{draft.desfeito ? "Criação desfeita." : "Rascunho descartado."}</p>
    );

  // Salvo pelo formulário, o que vale é o registro: repetir o rascunho mostraria dado velho.
  const linhas = draft.campos.pelo_formulario ? [] : ficha.linhas;

  return (
    <section aria-label={pendente ? rotulos.novo : rotulos.feito} className="w-full rounded-lg border bg-card">
      <header className="flex items-center gap-2 px-4 pb-2.5 pt-3.5">
        <h3 className="min-w-0 flex-1 text-[15px] font-semibold text-foreground">
          {pendente ? rotulos.novo : rotulos.feito}
        </h3>
        <Badge variant="secondary">{pendente ? "Para conferir" : "Pronto"}</Badge>
      </header>

      {carregando ? (
        <div className="space-y-3 border-t px-4 py-3" aria-hidden>
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      ) : (
        linhas.length > 0 && (
          <dl className="grid px-4 pb-1.5 sm:grid-cols-2 sm:gap-x-7">
            {linhas.map((l) => (
              <div
                key={l.rotulo}
                className={cn(
                  "flex justify-between gap-3 border-t py-2.5 text-sm",
                  l.valor.length > 34 && "flex-col gap-0.5 sm:col-span-2"
                )}
              >
                <dt className="shrink-0 text-muted-foreground">{l.rotulo}</dt>
                <dd
                  className={cn(
                    "min-w-0 whitespace-pre-line break-words font-medium text-foreground",
                    l.valor.length <= 34 && "text-right"
                  )}
                >
                  {l.valor}
                </dd>
              </div>
            ))}
          </dl>
        )
      )}

      {pendente ? (
        <footer className="border-t px-4 pb-4 pt-3">
          {ficha.falta && !carregando && <p className="mb-3 text-sm text-muted-foreground">{ficha.falta}.</p>}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="brand"
              className="h-11 flex-1 sm:flex-none"
              onClick={soFormulario ? () => setAberto(true) : criar}
              disabled={carregando || !!ocupado}
              loading={ocupado === "criar"}
            >
              {soFormulario ? "Conferir e salvar" : rotulos.acao}
            </Button>
            {!soFormulario && (
              <Button
                variant="outline"
                className="h-11"
                onClick={() => setAberto(true)}
                disabled={carregando || !!ocupado}
              >
                Editar
              </Button>
            )}
            <Button variant="ghost" className="h-11" onClick={cancelar} disabled={!!ocupado}>
              Descartar
            </Button>
          </div>
        </footer>
      ) : (
        <footer className="flex items-center gap-1 border-t py-1.5 pl-4 pr-2">
          <NavLink
            to={rotulos.rota}
            className="flex min-h-11 flex-1 items-center text-sm font-medium text-foreground underline-offset-4 hover:underline"
          >
            {rotulos.onde}
          </NavLink>
          <Button
            variant="ghost"
            className="h-11"
            onClick={desfazer}
            disabled={!!ocupado}
            loading={ocupado === "desfazer"}
          >
            Desfazer
          </Button>
        </footer>
      )}

      {aberto && (
        <FormularioDoApp
          preenchido={ficha}
          anexos={
            arquivo && [{ id: draft.runId, arquivo, tipo: palpiteTipo(arquivo.name, ficha.campos.status === "Pago") }]
          }
          onFechar={() => setAberto(false)}
          onCriado={(id, grupo) => void chat.registrarCriado(draft.runId, entidade, ficha.campos, id, grupo)}
        />
      )}
    </section>
  );
}
