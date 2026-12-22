import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Banknote, FileText, FolderOpen, Globe, HardHat, Landmark, MapPin, Plus, Users, Eye } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { IconeCaixa, Indicador, LINHA, Parcela, Secao } from "./Secao";
import { ContatosCliente } from "./ContatosCliente";
import { usePermissions } from "@/hooks/usePermissions";
import { linkDoPortal } from "@/hooks/useAcessoPortal";
import { CopiarButton } from "@/components/CopiarButton";
import { Progress } from "@/components/ui/progress";
import { BusyMark } from "@/components/motion/BusyMark";
import { useVerComoCliente } from "@/components/portal/useVerComoCliente";
import { AcessoPortalDialog } from "@/components/portal/AcessoPortalDialog";
import { PROJECT_STATUS_CONFIG } from "@/constants";
import { PROPOSTA_STATUS_CONFIG } from "@/hooks/usePropostas";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import type { Cliente } from "@/hooks/useClientes";
import { formatDate } from "@/lib/format";
import { formatDocument } from "@/lib/maskUtils";
import { cn } from "@/lib/utils";
import { useClienteDetalhe, type ProjetoResumo, type PropostaResumo } from "@/pages/clientes/hooks/useClienteDetalhe";
import { useClienteRelacao } from "@/pages/clientes/hooks/useClienteRelacao";

const TIPO_NF_LABELS: Record<string, string> = {
  servico: "Serviço",
  produto: "Produto",
  misto: "Misto",
};

const PROPOSTA_ABERTA = new Set(["rascunho", "enviada"]);

const haQuanto = (iso: string) => formatDistanceToNow(new Date(iso), { addSuffix: true, locale: ptBR });

interface Props {
  cliente: Cliente;
  podeGerirPortal: boolean;
  projetos: ProjetoResumo[];
  propostas: PropostaResumo[];
}

