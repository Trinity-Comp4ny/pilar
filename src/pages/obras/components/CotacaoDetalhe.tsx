import { Fragment, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Pencil, Plus, Trash2, Trophy, X } from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState } from "@/components/EmptyState";
import { RowActions } from "@/components/data/RowActions";
import { Recolhivel } from "@/components/motion/Recolhivel";
import { StatusBadge } from "@/components/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { formatDate } from "@/lib/format";
import { menorValorProposta, nomeFornecedorProposta } from "@/lib/obras";
import {
  useDeleteProposta,
  useReabrirCotacao,
  type CotacaoComPropostas,
  type PropostaComFornecedor,
} from "@/pages/obras/hooks/useObraCotacoes";
import { diferencasDoComparativo } from "@/pages/obras/lib/comparativoCotacao";
import { AnalisarOrcamento } from "./AnalisarOrcamento";
import { AvaliarFornecedor } from "./AvaliarFornecedor";
import { AvisoNaoEquivalente } from "./AvisoNaoEquivalente";
import { CotacaoConvites } from "./CotacaoConvites";
import { DecisaoCotacao } from "./DecisaoCotacao";
import { LinkOrcamento } from "./LinkOrcamento";
import { PropostaForm } from "./PropostaForm";

interface Props {
  onFechar: () => void;
  obraId: string;
  cotacao: CotacaoComPropostas;
  canEdit: boolean;
}

