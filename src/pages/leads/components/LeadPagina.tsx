import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  Calendar,
  CheckCircle2,
  Copy,
  FileText,
  FolderPlus,
  MoreHorizontal,
  Pencil,
  Trash2,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { PilarPage } from "@/components/PilarPage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { usePouso } from "@/components/motion/cardVoador";
import { BusyMark } from "@/components/motion/BusyMark";
import { MargemPropostaBadge } from "@/components/MargemPropostaBadge";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { usePermissions } from "@/hooks/usePermissions";
import { type Lead, type LeadUpdate } from "@/hooks/useLeads";
import { PROPOSTA_STATUS_CONFIG, type Proposta } from "@/hooks/usePropostas";
import { formatDate, formatDateDisplay } from "@/lib/format";
import { cn } from "@/lib/utils";
import { statusExibido } from "@/pages/leads/lib/comercial";
import { etapaDoLead } from "@/pages/leads/lib/etapas";
import type { LeadEtapa } from "@/pages/leads/hooks/useLeadEtapas";
import { useLeadAtividades } from "../hooks/useLeadAtividades";
import { LeadAtividadesPanel } from "./LeadAtividadesPanel";
import { LeadPropostasPanel } from "./LeadPropostasPanel";
import { ProximoPasso } from "./ProximoPasso";
import { sugestaoDoLead } from "../lib/proximoPasso";

const STATUS_CONFIG: Record<string, { label: string; color: string }> = {
  Novo: { label: "Novo", color: "bg-info-soft text-info-strong" },
  "Em contato": { label: "Em Contato", color: "bg-highlight-soft text-highlight-strong" },
  Proposta: { label: "Proposta", color: "bg-warning-soft text-warning-strong" },
  Negociação: { label: "Em Negociação", color: "bg-brand text-ink" },
  Ganho: { label: "Ganho", color: "bg-positive/10 text-positive-strong" },
  Perdido: { label: "Perdido", color: "bg-danger-soft text-danger-strong" },
};

interface LeadMember {
  id: string;
  first_name: string;
  last_name: string;
}

interface Props {
  lead: Lead;
  etapas: LeadEtapa[];
  onMoverEtapa: (etapa: LeadEtapa) => void;
  comentarioDestacado?: string | null;
  canEdit: boolean;
  members: LeadMember[];
  onEdit: (lead: Lead) => void;
  onDelete: (id: string) => void;
  onSalvarPasso: (dados: LeadUpdate) => void;
  salvandoPasso?: boolean;
  onPerder: () => void;
  onCreateProposta: () => void;
  onConvert: () => void;
  createPropostaPending?: boolean;
  proposta?: Proposta | null;
  onOpenProposta?: (id: string) => void;
  onConvertProjeto?: () => void;
  convertProjetoPending?: boolean;
  /** Abre a estimativa de obra já ligada a este lead; ausente quando a empresa não tem a estimativa. */
  onEstimar?: () => void;
}

