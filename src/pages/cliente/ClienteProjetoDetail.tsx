import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { formatDate } from "@/lib/format";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { useParams, useOutletContext, useLocation } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Building2, FileSignature, CheckCircle2 } from "lucide-react";
import { ClienteShell } from "./ClienteShell";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useClienteProjetoData } from "./useClienteProjetoData";
import { FinanceiroContent } from "@/pages/portal/PortalFinanceiro";
import { TimelineContent, type TimelineDisciplina } from "@/pages/portal/PortalTimeline";
import { EntregasContent } from "@/components/portal/PortalEntregas";
import { PortalAditivos } from "./PortalAditivos";
import { PortalAtualizacoes } from "./PortalAtualizacoes";
import { PortalDocumentos } from "./PortalDocumentos";
import { aguardaResposta, usePortalAditivos } from "./usePortalAditivos";
import { usePortalFinanceiro } from "@/hooks/usePortalFinanceiro";
import { PendenciasCard } from "@/pages/portal/PendenciasCard";
import { ArquivosDoProjeto } from "./ArquivosDoProjeto";
import type { ClienteAccount } from "@/hooks/useClienteAuth";
import { usePageTitle } from "@/hooks/usePageTitle";
import { toast } from "sonner";
import { reportInvokeError } from "@/lib/monitoring";
import { supabase } from "@/integrations/supabase/client";
import { getPortalToken } from "@/hooks/useClienteAuth";
import type { ClienteProjetoData } from "./useClienteProjetoData";

import { BusyMark } from "@/components/motion/BusyMark";
import { useNomeDaLista, usePouso } from "@/components/motion/cardVoador";
import { emPrevia } from "@/lib/previaPortal";
import { Esqueleto } from "@/components/motion/Esqueleto";

// Datas do projeto ainda podem não ter sido definidas: mostra "A definir".
const formatDataProjeto = (d: string | null | undefined) => (d ? formatDate(d) : "A definir");