/** Cotação aberta ao lado da lista: compara as propostas, adiciona novas e decide a vencedora. */
export function CotacaoDetalhe({ onFechar, obraId, cotacao, canEdit }: Props) {
  const formatCurrency = useMoneyMask();
  const [propostaForm, setPropostaForm] = useState<{ proposta?: PropostaComFornecedor | null } | null>(null);
  const [confirmDel, setConfirmDel] = useState<PropostaComFornecedor | null>(null);
  const [decisao, setDecisao] = useState<string | null>(null);
  const [expandida, setExpandida] = useState<string | null>(null);

  const del = useDeleteProposta(obraId);
  const reabrir = useReabrirCotacao(obraId);

  const propostas = cotacao.propostas;
  const diferencas = useMemo(() => diferencasDoComparativo(cotacao), [cotacao]);
  // Propostas que não são a mesma coisa não têm "menor preço": apontar um enganaria.
  const menor = useMemo(() => (diferencas.length ? null : menorValorProposta(propostas)), [propostas, diferencas]);
  const decidida = cotacao.status === "decidida";
  const editavel = canEdit && cotacao.status === "aberta";

  const subtitulo = [
    cotacao.quantidade != null && `${cotacao.quantidade}${cotacao.unidade ? ` ${cotacao.unidade}` : ""}`,
    cotacao.prazo_necessidade && `precisa até ${formatDate(cotacao.prazo_necessidade)}`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <section aria-label={`Cotação ${cotacao.descricao}`} className="min-w-0 rounded-xl border border-border bg-card">
      <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="text-base font-semibold text-ink">{cotacao.descricao}</h2>
            <StatusBadge domain="cotacao" status={cotacao.status} />
          </div>
          {subtitulo && <p className="mt-0.5 text-sm text-muted-foreground">{subtitulo}</p>}
          {cotacao.observacoes && <p className="mt-0.5 text-sm text-muted-foreground">{cotacao.observacoes}</p>}
        </div>
        <Button
          variant="ghost"
          size="icon"
          // Na tela larga a lista está ao lado: não há para onde voltar.
          className="h-8 w-8 shrink-0 xl:hidden"
          aria-label="Fechar cotação"
          onClick={onFechar}
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      <AnalisarOrcamento obraId={obraId} cotacaoId={cotacao.id} contexto={cotacao.descricao} podeEnviar={editavel}>
        {(botaoAnalisar) => (
          <div className="space-y-4 p-4">
            {editavel && (
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  aria-expanded={!!propostaForm}
                  onClick={() => setPropostaForm(propostaForm ? null : {})}
                >
                  <Plus className="mr-1.5 h-4 w-4" />
                  Adicionar proposta
                </Button>
                {botaoAnalisar}
              </div>
            )}

            <Recolhivel aberto={!!propostaForm}>
              {propostaForm && (
                <PropostaForm
                  key={propostaForm.proposta?.id ?? "nova"}
                  onFechar={() => setPropostaForm(null)}
                  obraId={obraId}
                  cotacaoId={cotacao.id}
                  proposta={propostaForm.proposta}
                />
              )}
            </Recolhivel>

            {canEdit && <CotacaoConvites obraId={obraId} cotacao={cotacao} />}

            {propostas.length === 0 ? (
              <EmptyState
                title="Nenhuma proposta ainda"
                description="Adicione o preço de cada fornecedor para comparar e escolher."
              />
            ) : (
              <div className="overflow-x-auto">
                <AvisoNaoEquivalente diferencas={diferencas} editavel={editavel} />
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-black/5 text-left text-xs text-muted-foreground">
                      <th className="pb-2 font-normal">Fornecedor</th>
                      <th className="pb-2 text-right font-normal">Valor</th>
                      <th className="pb-2 pl-4 text-right font-normal">Prazo</th>
                      <th className="pb-2 pl-4 font-normal">Pagamento</th>
                      <th className="pb-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/5">
                    {propostas.map((p) => {
                      const valor = Number(p.valor);
                      const isMenor = menor != null && valor === menor;
                      const isVencedora = cotacao.proposta_vencedora_id === p.id;
                      const temItens = p.itens.length > 0;
                      const aberta = expandida === p.id;
                      return (
                        <Fragment key={p.id}>
                          <tr className={isVencedora ? "bg-positive/5" : undefined}>
                            <td className="py-2 pr-2">
                              <span className="inline-flex items-center gap-1.5 text-ink">
                                {isVencedora && <Trophy className="h-3.5 w-3.5 text-positive-strong" />}
                                {temItens && (
                                  <button
                                    type="button"
                                    className="inline-flex text-muted-foreground hover:text-ink"
                                    aria-expanded={aberta}
                                    onClick={() => setExpandida(aberta ? null : p.id)}
                                    title={aberta ? "Ocultar itens" : `Ver ${p.itens.length} itens`}
                                  >
                                    {aberta ? (
                                      <ChevronDown className="h-3.5 w-3.5" />
                                    ) : (
                                      <ChevronRight className="h-3.5 w-3.5" />
                                    )}
                                  </button>
                                )}
                                {nomeFornecedorProposta(p)}
                              </span>
                              {temItens && (
                                <span className="ml-1.5 text-xs text-muted-foreground">
                                  {p.itens.length} {p.itens.length === 1 ? "item" : "itens"}
                                </span>
                              )}
                              {!temItens && (p.quantidade != null || p.unidade) && (
                                <span className="ml-1.5 text-xs text-muted-foreground">
                                  {[p.quantidade, p.unidade].filter((x) => x != null && x !== "").join(" ")}
                                </span>
                              )}
                              {p.origem === "link" && (
                                <Badge variant="outline" className="ml-1.5 text-xs font-normal">
                                  Preenchido pelo fornecedor
                                </Badge>
                              )}
                              <LinkOrcamento href={p.link_orcamento} />
                            </td>
                            <td className="py-2 text-right">
                              <span className={isMenor ? "font-semibold text-positive-strong" : "text-ink"}>
                                {formatCurrency(valor)}
                              </span>
                              {isMenor && propostas.length > 1 && (
                                <Badge
                                  variant="outline"
                                  className="ml-1.5 border-transparent bg-positive/10 text-positive-strong"
                                >
                                  menor
                                </Badge>
                              )}
                              {p.quantidade != null && Number(p.quantidade) > 0 && (
                                <div className="text-xs text-muted-foreground tabular-nums">
                                  {formatCurrency(valor / Number(p.quantidade))}/{p.unidade || "un"}
                                </div>
                              )}
                              {p.desconto_pct != null && Number(p.desconto_pct) > 0 && (
                                <div className="text-xs text-muted-foreground">
                                  com {Number(p.desconto_pct)}% de desconto
                                </div>
                              )}
                              {p.valor_parcelado != null && Number(p.valor_parcelado) !== valor && (
                                <div className="text-xs text-muted-foreground tabular-nums">
                                  parc. {formatCurrency(Number(p.valor_parcelado))}
                                </div>
                              )}
                            </td>
                            <td className="py-2 text-right text-muted-foreground">
                              {p.prazo_entrega_dias != null ? `${p.prazo_entrega_dias} d` : "—"}
                            </td>
                            <td className="py-2 pl-4 text-muted-foreground">{p.condicao_pagamento || "—"}</td>
                            <td className="py-2">
                              <div className="flex justify-end gap-0.5">
                                {editavel && (
                                  <Button
                                    variant="ghost"
                                    size="xs"
                                    aria-expanded={decisao === p.id}
                                    onClick={() => setDecisao(decisao === p.id ? null : p.id)}
                                  >
                                    Escolher
                                  </Button>
                                )}
                                {canEdit && isVencedora && (
                                  <AvaliarFornecedor
                                    propostaId={p.id}
                                    fornecedorId={p.fornecedor_id}
                                    fornecedorNome={nomeFornecedorProposta(p)}
                                  />
                                )}
                                {canEdit && !decidida && (
                                  <RowActions
                                    label={nomeFornecedorProposta(p)}
                                    actions={[
                                      {
                                        label: "Editar proposta",
                                        icon: Pencil,
                                        onClick: () => setPropostaForm({ proposta: p }),
                                      },
                                      {
                                        label: "Remover proposta",
                                        icon: Trash2,
                                        onClick: () => setConfirmDel(p),
                                        destructive: true,
                                      },
                                    ]}
                                  />
                                )}
                              </div>
                            </td>
                          </tr>
                          {decisao === p.id && (
                            <tr>
                              <td colSpan={5} className="pb-3">
                                <DecisaoCotacao
                                  obraId={obraId}
                                  cotacao={cotacao}
                                  proposta={p}
                                  onCancelar={() => setDecisao(null)}
                                  onDone={() => setDecisao(null)}
                                />
                              </td>
                            </tr>
                          )}
                          {aberta && (
                            <tr>
                              <td colSpan={5} className="pb-3">
                                <div className="overflow-x-auto rounded-md bg-muted/40 p-2">
                                  <table className="w-full text-xs">
                                    <thead>
                                      <tr className="text-left text-muted-foreground">
                                        <th className="pb-1 font-normal">Item</th>
                                        <th className="pb-1 text-right font-normal">Qtd</th>
                                        <th className="pb-1 text-right font-normal">Unit.</th>
                                        <th className="pb-1 text-right font-normal">Total</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {p.itens.map((it) => (
                                        <tr key={it.id}>
                                          <td className="py-0.5 pr-2 text-ink">{it.descricao}</td>
                                          <td className="py-0.5 text-right text-muted-foreground">
                                            {it.quantidade != null
                                              ? `${it.quantidade}${it.unidade ? ` ${it.unidade}` : ""}`
                                              : "—"}
                                          </td>
                                          <td className="py-0.5 text-right text-muted-foreground">
                                            {it.preco_unitario != null
                                              ? formatCurrency(Number(it.preco_unitario))
                                              : "—"}
                                          </td>
                                          <td className="py-0.5 text-right text-ink">
                                            {formatCurrency(Number(it.valor_total))}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {decidida && canEdit && (
              <p className="text-xs text-muted-foreground">
                Cotação decidida.{" "}
                <button type="button" className="underline" onClick={() => reabrir.mutate(cotacao.id)}>
                  Reabrir para comparar de novo
                </button>
              </p>
            )}
          </div>
        )}
      </AnalisarOrcamento>

      <ConfirmDialog
        open={!!confirmDel}
        onOpenChange={(v) => !v && setConfirmDel(null)}
        onConfirm={async () => {
          if (!confirmDel) return;
          await del.mutateAsync(confirmDel.id);
          setConfirmDel(null);
        }}
        title="Remover proposta?"
        itemName={confirmDel ? nomeFornecedorProposta(confirmDel) : undefined}
        description="A proposta sai da comparação."
        variant="destructive"
        confirmText="Remover"
        loading={del.isPending}
      />
    </section>
  );
}