/** Página do lead: próximo passo, histórico e propostas; dados e contato ao lado. */
export function LeadPagina({
  lead,
  etapas,
  onMoverEtapa,
  comentarioDestacado,
  canEdit,
  members,
  onEdit,
  onDelete,
  onSalvarPasso,
  salvandoPasso = false,
  onPerder,
  onCreateProposta,
  onConvert,
  createPropostaPending = false,
  proposta,
  onOpenProposta,
  onConvertProjeto,
  convertProjetoPending = false,
  onEstimar,
}: Props) {
  const formatCurrency = useMoneyMask();
  usePouso(lead.id);
  const { can } = usePermissions();
  const podeVerMargem = can("financeiro");
  const { adicionar, data: atividades } = useLeadAtividades(lead.id);

  const statusConfig = STATUS_CONFIG[lead.status];
  const etapa = etapaDoLead(lead, etapas);
  const responsavel = members.find((m) => m.id === lead.responsavel_id);
  const nomeCompleto = [lead.nome, lead.sobrenome].filter(Boolean).join(" ");
  const propStatus = proposta ? statusExibido(proposta) : null;
  const propStatusConfig = propStatus ? PROPOSTA_STATUS_CONFIG[propStatus] : null;
  const podeConverterProjeto = !!proposta && proposta.projeto_id == null;
  const emAberto = lead.status !== "Perdido" && lead.status !== "Ganho";

  const dados: [string, string | null | undefined][] = [
    ["Valor estimado", lead.valor_estimado != null ? formatCurrency(lead.valor_estimado) : null],
    ["Fecha em", lead.previsao_fechamento ? formatDate(lead.previsao_fechamento) : null],
    ["Responsável", responsavel ? `${responsavel.first_name} ${responsavel.last_name}` : null],
    ["Origem", lead.origem],
  ];

  const copiarLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/gestao/leads/${lead.id}`);
      toast.success("Link copiado");
    } catch {
      toast.error("Não foi possível copiar o link");
    }
  };

  const acoes = (
    <>
      {lead.status === "Ganho" && !lead.cliente_id && (
        <Button size="sm" variant="brand" onClick={onConvert}>
          <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> Transformar em Cliente
        </Button>
      )}
      {canEdit && podeConverterProjeto && onConvertProjeto && (
        <Button size="sm" variant="brand" onClick={onConvertProjeto} disabled={convertProjetoPending}>
          {convertProjetoPending ? (
            <BusyMark className="mr-1.5 h-3.5 w-3.5" />
          ) : (
            <FolderPlus className="mr-1.5 h-3.5 w-3.5" />
          )}
          Converter em projeto
        </Button>
      )}
      {!proposta && emAberto && (
        <Button size="sm" variant="brand" onClick={onCreateProposta} disabled={createPropostaPending}>
          {createPropostaPending ? (
            <BusyMark className="mr-1.5 h-3.5 w-3.5" />
          ) : (
            <FileText className="mr-1.5 h-3.5 w-3.5" />
          )}
          Criar proposta
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="icon" variant="outline" aria-label="Mais ações">
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => void copiarLink()}>
            <Copy className="mr-2 h-3.5 w-3.5" /> Copiar link
          </DropdownMenuItem>
          {canEdit && (
            <>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <ArrowRight className="mr-2 h-3.5 w-3.5" /> Mover para
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  {etapas
                    .filter((e) => e.id !== etapa?.id)
                    .map((e) => (
                      <DropdownMenuItem key={e.id} onClick={() => onMoverEtapa(e)}>
                        {e.nome}
                      </DropdownMenuItem>
                    ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              <DropdownMenuItem onClick={() => onEdit(lead)}>
                <Pencil className="mr-2 h-3.5 w-3.5" /> Editar
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => onDelete(lead.id)}>
                <Trash2 className="mr-2 h-3.5 w-3.5" /> Excluir
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );

  return (
    <PilarPage title={nomeCompleto} breadcrumbs={[{ label: "Leads", to: "/gestao/leads" }]} actions={acoes}>
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Badge className={statusConfig?.color}>{etapa?.nome ?? statusConfig?.label ?? lead.status}</Badge>
          {lead.status === "Perdido" && <AlertTriangle size={14} className="text-danger-strong" aria-hidden="true" />}
          {lead.empresa_lead && <span className="truncate text-sm text-muted-foreground">{lead.empresa_lead}</span>}
        </div>

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0 space-y-4">
            {emAberto && (
              <ProximoPasso
                key={lead.id}
                lead={lead}
                canEdit={canEdit}
                salvando={salvandoPasso}
                // Só sugere depois de ler o histórico: sem ele, todo lead antigo pareceria parado.
                sugestao={atividades ? sugestaoDoLead(lead, atividades.at(-1)) : null}
                onSalvar={onSalvarPasso}
                onConcluir={(passo) => adicionar.mutate({ texto: `Concluído: ${passo}` })}
                extra={
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    onClick={onPerder}
                  >
                    Marcar como perdido
                  </Button>
                }
              />
            )}

            {lead.status === "Perdido" && lead.motivo_perda && (
              <div className="space-y-1.5">
                <Label className="text-muted-foreground text-danger-strong">Motivo da Perda</Label>
                <p className="text-sm text-danger-mid bg-danger-soft p-3 rounded-lg border border-danger-soft-border">
                  {lead.motivo_perda}
                </p>
              </div>
            )}

            {lead.status === "Ganho" && lead.convertido_em && (
              <div className="space-y-1.5">
                <Label className="text-muted-foreground text-positive-strong">Convertido em</Label>
                <p className="text-sm text-positive-strong bg-positive/10 p-3 rounded-lg border border-positive/10">
                  {formatDateDisplay(lead.convertido_em)}
                </p>
              </div>
            )}

            <Card className="flex min-w-0 flex-col rounded-xl shadow-none">
              <LeadAtividadesPanel
                key={lead.id}
                leadId={lead.id}
                canEdit={canEdit}
                comentarioDestacado={comentarioDestacado}
                rodape={
                  lead.created_at ? (
                    <div className="flex gap-3 border-t border-border pt-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-muted text-foreground/70">
                        <UserPlus className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="text-sm">
                        <p>Lead criado</p>
                        <p className="text-xs text-muted-foreground">
                          {lead.origem ? `origem: ${lead.origem} · ` : ""}
                          {formatDate(lead.created_at.slice(0, 10))}
                        </p>
                      </div>
                    </div>
                  ) : null
                }
              />
            </Card>

            <section aria-label="Propostas" className="space-y-3">
              {proposta && (
                <div className="space-y-2 rounded-xl border border-border bg-card p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">Proposta</h3>
                    {propStatusConfig && <Badge className={propStatusConfig.color}>{propStatusConfig.label}</Badge>}
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                    {proposta.valor_proposto != null && (
                      <span className="font-semibold text-foreground tabular-nums">
                        {formatCurrency(proposta.valor_proposto)}
                      </span>
                    )}
                    {podeVerMargem && <MargemPropostaBadge dadosSimulacao={proposta.dados_simulacao} />}
                    {proposta.margem_estimada_pct != null && (
                      <span className="text-muted-foreground">margem {Math.round(proposta.margem_estimada_pct)}%</span>
                    )}
                    {proposta.validade && (
                      <span className="text-muted-foreground flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        validade {formatDate(proposta.validade)}
                      </span>
                    )}
                  </div>
                  {onOpenProposta && (
                    <Button variant="ghost" size="xs" className="px-2" onClick={() => onOpenProposta(proposta.id)}>
                      <Pencil className="mr-1.5 h-3.5 w-3.5" /> Editar proposta
                    </Button>
                  )}
                </div>
              )}
              <LeadPropostasPanel key={lead.id} lead={lead} canEdit={canEdit} />
            </section>
          </div>

          <div className="min-w-0 space-y-4">
            <Card className="rounded-xl p-4 shadow-none">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Dados</h3>
                {canEdit && (
                  <Button size="xs" variant="ghost" onClick={() => onEdit(lead)}>
                    Editar
                  </Button>
                )}
              </div>
              <dl className="mt-1 divide-y divide-border/60">
                {dados.map(([rotulo, valor], i) => (
                  <div key={rotulo} className="flex gap-3 py-3 text-xs last:pb-0">
                    <dt className="w-28 shrink-0 text-muted-foreground">{rotulo}</dt>
                    <dd className={cn("min-w-0 truncate tabular-nums", i === 0 && valor && "font-semibold")}>
                      {valor || "—"}
                    </dd>
                  </div>
                ))}
              </dl>
            </Card>

            <Card className="rounded-xl p-4 shadow-none">
              <h3 className="text-sm font-semibold">Contato</h3>
              <p className="mt-3 text-sm font-semibold">{nomeCompleto}</p>
              {lead.empresa_lead && <p className="text-xs text-muted-foreground">{lead.empresa_lead}</p>}
              {(lead.contato || lead.email) && (
                <p className="mt-2 break-all text-xs">{[lead.contato, lead.email].filter(Boolean).join(" · ")}</p>
              )}
              {lead.notas && (
                <p className="mt-3 whitespace-pre-wrap border-t border-border/60 pt-3 text-xs text-muted-foreground">
                  {lead.notas}
                </p>
              )}
            </Card>

            {onEstimar && lead.status !== "Perdido" && (
              <div className="space-y-2 rounded-xl border border-border bg-card p-4">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                  <Calculator className="h-4 w-4" aria-hidden="true" /> Estimar a obra
                </p>
                <p className="text-xs text-muted-foreground">
                  Leve para a reunião uma faixa de custo e um prazo, com fonte de preço. A estimativa fica ligada a este
                  lead.
                </p>
                <Button size="sm" variant="outline" onClick={onEstimar}>
                  Estimar obra
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </PilarPage>
  );
}
