import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { DesbloqueioNivel } from "@/components/trial/DesbloqueioNivel";
import { Card } from "@/components/ui/card";
import { useNivelConfianca } from "@/hooks/useNivelConfianca";
import { usePermissions } from "@/hooks/usePermissions";
import {
  PROPOSTA_STATUS_CONFIG,
  useConverterProposta,
  usePropostaDisciplinas,
  useUpdateProposta,
  type Proposta,
} from "@/hooks/usePropostas";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { analytics } from "@/lib/analytics";
import { formatDate } from "@/lib/format";
import { parseCapacidadeError, type CapacidadeErro } from "@/lib/capacidade";
import { useEstimativasDaProposta } from "../../hooks/useEstimativasDaProposta";
import { disciplinasDoDocumento } from "../../lib/disciplinasDocumento";
import { linhaGravada, parcelaDa } from "../../lib/escopo";
import { CriarProjetoDialog } from "../CriarProjetoDialog";
import { EnviarPropostaDialog } from "../EnviarPropostaDialog";
import { GerarPropostaDialog } from "../GerarPropostaDialog";
import { PropostaSituacao } from "../PropostaSituacao";
import { RetornoDoCliente } from "../RetornoDoCliente";
import { SmartInvoiceDialog } from "../SmartInvoiceDialog";
import { conquista } from "@/components/motion/conquista";

interface Props {
  proposta: Proposta;
  hoje: string;
  enviando: boolean;
  onEnviar: (aberto: boolean) => void;
  onEditar: () => void;
  onExcluir: () => void;
  /** Veio da fila de pendências: já abre a mensagem de retorno. */
  abrirRetorno?: boolean;
}

