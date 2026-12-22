import { Link } from "react-router-dom";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { Button } from "@/components/ui/button";
import { useAgentePendencias } from "@/hooks/useAgentePendencias";
import { usePendenciasAgentes } from "@/hooks/useEscopos";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { agrupar, ehPronta, num } from "@/lib/pendencias";
import { Bloco, LISTA, Nada } from "./Bloco";

const LIMITE = 6;
const FILA = "/agentes?aba=pendencias";

type Decisao = { id: string; titulo: string; detalhe: string | null; valor: number | null; acao: string; para: string };

/** O que espera uma pessoa: primeiro o que já está preparado, depois o que é urgente. */
export function Decisoes() {
  const dinheiro = useMoneyMask();
  const pendencias = useAgentePendencias();
  const aditivos = usePendenciasAgentes();
  const grupos = agrupar(pendencias.data ?? []);

  const lista: Decisao[] = [
    ...(aditivos.data ?? []).map((a) => ({
      id: a.id,
      titulo: `Aditivo preparado para ${a.projeto_nome}`,
      detalhe: "Só vira receita com a sua aprovação e o aceite do cliente",
      valor: null,
      acao: "Revisar",
      para: FILA,
    })),
    ...[...grupos.prontas, ...grupos.urgentes].map((p) => ({
      id: p.id,
      titulo: p.titulo,
      detalhe: p.detalhe,
      valor: num(p.dados.valor),
      acao: ehPronta(p) ? "Revisar" : "Abrir",
      para: ehPronta(p) ? FILA : (p.link ?? FILA),
    })),
  ];

  return (
    <Bloco
      titulo="Pede sua decisão"
      contagem={lista.length}
      ver={lista.length > LIMITE ? { rotulo: `Ver as ${lista.length}`, para: FILA } : undefined}
    >
      {pendencias.isPending || aditivos.isPending ? (
        <div className="px-4 pb-4">
          <Esqueleto forma="lista" linhas={3} label="Buscando o que pede sua decisão" />
        </div>
      ) : pendencias.isError || aditivos.isError ? (
        <div className="flex flex-wrap items-center gap-3 px-4 pb-4 pt-1 text-sm text-ink-soft">
          Não foi possível buscar as pendências.
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void pendencias.refetch();
              void aditivos.refetch();
            }}
          >
            Tentar de novo
          </Button>
        </div>
      ) : lista.length === 0 ? (
        <Nada>Nada esperando você agora.</Nada>
      ) : (
        <ul className={LISTA}>
          {lista.slice(0, LIMITE).map((d) => (
            <li key={d.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm text-foreground">{d.titulo}</p>
                {d.detalhe && <p className="mt-0.5 text-xs text-muted-foreground">{d.detalhe}</p>}
                {d.valor !== null && (
                  <p className="mt-0.5 text-xs tabular-nums text-foreground sm:hidden">{dinheiro(d.valor)}</p>
                )}
              </div>
              {d.valor !== null && (
                <span className="shrink-0 text-sm tabular-nums text-foreground max-sm:hidden">{dinheiro(d.valor)}</span>
              )}
              <Button variant="outline" size="sm" asChild>
                <Link to={d.para} aria-label={`${d.acao}: ${d.titulo}`}>
                  {d.acao}
                </Link>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Bloco>
  );
}