/** Página única do cliente: o que importa na relação primeiro, cadastro depois. */
export function ClienteVisaoGeral({ cliente, podeGerirPortal, projetos, propostas }: Props) {
  const navigate = useNavigate();
  const { can } = usePermissions();
  const verComoCliente = useVerComoCliente();
  const formatMoney = useMoneyMask();
  const [confirmPortalOpen, setConfirmPortalOpen] = useState(false);
  const { portalStatus, isLoadingPortal } = useClienteDetalhe(cliente.id);
  const emailsPortal = portalStatus?.emails ?? (portalStatus?.email ? [portalStatus.email] : []);

  const projetoIds = projetos.map((p) => p.id).filter((id): id is string => !!id);
  const { data: relacao } = useClienteRelacao(cliente.id, projetoIds);
  const obras = relacao?.obras ?? [];
  const recebiveis = relacao?.recebiveis ?? [];

  const aReceber = recebiveis.filter((r) => !r.recebido);
  const totalAReceber = aReceber.reduce((soma, r) => soma + r.valor, 0);
  const proximos = aReceber.filter((r) => r.vencimento).slice(0, 4);
  const recebidoNoAno = recebiveis
    .filter((r) => r.recebido && r.recebidoEm?.startsWith(String(new Date().getFullYear())))
    .reduce((soma, r) => soma + r.valor, 0);

  const propostasAbertas = propostas.filter((p) => PROPOSTA_ABERTA.has(p.status));
  const totalPropostasAbertas = propostasAbertas.reduce((soma, p) => soma + Number(p.valor_proposto ?? 0), 0);

  const emAndamento = projetos.filter((p) => p.status !== "Concluído").length;
  const atrasados = projetos.filter(
    (p) => p.status !== "Concluído" && p.data_previsao && new Date(p.data_previsao) < new Date()
  ).length;

  const historico = (() => {
    const eventos: { em: string; texto: string; tipo: "portal" | "proposta" | "recebido" }[] = [];
    if (relacao?.ultimoAcessoPortal)
      eventos.push({ em: relacao.ultimoAcessoPortal, texto: "Abriu o portal do cliente", tipo: "portal" });
    for (const p of propostas) {
      const em = p.created_at;
      if (em) eventos.push({ em, texto: `Proposta "${p.titulo}" criada`, tipo: "proposta" });
    }
    for (const r of recebiveis) {
      if (r.recebido && r.recebidoEm)
        eventos.push({
          em: r.recebidoEm,
          texto: `Recebido ${formatMoney(r.valor, { decimals: 0 })}${r.descricao ? ` (${r.descricao})` : ""}`,
          tipo: "recebido",
        });
    }
    return eventos.sort((a, b) => (a.em < b.em ? 1 : -1)).slice(0, 6);
  })();

  return (
    <div className="space-y-4">
      {/* Indicadores */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Indicador
          titulo="A receber"
          valor={formatMoney(totalAReceber, { decimals: 0 })}
          detalhe={
            aReceber.length > 0
              ? `${aReceber.length} ${aReceber.length === 1 ? "lançamento" : "lançamentos"}`
              : "Nada em aberto"
          }
        />
        <Indicador
          titulo="Em andamento"
          valor={`${emAndamento} ${emAndamento === 1 ? "projeto" : "projetos"}`}
          detalhe={`${obras.length} ${obras.length === 1 ? "obra" : "obras"}${atrasados > 0 ? ` · ${atrasados} atrasado${atrasados === 1 ? "" : "s"}` : ""}`}
        />
        <Indicador
          titulo="Propostas abertas"
          valor={propostasAbertas.length}
          detalhe={propostasAbertas.length > 0 ? formatMoney(totalPropostasAbertas) : "Nenhuma proposta aberta"}
        />
        <Indicador
          titulo="Portal"
          valor={portalStatus?.exists ? "Ativo" : "Sem portal"}
          detalhe={relacao?.ultimoAcessoPortal ? `Último acesso ${haQuanto(relacao.ultimoAcessoPortal)}` : undefined}
        />
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <Secao titulo="Projetos e obras">
            {projetos.length === 0 && obras.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum projeto ou obra para este cliente ainda.</p>
            ) : (
              <ul className="space-y-0.5">
                {projetos.map((p) => {
                  const config = PROJECT_STATUS_CONFIG[p.status as keyof typeof PROJECT_STATUS_CONFIG];
                  const progresso =
                    p.total_disciplinas > 0 ? Math.round((p.disciplinas_concluidas / p.total_disciplinas) * 100) : 0;
                  return (
                    <li key={p.id}>
                      <Link to={`/projetos/${p.id}`} className={LINHA}>
                        <IconeCaixa>
                          <FolderOpen className="h-4 w-4" />
                        </IconeCaixa>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{p.nome}</p>
                          <p className="text-xs text-muted-foreground">
                            Projeto{p.data_previsao ? ` · entrega ${formatDate(p.data_previsao)}` : ""}
                          </p>
                        </div>
                        {p.total_disciplinas > 0 && (
                          <div className="hidden w-28 items-center gap-2 sm:flex">
                            <Progress value={progresso} className="h-1.5" />
                            <span className="text-xs tabular-nums text-muted-foreground">{progresso}%</span>
                          </div>
                        )}
                        {config && <Badge className={cn("shrink-0 text-xs", config.color)}>{config.label}</Badge>}
                      </Link>
                    </li>
                  );
                })}
                {obras.map((o) => (
                  <li key={o.id}>
                    <Link to={`/obras/${o.id}`} className={LINHA}>
                      <IconeCaixa>
                        <HardHat className="h-4 w-4" />
                      </IconeCaixa>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{o.nome}</p>
                        <p className="text-xs text-muted-foreground">Obra</p>
                      </div>
                      <Badge variant="neutral" className="shrink-0 text-xs">
                        {o.status}
                      </Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Secao>

          <Secao
            titulo="Propostas"
            acao={
              can("propostas", "create") && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label="Nova proposta"
                  onClick={() => navigate("/gestao/propostas")}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              )
            }
          >
            {propostas.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhuma proposta para este cliente.</p>
            ) : (
              <ul className="space-y-0.5">
                {propostas.slice(0, 5).map((p) => {
                  const config = PROPOSTA_STATUS_CONFIG[p.status];
                  return (
                    <li key={p.id}>
                      <button type="button" className={LINHA} onClick={() => navigate("/gestao/propostas")}>
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">{p.titulo}</span>
                        <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
                          {p.valor_proposto != null ? formatMoney(p.valor_proposto, { decimals: 0 }) : "Sem valor"}
                        </span>
                        {config && <Badge className={cn("shrink-0 text-xs", config.color)}>{config.label}</Badge>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Secao>

          <Secao
            titulo="Financeiro"
            acao={
              <div className="flex items-center gap-1">
                {recebidoNoAno > 0 && (
                  <span className="hidden text-xs text-muted-foreground sm:inline">
                    recebido no ano {formatMoney(recebidoNoAno, { decimals: 0 })}
                  </span>
                )}
                {can("financeiro", "create") && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    aria-label="Lançar no financeiro"
                    onClick={() => navigate("/financeiro?new=1")}
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                )}
              </div>
            }
          >
            {proximos.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nada a receber por enquanto.</p>
            ) : (
              <ul className="space-y-0.5">
                {proximos.map((r) => (
                  <li key={r.id}>
                    <button type="button" className={LINHA} onClick={() => navigate(r.link)}>
                      <span className="flex min-w-0 flex-1 items-center gap-2 text-sm">
                        <span className="truncate">{r.descricao ?? "Recebimento"}</span>
                        <Parcela valor={r.parcela} />
                      </span>
                      <span className="shrink-0 text-sm tabular-nums">{formatMoney(r.valor, { decimals: 0 })}</span>
                      <span className="hidden w-24 shrink-0 text-right text-xs text-muted-foreground sm:block">
                        vence {formatDate(r.vencimento).slice(0, 5)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Secao>
        </div>

        <div className="min-w-0 space-y-4">
          {/* Portal do Cliente */}
          {podeGerirPortal && (
            <Secao
              titulo="Portal do cliente"
              acao={
                !isLoadingPortal && (
                  <Badge variant={portalStatus?.exists ? "success" : "neutral"} className="text-xs">
                    {portalStatus?.exists ? "Ativo" : "Sem acesso"}
                  </Badge>
                )
              }
            >
              {isLoadingPortal ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <BusyMark className="h-4 w-4" /> Verificando...
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-muted-foreground">
                    {portalStatus?.exists
                      ? `${emailsPortal.length === 1 ? "1 pessoa" : `${emailsPortal.length} pessoas`} com acesso${
                          relacao?.ultimoAcessoPortal ? ` · último ${haQuanto(relacao.ultimoAcessoPortal)}` : ""
                        }`
                      : "O cliente ainda não tem acesso."}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {portalStatus?.exists ? (
                      <>
                        <CopiarButton texto={linkDoPortal()} rotulo="Copiar link" />
                        <Button
                          size="sm"
                          variant="ghost"

                          aria-label="Gerenciar acessos"
                          onClick={() => setConfirmPortalOpen(true)}
                        >
                          <Users className="mr-1.5 h-3.5 w-3.5" />
                          Acessos
                        </Button>
                      </>
                    ) : (
                      <Button
                        size="sm"
                        variant="brand"

                        onClick={() => setConfirmPortalOpen(true)}
                      >
                        <Globe className="mr-1.5 h-3.5 w-3.5" />
                        Criar acesso ao portal
                      </Button>
                    )}
                    {verComoCliente.pode && (
                      <Button
                        size="sm"
                        variant="ghost"
                        loading={verComoCliente.abrindo}
                        onClick={() => void verComoCliente.abrir(cliente.id)}
                      >
                        <Eye className="mr-1.5 h-3.5 w-3.5" />
                        Ver como o cliente
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </Secao>
          )}

          <ContatosCliente cliente={cliente} podeEditar={can("clientes", "edit")} />

          <Secao titulo="Dados do cadastro">
            <dl className="grid grid-cols-2 gap-3">
              <div>
                <dt className="text-xs text-muted-foreground">CPF / CNPJ</dt>
                <dd className="text-sm font-medium">{formatDocument(cliente.cpf_cnpj)}</dd>
              </div>
              {cliente.origem && (
                <div>
                  <dt className="text-xs text-muted-foreground">Origem</dt>
                  <dd className="text-sm font-medium">{cliente.origem}</dd>
                </div>
              )}
              {cliente.endereco && (
                <div className="col-span-2">
                  <dt className="text-xs text-muted-foreground">Endereço</dt>
                  <dd className="flex items-start gap-1.5 text-sm font-medium">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
                    {cliente.endereco}
                  </dd>
                </div>
              )}
              {cliente.tipo_nf && (
                <div>
                  <dt className="text-xs text-muted-foreground">Tipo NF</dt>
                  <dd className="text-sm font-medium capitalize">
                    {TIPO_NF_LABELS[cliente.tipo_nf.toLowerCase()] ?? cliente.tipo_nf}
                  </dd>
                </div>
              )}
            </dl>
          </Secao>

          {cliente.contas_bancarias && cliente.contas_bancarias.length > 0 && (
            <Secao titulo="Contas bancárias">
              <div className="space-y-2">
                {cliente.contas_bancarias.map((conta, i) => (
                  <div
                    key={i}
                    className={cn(
                      "flex items-center gap-3 rounded-lg border px-3 py-2 text-sm",
                      conta.is_primary && "border-brand/40 bg-brand/5"
                    )}
                  >
                    <Landmark
                      className={cn("h-4 w-4 shrink-0", conta.is_primary ? "text-ink" : "text-muted-foreground")}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-medium">{conta.banco}</span>
                        {conta.is_primary && (
                          <span className="rounded bg-brand px-1.5 py-0.5 text-xs text-ink">Principal</span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Ag. {conta.agencia} · Cc. {conta.conta} · <span className="capitalize">{conta.tipo}</span>
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </Secao>
          )}

          <Secao titulo="Histórico">
            {historico.length === 0 ? (
              <p className="text-sm text-muted-foreground">Ainda não há movimento com este cliente.</p>
            ) : (
              <ul className="space-y-3">
                {historico.map((e, i) => {
                  const Icone = e.tipo === "portal" ? Globe : e.tipo === "proposta" ? FileText : Banknote;
                  return (
                    <li key={i} className="flex items-start gap-3">
                      <IconeCaixa>
                        <Icone className="h-4 w-4" />
                      </IconeCaixa>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm">{e.texto}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatDate(e.em).slice(0, 5)} · {haQuanto(e.em)}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Secao>
        </div>
      </div>

      <AcessoPortalDialog
        open={confirmPortalOpen}
        onOpenChange={setConfirmPortalOpen}
        clienteId={cliente.id}
        clienteNome={`${cliente.nome}${cliente.sobrenome ? ` ${cliente.sobrenome}` : ""}`}
        clienteEmail={cliente.email}
        empresaId={cliente.empresa_id}
      />
    </div>
  );
}
