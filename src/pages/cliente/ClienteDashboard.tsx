import { CONTATOS_PILAR } from "@/lib/contatosPilar";
import { Link, useOutletContext } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/EmptyState";
import { formatDate } from "@/lib/format";
import { StatusBadge } from "@/components/StatusBadge";
import { FolderKanban, ArrowRight, Building2 } from "lucide-react";
import { ClienteShell } from "./ClienteShell";
import { EntregasContent } from "@/components/portal/PortalEntregas";
import { PortalAditivos } from "./PortalAditivos";
import { aguardaResposta, usePortalAditivos } from "./usePortalAditivos";
import { ConviteInstalarApp } from "@/components/instalar/ConviteInstalarApp";
import { useClienteProjetos, type ClienteProjeto } from "./useClienteProjetos";
import { useClienteObras } from "./useClienteObraData";
import type { ClienteAccount } from "@/hooks/useClienteAuth";
import { usePageTitle } from "@/hooks/usePageTitle";

import { decolar, useAcomodar, useAdiantarDetalhe } from "@/components/motion/cardVoador";
import { Esqueleto } from "@/components/motion/Esqueleto";

// Suporte da Pilar encaminha o cliente ao escritório responsável pela conta.
const SUPORTE_EMAIL = CONTATOS_PILAR.suporte;

function calcProgress(disciplinas: ClienteProjeto["disciplinas"]): number {
  if (!Array.isArray(disciplinas) || disciplinas.length === 0) return 0;
  const concluidas = disciplinas.filter((d) => d.status === "Concluído").length;
  return Math.round((concluidas / disciplinas.length) * 100);
}

const carregarDetalhes = () => Promise.all([import("./ClienteProjetoDetail"), import("./ClienteObraDetail")]);

