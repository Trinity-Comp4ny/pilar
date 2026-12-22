import { cn } from "@/lib/utils";
import { useState } from "react";
import { format } from "date-fns";
import { useNavigate } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { KPICard } from "@/components/KPICard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FormDialog } from "@/components/FormDialog";
import { DatePicker } from "@/components/ui/date-picker";
import { Label } from "@/components/ui/label";
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileCheck,
  XCircle,
  DollarSign,
  TrendingUp,
  CalendarClock,
  ExternalLink,
  MoreVertical,
  Plus,
} from "lucide-react";
import { toast } from "sonner";
import {
  usePagamentosProjeto,
  useMarcarRecebido,
  getDiasStatus,
  type PagamentoProjeto,
} from "@/pages/projetos/hooks/usePagamentosProjeto";
import { useContasOpcoes } from "@/hooks/useContasOpcoes";
import { usePagamentosInformados } from "@/hooks/usePagamentosInformados";
import { formatDate } from "@/lib/format";
import { getSafeErrorMessage } from "@/lib/safeError";
import { useMarcosCobranca } from "../hooks/useMarcosCobranca";
import { ParcelasProjetoDialog } from "./ParcelasProjetoDialog";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { statusBadgeClasses } from "@/lib/status";

import { Esqueleto } from "@/components/motion/Esqueleto";
import { MarcosCobrancaLista } from "./MarcosCobrancaLista";

interface PagamentosTabProps {
  projetoId: string;
  canEdit: boolean;
}

type FiltroStatus = "todos" | "pendentes" | "atrasados" | "recebidos";

// Cor do badge vem do registry único (financeiro), evitando mapa divergente.
// bgCard (accent lateral do card) não tem token equivalente no design system
// ainda; mantido cru (ver relatório do lote).
const STATUS_CONFIG: Record<string, { label: string; color: string; bgCard: string; icon: typeof Clock }> = {
  Pendente: {
    label: "Pendente",
    color: statusBadgeClasses("financeiro", "Pendente"),
    bgCard: "border-l-yellow-400",
    icon: Clock,
  },
  Atrasado: {
    label: "Atrasado",
    color: statusBadgeClasses("financeiro", "Atrasado"),
    bgCard: "border-l-red-500",
    icon: AlertTriangle,
  },
  Recebido: {
    label: "Recebido",
    color: statusBadgeClasses("financeiro", "Recebido"),
    bgCard: "border-l-green-500",
    icon: CheckCircle2,
  },
  Pago: {
    label: "Pago",
    color: statusBadgeClasses("financeiro", "Pago"),
    bgCard: "border-l-green-500",
    icon: CheckCircle2,
  },
  Cancelado: {
    label: "Cancelado",
    color: statusBadgeClasses("financeiro", "Cancelado"),
    bgCard: "border-l-gray-400",
    icon: XCircle,
  },
};

function StatusBadgeAlerta({ pagamento }: { pagamento: PagamentoProjeto }) {
  const { dias, tipo } = getDiasStatus(pagamento);
  const config = STATUS_CONFIG[pagamento.status] || STATUS_CONFIG.Pendente;

  return (
    <div className="flex items-center gap-1.5">
      <Badge className={`text-xs ${config.color}`}>{config.label}</Badge>
      {tipo === "atrasado" && <span className="text-xs font-medium text-danger-mid">{dias}d atrasado</span>}
      {tipo === "proximo" && dias <= 7 && (
        <span className="text-xs font-medium text-warning-mid">vence em {dias}d</span>
      )}
    </div>
  );
}

