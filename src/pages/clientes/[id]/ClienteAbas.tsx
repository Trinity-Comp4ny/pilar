import { Link } from "react-router-dom";
import { FolderOpen, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/StatusBadge";
import { EntregasContent } from "@/components/portal/PortalEntregas";
import { PROJECT_STATUS_CONFIG } from "@/constants";
import { PROPOSTA_STATUS_CONFIG } from "@/hooks/usePropostas";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { formatDate, formatDateDisplay } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ProjetoResumo, PropostaResumo } from "@/pages/clientes/hooks/useClienteDetalhe";
import type { RecebivelResumo } from "@/pages/clientes/hooks/useClienteRelacao";
import { IconeCaixa, Indicador, LINHA, Parcela, Secao } from "./Secao";

const BotaoMais = ({ rotulo, onClick }: { rotulo: string; onClick: () => void }) => (
  <Button
    type="button"
    variant="ghost"
    size="icon"
    className="h-8 w-8 rounded-full"
    aria-label={rotulo}
    onClick={onClick}
  >
    <Plus className="h-4 w-4" />
  </Button>
);

const Vazio = ({ texto }: { texto: string }) => <p className="py-2 text-sm text-muted-foreground">{texto}</p>;

const Carregando = () => (
  <div className="space-y-3">
    <Skeleton className="h-10 w-full" />
    <Skeleton className="h-10 w-full" />
  </div>
);

function StatusProjeto({ status }: { status: string }) {
  const config = PROJECT_STATUS_CONFIG[status as keyof typeof PROJECT_STATUS_CONFIG];
  return config ? <Badge className={cn("shrink-0 text-xs", config.color)}>{config.label}</Badge> : null;
}