export default function ClienteDashboard() {
  usePageTitle("Portal | Dashboard");
  const account = useOutletContext<ClienteAccount>();
  const { projetos, loading, error, tentandoNovamente, refazerConsulta } = useClienteProjetos();
  const { obras, loading: carregandoObras } = useClienteObras();
  useAdiantarDetalhe(carregarDetalhes);
  useAcomodar(!loading && !carregandoObras);
  const temAditivoPendente = !!usePortalAditivos().data?.some(aguardaResposta);

  return (
    <ClienteShell account={account}>
      <div className="space-y-6">
        {/* Saudação */}
        <div>
          <h1 className="text-xl font-semibold text-ink">Olá, {account.nome.split(" ")[0]}</h1>
          <p className="text-sm text-muted-foreground mt-1">Acompanhe o andamento dos seus projetos.</p>
        </div>

        {/* Celular aberto pelo navegador: convite para pôr o portal na tela inicial. */}
        <ConviteInstalarApp publico="portal" />

        {/* Pendências: o que o escritório pediu ao cliente, de todos os projetos e obras. */}
        <section aria-label="Pendências" className="space-y-3">
          <h2 className="text-sm font-semibold text-ink">Pendências</h2>
          <PortalAditivos mostrar="pendentes" />
          <EntregasContent
            apenasPendentes
            mostrarOrigem
            vazioTexto={temAditivoPendente ? undefined : "Nada pendente. Você está em dia."}
          />
        </section>

        {/* Loading */}
        {loading && <Esqueleto forma="cards" linhas={3} label="Carregando seus projetos" />}

        {/* Erro */}
        {error && (
          <Card>
            <CardContent className="space-y-3 p-6 text-center text-sm">
              <p role="alert" className="text-danger-mid">
                Não foi possível carregar seus projetos agora. Fale com o escritório se o problema continuar.
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                loading={tentandoNovamente}
                onClick={() => void refazerConsulta()}
              >
                Tentar carregar projetos novamente
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Empty state: só quando não há nada liberado (nem projeto nem obra).
            Ação primária "Falar com o escritório" (S4): sem projeto liberado
            não há escopo para o ConversaPortal, então a ação abre o e-mail
            do suporte; liberado o primeiro projeto, o botão flutuante do
            ClienteShell assume a conversa. */}
        {!loading && !error && projetos.length === 0 && obras.length === 0 && (
          <EmptyState
            icon={FolderKanban}
            title="Você ainda não tem projetos liberados"
            description="Fale com o escritório para liberar seu acesso."
            action={{
              label: "Falar com o escritório",
              onClick: () => {
                window.location.href = `mailto:${SUPORTE_EMAIL}?subject=${encodeURIComponent(
                  "Liberar acesso ao portal do cliente"
                )}`;
              },
            }}
          />
        )}

        {/* Grid de projetos */}
        {!loading && projetos.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {projetos.map((projeto) => {
              const progress = calcProgress(projeto.disciplinas);

              return (
                <Link
                  key={projeto.projeto_id}
                  to={`/cliente/projeto/${projeto.projeto_id}`}
                  state={{ nome: projeto.projeto_nome }}
                  onClick={() => decolar(projeto.projeto_id)}
                  className="block group"
                >
                  <Card
                    data-card
                    className="h-full transition-all hover:shadow-md hover:border-brand/30 group-hover:border-brand/30"
                  >
                    <CardContent className="p-5 space-y-4">
                      {/* Header do card */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-ink truncate mt-0.5" data-voa={projeto.projeto_id}>
                            {projeto.projeto_nome}
                          </h3>
                        </div>
                        <StatusBadge domain="projeto" status={projeto.projeto_status} className="text-xs shrink-0" />
                      </div>

                      {/* Barra de progresso */}
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-xs text-muted-foreground">Etapas concluídas</span>
                          <span className="text-xs font-medium">{progress}%</span>
                        </div>
                        <div
                          className="w-full bg-muted rounded-full h-2"
                          role="progressbar"
                          aria-valuenow={progress}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-label="Etapas concluídas"
                        >
                          <div className="bg-brand h-2 rounded-full transition-all" style={{ width: `${progress}%` }} />
                        </div>
                      </div>

                      {/* Datas */}
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>Início: {formatDate(projeto.data_inicio)}</span>
                        <span>Previsão: {formatDate(projeto.data_previsao)}</span>
                      </div>

                      <div
                        aria-hidden="true"
                        className="inline-flex items-center gap-1 bg-brand text-ink text-xs font-medium px-3 py-1.5 rounded-lg transition-all group-hover:bg-brand/90"
                      >
                        Ver detalhes
                        <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
          </div>
        )}

        {/* Obras liberadas (regime administração) */}
        {obras.length > 0 && (
          <div className="space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-ink">Obras</h2>
              <p className="text-xs text-muted-foreground">Acompanhe a execução e a prestação de contas.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {obras.map((obra) => (
                <Link
                  key={obra.id}
                  to={`/cliente/obra/${obra.id}`}
                  state={{ nome: obra.nome }}
                  onClick={() => decolar(obra.id)}
                  className="block group"
                >
                  <Card
                    data-card
                    className="h-full transition-all hover:shadow-md hover:border-brand/30 group-hover:border-brand/30"
                  >
                    <CardContent className="p-5 space-y-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex items-center gap-2">
                          <Building2 className="h-4 w-4 text-muted-foreground shrink-0" />
                          <h3 className="text-sm font-semibold text-ink truncate" data-voa={obra.id}>
                            {obra.nome}
                          </h3>
                        </div>
                        <StatusBadge domain="obra" status={obra.status} className="text-xs shrink-0" />
                      </div>
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-xs text-muted-foreground">Avanço</span>
                          <span className="text-xs font-medium">{obra.avanco_pct}%</span>
                        </div>
                        <div
                          className="w-full bg-muted rounded-full h-2"
                          role="progressbar"
                          aria-valuenow={obra.avanco_pct}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-label="Avanço da obra"
                        >
                          <div
                            className="bg-brand h-2 rounded-full transition-all"
                            style={{ width: `${obra.avanco_pct}%` }}
                          />
                        </div>
                      </div>
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>Início: {formatDate(obra.data_inicio_prevista)}</span>
                        <span>Previsão: {formatDate(obra.data_fim_prevista)}</span>
                      </div>
                      <div
                        aria-hidden="true"
                        className="inline-flex items-center gap-1 bg-brand text-ink text-xs font-medium px-3 py-1.5 rounded-lg transition-all group-hover:bg-brand/90"
                      >
                        Ver obra
                        <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </ClienteShell>
  );
}