/** O que o cliente vai receber e o que já aconteceu com a proposta. */
export function PassoRevisar({ proposta, hoje, enviando, onEnviar, onEditar, onExcluir, abrirRetorno }: Props) {
  const formatCurrency = useMoneyMask();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const canEdit = can("propostas", "edit");
  const update = useUpdateProposta();
  const converter = useConverterProposta();
  const { isAdmin } = useNivelConfianca();
  const { data: gravadas = [] } = usePropostaDisciplinas(proposta.id);
  const { data: estimativas } = useEstimativasDaProposta(proposta.id, can("estimativa_obra", "view"));
  const linhas = gravadas.map(linhaGravada);
  const total = linhas.reduce((s, l) => s + l.valor_venda, 0);

  const [criando, setCriando] = useState(false);
  const [contrato, setContrato] = useState(false);
  const [capacidade, setCapacidade] = useState<CapacidadeErro | null>(null);
  const [faturar, setFaturar] = useState<string | null>(null);

  const fatosDoAceite = [
    proposta.cliente_nome || proposta.lead_nome,
    proposta.valor_proposto ? formatCurrency(proposta.valor_proposto) : null,
  ];

  const mudarStatus = (id: string, status: string) => {
    if (!canEdit) return;
    update.mutate(
      { id, status },
      {
        onSuccess: () => {
          analytics.track("proposta_status_alterado", { proposta_id: id, status });
          if (status === "aceita") conquista("Proposta aceita", fatosDoAceite);
          else toast.success(`Proposta ${PROPOSTA_STATUS_CONFIG[status]?.label || status}`);
        },
        onError: () => toast.error("Erro"),
      }
    );
  };

  const criarProjeto = () =>
    converter.mutate(proposta.id, {
      onSuccess: (projetoId) => {
        // Vindo de "Aceitar e criar projeto", o aceite é a notícia; de uma já aceita, é só a criação.
        if (proposta.status === "aceita") {
          toast.success("Projeto criado", {
            description: "A proposta foi convertida em projeto com orçamento pré-preenchido.",
          });
        } else {
          conquista("Proposta aceita, projeto criado", fatosDoAceite);
        }
        setCriando(false);
        setFaturar(projetoId);
      },
      onError: (err) => {
        const erro = parseCapacidadeError(err);
        if (!erro) {
          toast.error("Erro na conversão");
          return;
        }
        analytics.track("trial_limite_atingido", { recurso: erro.recurso, limite: erro.limite });
        setCriando(false);
        setCapacidade(erro);
      },
    });

  const marcarContrato = (campo: "contrato_assinado" | "contrato_recusado", valor: boolean, aviso?: () => void) => {
    if (canEdit) update.mutate({ id: proposta.id, [campo]: valor } as never, { onSuccess: aviso });
  };

  return (
    <div className="space-y-4">
      <Card className="rounded-xl p-4 shadow-none">
        <h2 className="text-sm font-semibold">Escopo</h2>
        {linhas.length === 0 ? (
          <p className="mt-2 text-xs text-muted-foreground">Nenhuma disciplina no escopo ainda.</p>
        ) : (
          <ul className="mt-1 divide-y divide-border/60">
            {linhas.map((l) => (
              <li key={l.id} className="flex items-start justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{l.disciplina}</p>
                  <p className="text-xs text-muted-foreground">
                    {[
                      l.entregaveis,
                      l.prazo_dias ? `${l.prazo_dias} dias` : null,
                      l.revisoes !== undefined ? `${l.revisoes} ${l.revisoes === 1 ? "revisão" : "revisões"}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-sm tabular-nums">{l.valor_venda ? formatCurrency(l.valor_venda) : "—"}</p>
                  <p className="text-xs text-muted-foreground">{parcelaDa(l, total)}%</p>
                </div>
              </li>
            ))}
          </ul>
        )}
        <dl className="divide-y divide-border/60 border-t border-border/60 text-xs">
          {[
            ["Cliente", proposta.cliente_nome || proposta.lead_nome],
            ["Valor proposto", proposta.valor_proposto ? formatCurrency(proposta.valor_proposto) : null],
            ["Validade", proposta.validade ? formatDate(proposta.validade) : null],
            ["Localização", proposta.localizacao],
            ["Área", proposta.area_m2 ? `${proposta.area_m2} m²` : null],
            [
              "Revisão extra",
              [
                proposta.revisao_extra_hora ? `${formatCurrency(proposta.revisao_extra_hora)}/h` : null,
                proposta.revisao_extra_prancha
                  ? `${formatCurrency(proposta.revisao_extra_prancha)} por revisão de prancha`
                  : null,
              ]
                .filter(Boolean)
                .join(" ou "),
            ],
            ["Observações", proposta.observacao],
          ]
            .filter(([, v]) => v)
            .map(([rotulo, valor]) => (
              <div key={rotulo} className="flex gap-3 py-2.5">
                <dt className="w-28 shrink-0 text-muted-foreground">{rotulo}</dt>
                <dd className="min-w-0">{valor}</dd>
              </div>
            ))}
        </dl>
      </Card>

      {proposta.status === "enviada" && (
        <RetornoDoCliente proposta={proposta} hoje={hoje} canEdit={canEdit} abrirContato={abrirRetorno} />
      )}
      <PropostaSituacao
        proposta={proposta}
        canEdit={canEdit}
        canDelete={can("propostas", "delete")}
        podeVerLinks={can("financeiro")}
        hoje={hoje}
        onEdit={onEditar}
        onDelete={onExcluir}
        onStatusChange={mudarStatus}
        onGerarDocx={() => onEnviar(true)}
        onGerarContrato={() => {
          if (proposta.contrato_recusado) marcarContrato("contrato_recusado", false);
          setContrato(true);
        }}
        onConverter={() => setCriando(true)}
        estimativas={estimativas}
        onEstimar={
          can("estimativa_obra", "create")
            ? () => navigate(`/obras/estimativas/nova?proposta=${proposta.id}`)
            : undefined
        }
        onMarcarContratoAssinado={() => marcarContrato("contrato_assinado", true)}
        onRecusarContrato={() =>
          marcarContrato("contrato_recusado", true, () =>
            toast.info("Contrato recusado registrado.", {
              description: "Gere um novo contrato quando estiver pronto para reenviar.",
            })
          )
        }
        isUpdating={update.isPending}
      />

      {criando && (
        <CriarProjetoDialog
          proposta={proposta}
          pendente={converter.isPending}
          onCancelar={() => setCriando(false)}
          onCriar={criarProjeto}
        />
      )}
      {capacidade && (
        <DesbloqueioNivel
          open
          onOpenChange={(o) => !o && setCapacidade(null)}
          recurso={capacidade.recurso}
          limite={capacidade.limite}
          isAdmin={isAdmin}
        />
      )}
      {enviando && (
        <EnviarPropostaDialog
          open
          onOpenChange={onEnviar}
          proposta={proposta}
          disciplinas={disciplinasDoDocumento(gravadas)}
          onSent={() => {
            onEnviar(false);
            mudarStatus(proposta.id, "enviada");
          }}
        />
      )}
      {contrato && (
        <GerarPropostaDialog
          open
          onOpenChange={setContrato}
          mode="contrato"
          proposta={proposta}
          disciplinas={disciplinasDoDocumento(gravadas)}
          onSent={() => {
            void queryClient.invalidateQueries({ queryKey: ["propostas"] });
            setContrato(false);
          }}
        />
      )}
      {faturar && (
        <SmartInvoiceDialog
          open
          projetoId={faturar}
          propostaValor={proposta.valor_proposto ?? 0}
          propostaNome={proposta.titulo}
          onClose={() => navigate(`/projetos/${faturar}`)}
        />
      )}
    </div>
  );
}