function AprovarPropostaCard({ projeto, refresh }: { projeto: ClienteProjetoData; refresh: () => void }) {
  const formatCurrency = useMoneyMask();
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const escopo = (projeto.disciplinas ?? []).map((d) => d.disciplina).filter((nome): nome is string => !!nome);
  const parcelas = projeto.receitas ?? [];

  const handleAprovar = async () => {
    const token = getPortalToken();
    if (!token) {
      toast.error("Sessão inválida", { description: "Faça login novamente." });
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.functions.invoke("portal-aprovar-proposta", {
        body: { projeto_id: projeto.projeto_id, token },
      });

      if (error) throw error;

      toast.success("Proposta aprovada!", {
        description: "O escritório recebeu a sua aprovação e vai seguir com os próximos passos.",
      });
      refresh();
      void queryClient.invalidateQueries({ queryKey: ["portal-financeiro"] });
    } catch (err) {
      reportInvokeError(err, "portal-aprovar-proposta");
      toast.error("Erro ao aprovar proposta", {
        description: "Tente novamente em instantes.",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="border-brand/40 bg-brand/5">
      <CardContent className="p-5 space-y-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-full bg-brand/20 flex items-center justify-center shrink-0">
            <FileSignature className="h-5 w-5 text-ink" />
          </div>
          <div>
            <p className="text-sm font-semibold text-ink">Proposta aguardando aprovação</p>
            <p className="text-xs text-ink/60">Revise os detalhes e confirme para iniciar o projeto.</p>
          </div>
        </div>

        {/* Resumo do que está sendo contratado: escopo, prazo e pagamento,
            para o cliente não confirmar um contrato vendo só nome + valor. */}
        <div className="rounded-lg bg-white border divide-y">
          <div className="flex items-center justify-between px-4 py-3">
            <div>
              <p className="text-xs text-muted-foreground">Projeto</p>
              <p className="text-sm font-semibold">{projeto.projeto_nome}</p>
            </div>
            {projeto.valor_contrato != null && (
              <div className="text-right">
                <p className="text-xs text-muted-foreground">Valor total</p>
                <p className="text-sm font-bold">{formatCurrency(projeto.valor_contrato)}</p>
              </div>
            )}
          </div>

          {escopo.length > 0 && (
            <div className="px-4 py-3">
              <p className="text-xs text-muted-foreground mb-1.5">Escopo do projeto</p>
              <ul className="flex flex-wrap gap-1.5">
                {escopo.map((nome, i) => (
                  <li key={i} className="text-xs rounded-tag bg-muted px-2.5 py-1 text-ink/80">
                    {nome}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4 px-4 py-3">
            <div>
              <p className="text-xs text-muted-foreground">Início</p>
              <p className="text-sm font-medium">{formatDataProjeto(projeto.data_inicio)}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Previsão de conclusão</p>
              <p className="text-sm font-medium">{formatDataProjeto(projeto.data_previsao)}</p>
            </div>
          </div>

          {parcelas.length > 0 && (
            <div className="px-4 py-3">
              <div className="mb-1.5 flex items-center justify-between">
                <p className="text-xs text-muted-foreground">Condições de pagamento</p>
                <p className="text-xs text-muted-foreground">
                  {parcelas.length === 1 ? "1 parcela" : `${parcelas.length} parcelas`}
                </p>
              </div>
              <ul className="space-y-1">
                {parcelas.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 text-xs">
                    <span className="text-ink/70">
                      {r.descricao || "Parcela"} · vence {formatDate(r.data_vencimento)}
                    </span>
                    <span className="font-medium">{formatCurrency(r.valor)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="space-y-2">
          <Button
            variant="brand"
            className="w-full gap-2"
            onClick={() => setConfirmOpen(true)}
            disabled={loading || emPrevia()}
          >
            {loading ? <BusyMark className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
            {loading ? "Aprovando…" : "Aprovar proposta"}
          </Button>
          <p className="text-center text-xs text-ink/60">Precisa de ajustes? Fale com o escritório antes de aprovar.</p>
        </div>
      </CardContent>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        onConfirm={handleAprovar}
        variant="default"
        title="Aprovar esta proposta?"
        itemName={projeto.projeto_nome}
        description={
          projeto.valor_contrato != null
            ? `Ao confirmar, o projeto será iniciado com o valor de ${formatCurrency(
                projeto.valor_contrato
              )}. Esta ação confirma o contrato: se precisar de alterações, fale com o escritório antes.`
            : "Ao confirmar, o projeto será iniciado conforme a proposta enviada. Esta ação confirma o contrato: se precisar de alterações, fale com o escritório antes."
        }
        confirmText="Confirmar aprovação"
        cancelText="Voltar"
      />
    </Card>
  );
}

function ProjetoOverview({ projeto, refresh }: { projeto: ClienteProjetoData; refresh: () => void }) {
  // A proposta enviada é o sinal, não o status do projeto: status_projeto não tem
  // "Proposta", e a checagem antiga nunca mostrava o cartão (corrigido em 13/10).
  const mostrarAprovar = projeto.proposta_aguardando_aprovacao === true;
  const financeiro = usePortalFinanceiro();
  const parcelas = financeiro.data?.parcelas.filter((p) => p.projeto_id === projeto.projeto_id);
  const aditivoPendente = !!usePortalAditivos(projeto.projeto_id).data?.some(aguardaResposta);

  return (
    <div className="space-y-6">
      <EntregasContent projetoId={projeto.projeto_id} apenasPendentes />
      <PortalAditivos projetoId={projeto.projeto_id} mostrar="pendentes" />
      <PortalAtualizacoes projetoId={projeto.projeto_id} />
      <PortalDocumentos projetoId={projeto.projeto_id} />
      <PortalAditivos projetoId={projeto.projeto_id} mostrar="respondidos" />

      {mostrarAprovar ? (
        <AprovarPropostaCard projeto={projeto} refresh={refresh} />
      ) : parcelas ? (
        <PendenciasCard
          baseUrl={`/cliente/projeto/${projeto.projeto_id}`}
          parcelas={parcelas}
          haOutraPendencia={aditivoPendente}
        />
      ) : (
        <ParcelasIndisponiveis financeiro={financeiro} />
      )}

      <div className="grid grid-cols-2 gap-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Início do Projeto</p>
            <p className="text-sm font-semibold mt-1">{formatDataProjeto(projeto.data_inicio)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Previsão de Conclusão</p>
            <p className="text-sm font-semibold mt-1">{formatDataProjeto(projeto.data_previsao)}</p>
          </CardContent>
        </Card>
      </div>

      <TimelineContent disciplinas={(projeto.disciplinas as TimelineDisciplina[]) ?? []} />
    </div>
  );
}

function ParcelasIndisponiveis({ financeiro }: { financeiro: ReturnType<typeof usePortalFinanceiro> }) {
  if (!financeiro.isError) return <Esqueleto linhas={2} label="Carregando as parcelas" />;
  return (
    <Card>
      <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
        <p role="alert">Não foi possível carregar as parcelas agora.</p>
        <Button size="sm" variant="outline" loading={financeiro.isFetching} onClick={() => void financeiro.refetch()}>
          Tentar de novo
        </Button>
      </CardContent>
    </Card>
  );
}

function ProjetoFinanceiro({ projeto }: { projeto: ClienteProjetoData }) {
  const financeiro = usePortalFinanceiro();
  if (!financeiro.data) return <ParcelasIndisponiveis financeiro={financeiro} />;
  const { parcelas, pix_chave, pix_instrucoes } = financeiro.data;
  return (
    <FinanceiroContent
      parcelas={parcelas.filter((p) => p.projeto_id === projeto.projeto_id)}
      pixChave={pix_chave}
      pixInstrucoes={pix_instrucoes}
      aguardaAprovacao={projeto.proposta_aguardando_aprovacao === true}
    />
  );
}

export default function ClienteProjetoDetail() {
  const { id } = useParams<{ id: string }>();
  usePageTitle("Portal | Projeto");
  const account = useOutletContext<ClienteAccount>();
  const { data, loading, error, refresh } = useClienteProjetoData(id);
  const location = useLocation();
  const nomeDaLista = useNomeDaLista();
  usePouso(id);

  if (loading) {
    return (
      <ClienteShell account={account} projetoId={id} projetoNome={nomeDaLista}>
        <Esqueleto forma="detalhe" linhas={4} label="Carregando o projeto" />
      </ClienteShell>
    );
  }

  if (error || !data) {
    return (
      <ClienteShell account={account}>
        <div className="flex justify-center py-12">
          <Card className="max-w-md">
            <CardContent className="p-8 text-center">
              <Building2 className="h-10 w-10 mx-auto mb-4 text-muted-foreground" />
              <h2 className="text-lg font-semibold mb-2">Projeto não encontrado</h2>
              <p className="text-sm text-muted-foreground">
                {error || "Não foi possível carregar os dados do projeto."}
              </p>
            </CardContent>
          </Card>
        </div>
      </ClienteShell>
    );
  }

  // Determina qual aba mostrar com base na URL
  const basePath = `/cliente/projeto/${id}`;
  const subPath = location.pathname.replace(basePath, "");

  let content: React.ReactNode;
  if (subPath === "/financeiro") {
    content = <ProjetoFinanceiro projeto={data} />;
  } else if (subPath === "/arquivos") {
    content = <ArquivosDoProjeto projetoId={data.projeto_id} />;
  } else {
    content = <ProjetoOverview projeto={data} refresh={refresh} />;
  }

  return (
    <ClienteShell account={account} projetoId={data.projeto_id} projetoNome={data.projeto_nome}>
      {content}
    </ClienteShell>
  );
}