export function PagamentosTab({ projetoId, canEdit }: PagamentosTabProps) {
  const formatCurrency = useMoneyMask();
  const [filtro, setFiltro] = useState<FiltroStatus>("todos");
  const [receber, setReceber] = useState<PagamentoProjeto | null>(null);
  const [dataReceb, setDataReceb] = useState("");
  const [conta, setConta] = useState("");
  const [gerando, setGerando] = useState(false);
  const navigate = useNavigate();
  const contas = useContasOpcoes(!!receber);
  const { data: marcos = [] } = useMarcosCobranca(projetoId);
  const { data, isLoading } = usePagamentosProjeto(projetoId);
  const marcarRecebido = useMarcarRecebido();

  const informados = usePagamentosInformados();

  const pagamentos = data?.pagamentos ?? [];
  const resumo = data?.resumo;

  const filtrados = pagamentos.filter((p) => {
    if (filtro === "pendentes") return p.status === "Pendente";
    if (filtro === "atrasados")
      return p.status === "Atrasado" || (p.status === "Pendente" && getDiasStatus(p).tipo === "atrasado");
    if (filtro === "recebidos") return p.status === "Recebido" || p.status === "Pago";
    return true;
  });

  const abrirReceber = (p: PagamentoProjeto) => {
    setDataReceb(format(new Date(), "yyyy-MM-dd"));
    setConta(p.conta_id ?? "");
    setReceber(p);
  };

  const handleConfirmRecebido = () => {
    if (!receber) return;
    if (!conta) {
      toast.error("Escolha a conta", { description: "Sem ela, o saldo da conta não bate com o banco." });
      return;
    }
    marcarRecebido.mutate(
      { receitaId: receber.id, dataRecebimento: dataReceb, contaId: conta },
      {
        onSuccess: () => {
          toast.success("Recebimento registrado");
          setReceber(null);
        },
        onError: (e) =>
          toast.error("Não foi possível registrar o recebimento", {
            description: getSafeErrorMessage(e, "Tente de novo em instantes."),
          }),
      }
    );
  };

  // Quem cobra por etapa gera o título ao concluir a etapa: parcela por cima cobraria duas vezes.
  const saldoALancar = Math.round(((resumo?.totalContrato ?? 0) - (resumo?.totalFaturado ?? 0)) * 100) / 100;
  const podeGerar = canEdit && marcos.length === 0 && saldoALancar > 0;

  if (isLoading) {
    return <Esqueleto forma="detalhe" linhas={4} label="Carregando os pagamentos" />;
  }

  return (
    <Card>
      <CardContent className="p-4 space-y-4">
        <MarcosCobrancaLista projetoId={projetoId} contrato={resumo?.totalContrato ?? 0} canEdit={canEdit} />
        {/* Cards de resumo */}
        {resumo && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <KPICard
                label="Valor do Contrato"
                value={formatCurrency(resumo.totalContrato)}
                icon={DollarSign}
                tone="neutral"
              />
              <KPICard
                label="Total Recebido"
                value={formatCurrency(resumo.totalRecebido)}
                icon={TrendingUp}
                tone="positive"
                subtitle={`${resumo.percentualRecebido}% do contrato`}
              />
              <KPICard
                label="Pendente"
                value={formatCurrency(resumo.totalPendente)}
                valueSlot={
                  <p className="truncate pl-1 text-base font-bold tabular-nums text-warning-strong @[9rem]:text-lg">
                    {formatCurrency(resumo.totalPendente)}
                  </p>
                }
                icon={CalendarClock}
                tone="warning"
                subtitle={`${resumo.qtdPendentes} pagamento(s)`}
              />
              <KPICard
                label="Atrasado"
                value={formatCurrency(resumo.totalAtrasado)}
                valueTone={resumo.qtdAtrasados > 0 ? "danger" : undefined}
                icon={AlertTriangle}
                tone={resumo.qtdAtrasados > 0 ? "danger" : "neutral"}
                subtitle={resumo.qtdAtrasados > 0 ? `${resumo.qtdAtrasados} pagamento(s)` : "Nenhum atraso"}
              />
            </div>

            {resumo.proximoVencimento && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-md bg-warning-soft border border-warning-mid-border">
                <CalendarClock className="h-4 w-4 text-warning-mid" />
                <span className="text-xs text-warning-strong">
                  Próximo vencimento: <strong>{formatDate(resumo.proximoVencimento)}</strong>
                </span>
              </div>
            )}
          </>
        )}

        {/* Filtro + Lista */}
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">Pagamentos</h3>
          <div className="flex items-center gap-2">
            {podeGerar && (
              <Button size="sm" variant="outline" onClick={() => setGerando(true)}>
                <Plus aria-hidden="true" />
                Gerar parcelas
              </Button>
            )}
            <Select value={filtro} onValueChange={(v) => setFiltro(v as FiltroStatus)}>
              <SelectTrigger className="w-[160px] h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos</SelectItem>
                <SelectItem value="pendentes">Pendentes</SelectItem>
                <SelectItem value="atrasados">Atrasados</SelectItem>
                <SelectItem value="recebidos">Recebidos</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {filtrados.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6">
            {pagamentos.length === 0
              ? podeGerar
                ? "Nenhuma parcela ainda. Gere as parcelas do contrato e elas entram no Financeiro."
                : "Nenhum pagamento registrado para este projeto."
              : "Nenhum pagamento encontrado com este filtro."}
          </p>
        ) : (
          <div className="space-y-2">
            {filtrados.map((pag) => {
              const config = STATUS_CONFIG[pag.status] || STATUS_CONFIG.Pendente;
              const Icon = config.icon;
              const isPendente = pag.status === "Pendente" || pag.status === "Atrasado";
              const informado = isPendente && informados.data?.some((i) => i.receita_id === pag.id);

              return (
                <div
                  key={pag.id}
                  className={`flex items-center gap-3 p-3 border rounded-lg border-l-4 ${config.bgCard}`}
                >
                  <div className={`p-1.5 rounded ${config.color}`}>
                    <Icon className="h-4 w-4" />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium truncate">{pag.descricao}</p>
                      {pag.parcela_numero && pag.parcela_total && (
                        <Badge variant="outline" className="text-xs shrink-0">
                          {pag.parcela_numero}/{pag.parcela_total}
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                      <span>Venc: {formatDate(pag.data_vencimento)}</span>
                      {pag.data_recebimento && <span>· Receb: {formatDate(pag.data_recebimento)}</span>}
                      {pag.nota_fiscal && <span>· NF: {pag.nota_fiscal}</span>}
                      {pag.forma_pagamento && <span>· {pag.forma_pagamento}</span>}
                    </div>
                    {informado && (
                      <p className="mt-0.5 text-xs font-medium text-info-strong">Cliente enviou o comprovante</p>
                    )}
                  </div>

                  <div className="text-right shrink-0">
                    <p
                      className={cn(
                        "text-sm font-bold tabular-nums",
                        pag.status === "Recebido" || pag.status === "Pago"
                          ? "text-positive-strong"
                          : pag.status === "Atrasado" || getDiasStatus(pag).tipo === "atrasado"
                            ? "text-negative-strong"
                            : pag.status === "Pendente"
                              ? "text-warning-strong"
                              : undefined
                      )}
                    >
                      {formatCurrency(pag.valor)}
                    </p>
                    <StatusBadgeAlerta pagamento={pag} />
                  </div>

                  {canEdit && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" className="shrink-0" aria-label="Ações do pagamento">
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {informado ? (
                          <DropdownMenuItem
                            onClick={() => navigate(`/financeiro?tab=lancamentos&lancamento=${pag.id}`)}
                          >
                            <FileCheck className="mr-2 h-4 w-4 text-info-strong" />
                            Conferir comprovante
                          </DropdownMenuItem>
                        ) : (
                          <>
                            {isPendente && (
                              <DropdownMenuItem onClick={() => abrirReceber(pag)}>
                                <CheckCircle2 className="mr-2 h-4 w-4 text-positive-strong" />
                                Registrar recebimento
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuItem
                              onClick={() => navigate(`/financeiro?tab=lancamentos&lancamento=${pag.id}`)}
                            >
                              <ExternalLink className="mr-2 h-4 w-4" />
                              Abrir no Financeiro
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>

      <FormDialog
        open={!!receber}
        onOpenChange={(open) => !open && setReceber(null)}
        onSubmit={handleConfirmRecebido}
        title="Registrar recebimento"
        description={receber && `${receber.descricao}, ${formatCurrency(receber.valor)}`}
        size="sm"
        submitLabel="Confirmar"
        isPending={marcarRecebido.isPending}
      >
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Data em que caiu na conta</Label>
            <DatePicker value={dataReceb} onChange={setDataReceb} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="conta-recebimento">Conta *</Label>
            <Select value={conta} onValueChange={setConta}>
              <SelectTrigger id="conta-recebimento" aria-label="Conta">
                <SelectValue placeholder="Em qual conta entrou" />
              </SelectTrigger>
              <SelectContent>
                {contas.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </FormDialog>

      {gerando && resumo && data?.projeto && (
        <ParcelasProjetoDialog
          projetoId={projetoId}
          projeto={data.projeto}
          contrato={resumo.totalContrato}
          jaLancado={resumo.totalFaturado}
          onClose={() => setGerando(false)}
        />
      )}
    </Card>
  );
}
