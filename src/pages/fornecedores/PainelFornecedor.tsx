import { ArrowRight, Pencil, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/EmptyState";
import { KPICard } from "@/components/KPICard";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { useFornecedorDetalhe } from "@/hooks/useFornecedorDetalhe";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { formatarNota } from "@/lib/cotacaoConvite";
import { formatDate } from "@/lib/format";
import type { StatusProposta } from "@/lib/fornecedorInsights";
import { formatCNPJ, formatPhone } from "@/lib/maskUtils";
import { rotuloAtraso, type ResumoEntregas } from "./entregas";
import type { LinhaFornecedor } from "./exportarFornecedores";
import type { ResumoCompras } from "./useResumoFornecedores";

/** O painel é consulta rápida: o histórico inteiro fica na ficha. */
const RECENTES = 5;

const ROTULO_COTACAO: Record<StatusProposta, string> = {
  venceu: "Venceu",
  aberta: "Em aberto",
  perdeu: "Não venceu",
};

interface PainelFornecedorProps {
  fornecedor: LinhaFornecedor & { id: string };
  ano: number;
  compras: ResumoCompras | undefined;
  entregas: ResumoEntregas | undefined;
  onFechar: () => void;
  /** Ausente para quem não pode editar. */
  onEditar?: () => void;
  onAbrirFicha: () => void;
}

/** Consulta de um fornecedor sem sair da lista: contato, números do ano e o que aconteceu por último. */
export function PainelFornecedor({
  fornecedor,
  ano,
  compras,
  entregas,
  onFechar,
  onEditar,
  onAbrirFicha,
}: PainelFornecedorProps) {
  const dinheiro = useMoneyMask();
  const { data, isPending, isError, refetch } = useFornecedorDetalhe(fornecedor.id);
  const contato = [
    fornecedor.cnpj && formatCNPJ(fornecedor.cnpj),
    fornecedor.contato,
    fornecedor.telefone && formatPhone(fornecedor.telefone),
    fornecedor.email,
  ].filter(Boolean);
  const atrasadas = entregas?.atrasadas ?? 0;
  const nota = compras?.nota ?? null;

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent forma="painel" className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{fornecedor.nome}</DialogTitle>
          <DialogDescription>{contato.join(" · ") || "Sem contato cadastrado"}</DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-1.5">
            {fornecedor.categorias.length ? (
              fornecedor.categorias.map((categoria) => (
                <Badge key={categoria} variant="secondary" className="font-medium">
                  {categoria}
                </Badge>
              ))
            ) : (
              <Badge variant="warning" className="font-medium">
                Sem categoria
              </Badge>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <KPICard
              density="compact"
              className="col-span-2 sm:col-span-1"
              label={`Comprado em ${ano}`}
              value={dinheiro(compras?.comprado ?? 0)}
              subtitle={
                compras?.obras ? `${compras.obras} ${compras.obras === 1 ? "obra" : "obras"}` : "Nenhuma compra"
              }
            />
            <KPICard
              density="compact"
              label="Entrega"
              value={entregas?.atrasoMedio == null ? "—" : rotuloAtraso(entregas.atrasoMedio).texto}
              subtitle={
                atrasadas > 0
                  ? `${atrasadas} em atraso`
                  : entregas?.entregues
                    ? `${entregas.entregues} ${entregas.entregues === 1 ? "entrega" : "entregas"}`
                    : "Sem entrega"
              }
              subtitleTone={atrasadas > 0 ? "danger" : "muted"}
            />
            <KPICard
              density="compact"
              label="Nota da equipe"
              value={nota === null ? "—" : formatarNota(nota)}
              icon={nota === null ? undefined : Star}
              subtitle={nota === null ? "Sem avaliação" : "de 5"}
            />
          </div>

          {isPending ? (
            <Esqueleto linhas={4} label="Carregando o histórico" />
          ) : isError ? (
            <EmptyState
              title="Não foi possível carregar o histórico"
              description="Tente de novo em instantes."
              action={{ label: "Tentar de novo", variant: "outline", onClick: () => void refetch() }}
            />
          ) : data.cotacoes.length + data.compras.length === 0 ? (
            <EmptyState
              title="Nenhuma cotação ou compra"
              description="O que for cotado ou comprado deste fornecedor nas obras aparece aqui."
            />
          ) : (
            <>
              {data.compras.length > 0 && (
                <Historico titulo="Últimas compras" total={data.compras.length}>
                  {data.compras.slice(0, RECENTES).map((c) => (
                    <Item
                      key={c.lancamentoId}
                      titulo={c.descricao}
                      apoio={`${formatDate(c.data)} · ${c.obraNome}`}
                      valor={dinheiro(c.valor)}
                    />
                  ))}
                </Historico>
              )}
              {data.cotacoes.length > 0 && (
                <Historico titulo="Cotações" total={data.cotacoes.length}>
                  {data.cotacoes.slice(0, RECENTES).map((c) => (
                    <Item
                      key={c.propostaId}
                      titulo={c.descricao}
                      apoio={`${ROTULO_COTACAO[c.status]} · ${c.obraNome}`}
                      valor={dinheiro(c.valor)}
                    />
                  ))}
                </Historico>
              )}
            </>
          )}

          <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
            {onEditar && (
              <Button variant="outline" onClick={onEditar}>
                <Pencil className="h-4 w-4" aria-hidden /> Editar
              </Button>
            )}
            <Button variant="brand" onClick={onAbrirFicha}>
              Abrir ficha completa <ArrowRight className="h-4 w-4" aria-hidden />
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Historico({ titulo, total, children }: { titulo: string; total: number; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-1 flex items-baseline justify-between text-sm font-medium">
        {titulo}
        <span className="text-xs font-normal tabular-nums text-muted-foreground">
          {total > RECENTES ? `${RECENTES} de ${total}` : total}
        </span>
      </h3>
      <ul className="divide-y">{children}</ul>
    </section>
  );
}

function Item({ titulo, apoio, valor }: { titulo: string; apoio: string; valor: string }) {
  return (
    <li className="flex items-start justify-between gap-3 py-2.5 text-sm">
      <span className="min-w-0">
        <span className="block break-words">{titulo}</span>
        <span className="block text-xs text-muted-foreground">{apoio}</span>
      </span>
      <span className="shrink-0 tabular-nums">{valor}</span>
    </li>
  );
}
