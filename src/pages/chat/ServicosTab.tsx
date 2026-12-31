import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { DataTable, type ColumnDef } from "@/components/data/DataTable";
import { PontoStatus } from "@/components/StatusBadge";
import { usePermissions } from "@/hooks/usePermissions";
import { formatDateTimeCurto } from "@/lib/format";
import { getSafeErrorMessage } from "@/lib/safeError";
import { useIsMobile } from "@/hooks/use-mobile";
import { useConfirmacoesSemAcesso } from "@/pages/chat/hooks/useConfirmacoesSemAcesso";
import { useAgentesServicos, useDefinirServico, type ServicoEstado } from "@/hooks/useAgentesServicos";
import { LIMITES, ORDEM_SERVICOS, SERVICOS } from "@/lib/servicosAgentes";

function Situacao({ s, semAcesso }: { s: ServicoEstado; semAcesso: number }) {
  const celular = useIsMobile();
  if (!s.ativo) {
    return (
      <PontoStatus tom="neutral">
        {s.alterado_por ? `Pausado por ${s.alterado_por.split(" ")[0]}` : "Desligado"}
      </PontoStatus>
    );
  }
  if (s.com_falha) return <PontoStatus tom="danger">Falhou na última vez</PontoStatus>;
  if (s.servico === "confirmacao_tecnica" && semAcesso > 0)
    return (
      // No celular o cartão não tem a coluna "O que há agora": a contagem e o caminho ficam aqui.
      <Link to="/agentes?aba=pendencias">
        <PontoStatus tom="warning">{celular ? `Falta acesso em ${semAcesso}` : "Falta acesso"}</PontoStatus>
      </Link>
    );
  if (s.servico === "monitorar_arquivos" && !s.fontes) return <PontoStatus tom="neutral">Sem pasta ligada</PontoStatus>;
  if (!s.ultima_execucao) return <PontoStatus tom="info">Ainda não rodou</PontoStatus>;
  return <PontoStatus tom="done">Em dia</PontoStatus>;
}

/**
 * Aba "Serviços" de /agentes (SPEC 177): o que a Pilar faz sem ninguém pedir, de onde lê, quando roda,
 * até onde vai e o botão de pausar. A autonomia é fixa: quem fala com cliente ou mexe em dinheiro
 * passa por aprovação, menos o lembrete de vencimento, que um administrador liga (SPEC 205).
 */
export function ServicosTab() {
  const { data, isPending, error, refetch } = useAgentesServicos();
  const definir = useDefinirServico();
  const { isAdmin, isImpersonating } = usePermissions();
  const podeMudar = isAdmin && !isImpersonating;
  const semAcesso = useConfirmacoesSemAcesso().data?.length ?? 0;

  const linhas = [...(data ?? [])].sort(
    (a, b) => ORDEM_SERVICOS.indexOf(a.servico) - ORDEM_SERVICOS.indexOf(b.servico)
  );

  const mudar = async (s: ServicoEstado, ativo: boolean) => {
    const { nome } = SERVICOS[s.servico];
    try {
      await definir.mutateAsync({ servico: s.servico, ativo });
      toast.success(ativo ? `${nome}: ligado` : `${nome}: pausado`, {
        description: ativo ? "Volta na próxima execução." : "O que já foi preparado continua disponível.",
      });
    } catch (e) {
      toast.error("Não foi possível mudar o serviço", { description: getSafeErrorMessage(e) });
    }
  };

  const colunas: ColumnDef<ServicoEstado>[] = [
    {
      key: "servico",
      header: "Serviço",
      mobile: "title",
      cell: (s) => (
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground">{SERVICOS[s.servico].nome}</p>
          <p className="text-xs text-muted-foreground">{SERVICOS[s.servico].fonte}</p>
        </div>
      ),
    },
    {
      key: "frequencia",
      header: "Quando roda",
      mobile: "subtitle",
      cell: (s) => (
        <div className="text-sm text-ink-soft">
          <p>{SERVICOS[s.servico].frequencia}</p>
          <p className="text-xs text-muted-foreground">
            {s.ultima_execucao ? `Última: ${formatDateTimeCurto(s.ultima_execucao)}` : "Nenhuma execução ainda"}
          </p>
        </div>
      ),
    },
    {
      key: "entrega",
      header: "O que há agora",
      cell: (s) => (
        <div>
          <Link
            to={SERVICOS[s.servico].destino.para}
            className="text-sm text-foreground underline-offset-4 hover:underline"
            title={SERVICOS[s.servico].destino.rotulo}
          >
            {SERVICOS[s.servico].entrega(s.preparados)}
          </Link>
          {s.servico === "confirmacao_tecnica" && semAcesso > 0 && (
            <Link to="/agentes?aba=pendencias" className="block text-xs text-muted-foreground underline">
              {semAcesso} sem responsável com acesso
            </Link>
          )}
        </div>
      ),
    },
    {
      key: "autonomia",
      header: "Autonomia",
      cell: (s) => (
        <div className="max-w-72">
          <p className="flex items-center gap-1.5 text-sm text-foreground">
            {SERVICOS[s.servico].autonomia === "Com aprovação" && (
              <Lock className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden="true" />
            )}
            {SERVICOS[s.servico].autonomia}
          </p>
          <p className="text-xs text-muted-foreground">{SERVICOS[s.servico].limite}</p>
        </div>
      ),
    },
    { key: "situacao", header: "Situação", mobile: "badge", cell: (s) => <Situacao s={s} semAcesso={semAcesso} /> },
    {
      key: "ligado",
      header: "Ligado",
      align: "end",
      mobile: "trailing",
      cell: (s) => (
        <Switch
          checked={s.ativo}
          disabled={!podeMudar || definir.isPending}
          onCheckedChange={(v) => mudar(s, v)}
          aria-label={`${SERVICOS[s.servico].nome} ligado`}
        />
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      <DataTable
        columns={colunas}
        data={{ rows: linhas, isPending, error: error as Error | null }}
        rowKey={(s) => s.servico}
        loadingRows={5}
        loadingLabel="Buscando os serviços"
        minWidth="960px"
        errorState={
          <div className="flex flex-col items-center gap-3 py-8 text-sm text-muted-foreground">
            <p>Não foi possível carregar os serviços.</p>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Tentar de novo
            </Button>
          </div>
        }
      />
      {!podeMudar && <p className="px-1 text-xs text-muted-foreground">Só um administrador liga ou pausa serviços.</p>}
      <section aria-labelledby="limites-agentes" className="px-1">
        <h2 id="limites-agentes" className="text-sm font-semibold text-foreground">
          O que a Pilar não faz
        </h2>
        <ul className="mt-2 grid gap-x-8 gap-y-1.5 text-sm text-ink-soft sm:grid-cols-2">
          {LIMITES.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted-foreground">Estes limites valem sempre. Não há opção para desligar.</p>
      </section>
    </div>
  );
}
