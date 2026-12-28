import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, HardHat, Smartphone, Wallet } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { Card } from "@/components/ui/card";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import type { Maquininha } from "@/lib/maquininha";
import { cn } from "@/lib/utils";
import type { CaixaDaObra } from "../hooks/useCaixaDasObras";
import type { ContaItem } from "../hooks/useContasCartoes";

const LINHA =
  "flex w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

function Marca({ children, cor }: { children: ReactNode; cor?: string | null }) {
  return (
    <span
      className={cn(
        "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-semibold",
        cor ? "text-white" : "bg-muted text-ink-soft"
      )}
      style={cor ? { backgroundColor: cor } : undefined}
      aria-hidden
    >
      {children}
    </span>
  );
}

function Texto({ titulo, detalhe }: { titulo: string; detalhe?: string | null }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block truncate text-sm font-medium text-ink">{titulo}</span>
      {detalhe && <span className="block truncate text-xs text-ink-muted">{detalhe}</span>}
    </span>
  );
}

function Secao({
  titulo,
  nota,
  acao,
  children,
}: {
  titulo: string;
  nota?: string;
  acao?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-label={titulo} className="border-t">
      <div className="flex items-center justify-between gap-3 px-5 pb-1 pt-4">
        <div>
          <h3 className="text-sm font-semibold text-ink">{titulo}</h3>
          {nota && <p className="text-xs text-ink-muted">{nota}</p>}
        </div>
        {acao}
      </div>
      {children}
    </section>
  );
}

interface CarteiraContasProps {
  contas: ContaItem[];
  obras: CaixaDaObra[];
  /** A consulta das obras falhou: avisar em vez de sumir com elas. */
  obrasComErro: boolean;
  maquininhas: Maquininha[];
  adicionarConta: ReactNode;
  /** Sem ele (só leitura) e sem maquininha, a seção não aparece. */
  adicionarMaquininha: ReactNode;
  onConta: (id: string) => void;
  onMaquininha: (id: string) => void;
}

/** Contas do escritório, caixa de cada obra e maquininhas numa lista só. */
export function CarteiraContas({
  contas,
  obras,
  obrasComErro,
  maquininhas,
  adicionarConta,
  adicionarMaquininha,
  onConta,
  onMaquininha,
}: CarteiraContasProps) {
  const formatCurrency = useMoneyMask();
  const saldoTotal = contas.reduce((acc, c) => acc + (c.saldo_atual || 0), 0);

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold text-ink">Contas</h2>
          <p className="text-xs text-ink-muted">
            Saldo total <span className="tabular-nums">{formatCurrency(saldoTotal)}</span>
          </p>
        </div>
        {adicionarConta}
      </div>
      {contas.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title="Nenhuma conta cadastrada"
          description="Cadastre uma conta para começar a organizar saldos e cartões."
          className="border-t px-5 py-8"
        />
      ) : (
        <ul className="divide-y border-t">
          {contas.map((conta) => (
            <li key={conta.id}>
              <button type="button" onClick={() => onConta(conta.id)} className={LINHA}>
                <Marca cor={conta.cor}>
                  {conta.banco?.slice(0, 2).toUpperCase() || <Wallet className="h-4 w-4" />}
                </Marca>
                <Texto
                  titulo={conta.nome}
                  detalhe={[conta.banco !== conta.nome && conta.banco, conta.chave_pix && `Pix: ${conta.chave_pix}`]
                    .filter(Boolean)
                    .join(" · ")}
                />
                <span
                  className={cn(
                    "shrink-0 text-sm font-semibold tabular-nums",
                    conta.saldo_atual < 0 ? "text-negative-strong" : "text-ink"
                  )}
                >
                  {formatCurrency(conta.saldo_atual)}
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      {(obras.length > 0 || obrasComErro) && (
        <Secao titulo="Caixa das obras" nota="Dinheiro do cliente, fora do saldo total">
          {obrasComErro ? (
            <p className="px-5 pb-4 pt-2 text-sm text-ink-muted">
              Não foi possível carregar o caixa das obras. Recarregue a página.
            </p>
          ) : (
            <ul className="divide-y">
              {obras.map((obra) => (
                <li key={obra.id}>
                  <Link to={`/obras/${obra.id}?tab=conta`} className={LINHA}>
                    <Marca>
                      <HardHat className="h-4 w-4" />
                    </Marca>
                    <Texto
                      titulo={obra.nome}
                      detalhe={obra.saldo < 0 ? "Gasto acima do que o cliente aportou" : null}
                    />
                    <span
                      className={cn(
                        "shrink-0 text-sm font-semibold tabular-nums",
                        obra.saldo < 0 ? "text-negative-strong" : "text-ink"
                      )}
                    >
                      {formatCurrency(obra.saldo)}
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Secao>
      )}

      {(maquininhas.length > 0 || adicionarMaquininha) && (
        <Secao titulo="Maquininhas" acao={adicionarMaquininha}>
          {maquininhas.length === 0 ? (
            <p className="px-5 pb-4 pt-1 text-xs text-ink-muted">
              Cadastre a sua para saber quanto sobra de cada venda no cartão.
            </p>
          ) : (
            <ul className="divide-y">
              {maquininhas.map((m) => (
                <li key={m.id}>
                  <button type="button" onClick={() => onMaquininha(m.id)} className={LINHA} aria-label={m.nome}>
                    <Marca>
                      <Smartphone className="h-4 w-4" />
                    </Marca>
                    <Texto titulo={m.nome} detalhe={contas.find((c) => c.id === m.conta_id)?.nome} />
                    <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Secao>
      )}
    </Card>
  );
}