/** Aba Projetos: uma lista limpa, no mesmo desenho da visão geral. */
export function AbaProjetos({
  projetos,
  carregando,
  onNovo,
}: {
  projetos: ProjetoResumo[];
  carregando: boolean;
  onNovo?: () => void;
}) {
  const dinheiro = useMoneyMask();
  const emAndamento = projetos.filter((p) => p.status !== "Concluído").length;
  const contratado = projetos.reduce((soma, p) => soma + Number(p.valor_contrato ?? 0), 0);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Indicador titulo="Em andamento" valor={emAndamento} detalhe={`${projetos.length} no total`} />
        <Indicador titulo="Contratado" valor={dinheiro(contratado, { decimals: 0 })} detalhe="soma dos contratos" />
      </div>
      <Secao titulo="Projetos" acao={onNovo && <BotaoMais rotulo="Novo projeto" onClick={onNovo} />}>
        {carregando ? (
          <Carregando />
        ) : projetos.length === 0 ? (
          <Vazio texto="Nenhum projeto vinculado a este cliente." />
        ) : (
          <ul className="space-y-0.5">
            {projetos.map((p) => {
              const pct =
                p.total_disciplinas > 0 ? Math.round((p.disciplinas_concluidas / p.total_disciplinas) * 100) : 0;
              return (
                <li key={p.id}>
                  <Link to={`/projetos/${p.id}`} className={LINHA}>
                    <IconeCaixa>
                      <FolderOpen className="h-4 w-4" />
                    </IconeCaixa>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{p.nome}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {p.valor_contrato ? dinheiro(p.valor_contrato) : "Sem valor"}
                        {" · "}
                        {p.data_previsao
                          ? `entrega ${formatDate(p.data_previsao)}`
                          : `início ${formatDate(p.data_inicio)}`}
                      </p>
                    </div>
                    {p.total_disciplinas > 0 && (
                      <div className="hidden w-28 items-center gap-2 sm:flex">
                        <Progress value={pct} className="h-1.5" aria-label="Progresso" />
                        <span className="w-8 text-right text-xs tabular-nums text-muted-foreground">{pct}%</span>
                      </div>
                    )}
                    <StatusProjeto status={p.status} />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Secao>
    </div>
  );
}

/** Aba Propostas. */
export function AbaPropostas({
  propostas,
  carregando,
  onAbrir,
  onNova,
}: {
  propostas: PropostaResumo[];
  carregando: boolean;
  onAbrir: () => void;
  onNova?: () => void;
}) {
  const dinheiro = useMoneyMask();
  const abertas = propostas.filter((p) => p.status === "rascunho" || p.status === "enviada");
  const aceitas = propostas.filter((p) => p.status === "aceita");
  const soma = (l: PropostaResumo[]) => l.reduce((s, p) => s + Number(p.valor_proposto ?? 0), 0);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Indicador
          titulo="Em aberto"
          valor={dinheiro(soma(abertas), { decimals: 0 })}
          detalhe={`${abertas.length} proposta${abertas.length === 1 ? "" : "s"}`}
        />
        <Indicador
          titulo="Aceitas"
          valor={dinheiro(soma(aceitas), { decimals: 0 })}
          detalhe={`${aceitas.length} proposta${aceitas.length === 1 ? "" : "s"}`}
        />
      </div>
      <Secao titulo="Propostas" acao={onNova && <BotaoMais rotulo="Nova proposta" onClick={onNova} />}>
        {carregando ? (
          <Carregando />
        ) : propostas.length === 0 ? (
          <Vazio texto="Nenhuma proposta vinculada a este cliente." />
        ) : (
          <ul className="space-y-0.5">
            {propostas.map((p) => {
              const config = PROPOSTA_STATUS_CONFIG[p.status];
              return (
                <li key={p.id}>
                  <button type="button" onClick={onAbrir} className={LINHA}>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{p.titulo}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {[
                          p.codigo,
                          p.validade
                            ? `validade ${formatDate(p.validade)}`
                            : p.created_at
                              ? formatDateDisplay(p.created_at)
                              : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
                      {p.valor_proposto != null ? dinheiro(p.valor_proposto, { decimals: 0 }) : "Sem valor"}
                    </span>
                    {config && <Badge className={cn("shrink-0 text-xs", config.color)}>{config.label}</Badge>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Secao>
    </div>
  );
}

/** Aba Financeiro: o que falta receber, o que já entrou e as parcelas. */
export function AbaFinanceiro({
  recebiveis,
  carregando,
  onLancar,
  onAbrir,
}: {
  recebiveis: RecebivelResumo[];
  carregando: boolean;
  onLancar?: () => void;
  onAbrir: (lancamentoId: string) => void;
}) {
  const dinheiro = useMoneyMask();
  const hoje = new Date().toISOString().slice(0, 10);
  const total = recebiveis.reduce((s, r) => s + r.valor, 0);
  const recebido = recebiveis.filter((r) => r.recebido).reduce((s, r) => s + r.valor, 0);
  const pendente = total - recebido;
  const atrasadas = recebiveis.filter((r) => !r.recebido && r.vencimento && r.vencimento < hoje).length;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Indicador
          titulo="Total das parcelas"
          valor={dinheiro(total, { decimals: 0 })}
          detalhe={`${recebiveis.length} parcelas`}
        />
        <Indicador
          titulo="Recebido"
          valor={dinheiro(recebido, { decimals: 0 })}
          detalhe={total > 0 ? `${Math.round((recebido / total) * 100)}% do total` : undefined}
        />
        <Indicador
          titulo="A receber"
          valor={dinheiro(pendente, { decimals: 0 })}
          detalhe={atrasadas > 0 ? `${atrasadas} em atraso` : undefined}
        />
      </div>
      <Secao titulo="Parcelas" acao={onLancar && <BotaoMais rotulo="Lançar no financeiro" onClick={onLancar} />}>
        {carregando ? (
          <Carregando />
        ) : recebiveis.length === 0 ? (
          <Vazio texto="Nenhuma parcela registrada." />
        ) : (
          <ul className="space-y-0.5">
            {recebiveis.map((r) => {
              const status = r.recebido ? "Pago" : r.vencimento && r.vencimento < hoje ? "Atrasado" : "Pendente";
              return (
                <li key={r.id}>
                  <button type="button" onClick={() => onAbrir(r.id)} className={LINHA}>
                    <span className="flex min-w-0 flex-1 items-center gap-2 text-sm">
                      <span className="truncate">{r.descricao}</span>
                      <Parcela valor={r.parcela} />
                    </span>
                    <span className="shrink-0 text-sm tabular-nums">{dinheiro(r.valor, { decimals: 0 })}</span>
                    <span className="hidden w-28 shrink-0 text-right text-xs text-muted-foreground sm:block">
                      {r.recebido && r.recebidoEm
                        ? `pago ${formatDate(r.recebidoEm).slice(0, 5)}`
                        : `vence ${formatDate(r.vencimento).slice(0, 5)}`}
                    </span>
                    <StatusBadge domain="financeiro" status={status} className="text-xs" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Secao>
    </div>
  );
}

/** Aba Entregas: um bloco por projeto, com o "+" para registrar entrega. */
export function AbaEntregas({
  projetos,
  carregando,
  podeEditar,
  refreshKey,
  onNova,
}: {
  projetos: ProjetoResumo[];
  carregando: boolean;
  podeEditar: boolean;
  refreshKey: Record<string, number>;
  onNova: (projetoId: string) => void;
}) {
  if (carregando) return <Carregando />;
  if (projetos.length === 0)
    return (
      <Secao titulo="Solicitações">
        <Vazio texto="Nenhum projeto para exibir solicitações." />
      </Secao>
    );
  return (
    <div className="space-y-4">
      {projetos.map((p) => (
        <Secao
          key={p.id}
          titulo={p.nome}
          acao={
            <div className="flex items-center gap-1">
              <StatusProjeto status={p.status} />
              {podeEditar && <BotaoMais rotulo={`Nova entrega em ${p.nome}`} onClick={() => onNova(p.id)} />}
            </div>
          }
        >
          <EntregasContent key={refreshKey[p.id] ?? 0} projetoId={p.id} readOnly />
        </Secao>
      ))}
    </div>
  );
}
