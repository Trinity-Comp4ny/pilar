import { CONTATOS_PILAR } from "@/lib/contatosPilar";
import { useOutletContext } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/EmptyState";
import { FolderKanban } from "lucide-react";
import { CartaoAcompanhamento } from "./CartaoAcompanhamento";
import { ClienteShell } from "./ClienteShell";
import { EntregasContent } from "@/components/portal/PortalEntregas";
import { PortalAditivos } from "./PortalAditivos";
import { aguardaResposta, usePortalAditivos } from "./usePortalAditivos";
import { itensPendentes, PendenciasDeDinheiro } from "./PendenciasDeDinheiro";
import { usePortalFinanceiro } from "@/hooks/usePortalFinanceiro";
import { ConviteInstalarApp } from "@/components/instalar/ConviteInstalarApp";
import { useClienteProjetos, type ClienteProjeto } from "./useClienteProjetos";
import { useClienteObras } from "./useClienteObraData";
import type { ClienteAccount } from "@/hooks/useClienteAuth";
import { usePageTitle } from "@/hooks/usePageTitle";

import { useAcomodar, useAdiantarDetalhe } from "@/components/motion/cardVoador";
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
  const aditivos = usePortalAditivos();
  const financeiro = usePortalFinanceiro();
  // "Em dia" só com tudo carregado: enquanto falta resposta, a tela não afirma nada.
  const emDia =
    !!aditivos.data &&
    !aditivos.data.some(aguardaResposta) &&
    !!financeiro.data &&
    itensPendentes(financeiro.data, String).length === 0;

  return (
    <ClienteShell account={account}>
      <div className="space-y-6">
        {/* Saudação */}
        <div>
          <h1 className="text-xl font-semibold text-ink">Olá, {account.nome.split(" ")[0]}</h1>
          <p className="text-sm text-muted-foreground mt-1">Acompanhe o andamento e responda o que depende de você.</p>
        </div>

        {/* Celular aberto pelo navegador: convite para pôr o portal na tela inicial. */}
        {!account.previa && <ConviteInstalarApp publico="portal" />}

        {/* Pendências: o que o escritório pediu ao cliente, de todos os projetos e obras. */}
        <section aria-label="Precisa de você" className="space-y-3">
          <h2 className="text-sm font-semibold text-ink">Precisa de você</h2>
          {financeiro.isLoading && <Esqueleto linhas={1} label="Conferindo suas parcelas" />}
          {financeiro.data && <PendenciasDeDinheiro financeiro={financeiro.data} />}
          {financeiro.isError && (
            <Card>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                <p role="alert">Não foi possível conferir suas parcelas agora.</p>
                <Button
                  size="sm"
                  variant="outline"
                  loading={financeiro.isFetching}
                  onClick={() => void financeiro.refetch()}
                >
                  Tentar de novo
                </Button>
              </CardContent>
            </Card>
          )}
          <PortalAditivos mostrar="pendentes" resumido />
          <EntregasContent
            apenasPendentes
            mostrarOrigem
            vazioTexto={emDia ? "Nada pendente. Você está em dia." : undefined}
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

        {obras.length > 0 && (
          <section aria-label="Suas obras" className="space-y-3">
            <h2 className="text-sm font-semibold text-ink">{obras.length === 1 ? "Sua obra" : "Suas obras"}</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {obras.map((obra) => (
                <CartaoAcompanhamento
                  key={obra.id}
                  id={obra.id}
                  to={`/cliente/obra/${obra.id}`}
                  tipo="obra"
                  nome={obra.nome}
                  status={obra.status}
                  avanco={obra.avanco_pct}
                  previsao={obra.data_fim_prevista}
                />
              ))}
            </div>
          </section>
        )}

        {!loading && projetos.length > 0 && (
          <section aria-label="Seus projetos" className="space-y-3">
            <h2 className="text-sm font-semibold text-ink">
              {projetos.length === 1 ? "Seu projeto" : "Seus projetos"}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {projetos.map((projeto) => (
                <CartaoAcompanhamento
                  key={projeto.projeto_id}
                  id={projeto.projeto_id}
                  to={`/cliente/projeto/${projeto.projeto_id}`}
                  tipo="projeto"
                  nome={projeto.projeto_nome}
                  status={projeto.projeto_status}
                  avanco={calcProgress(projeto.disciplinas)}
                  previsao={projeto.data_previsao}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </ClienteShell>
  );
}
