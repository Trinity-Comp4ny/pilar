import type { ReactNode } from "react";
import { ParaResponder } from "@/components/confirmacao/ParaResponder";
import { usePermissions } from "@/hooks/usePermissions";
import { plural } from "@/lib/pendencias";
import { saudacao } from "@/pages/inicio/hero/saudacao";
import type { PainelGestao } from "@/pages/inicio/hooks/usePainelGestao";
import { FeitoPelaPilar } from "./FeitoPelaPilar";
import { ParaResolver } from "./ParaResolver";
import { SuaSemana } from "./SuaSemana";
import { useParaResolver } from "./useParaResolver";

type Props = { data: PainelGestao; nome?: string | null; barra?: ReactNode };

/** Aba Hoje do Início (SPEC 179): o que a pessoa precisa fazer. Como o escritório vai fica em Empresa. */
export function Hoje({ data, nome, barra }: Props) {
  const { can } = usePermissions();
  const fila = useParaResolver();
  const total = fila.itens.length;
  const entregas = can("projetos") ? data.projetos.prazos15Dias.filter((p) => p.dias >= 0 && p.dias <= 1).length : 0;

  const resumo = [
    fila.visivel && !fila.isPending && !fila.isError
      ? total === 0
        ? "Nada esperando você agora."
        : `${plural(total, "coisa espera", "coisas esperam")} você.`
      : null,
    entregas > 0 ? `${plural(entregas, "entrega", "entregas")} até amanhã.` : null,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <>
      <header>
        <h2 className="text-2xl font-semibold tracking-tight text-ink">
          {saudacao(new Date())}
          {nome ? `, ${nome}` : ""}
        </h2>
        {resumo && <p className="mt-1 text-sm text-muted-foreground">{resumo}</p>}
      </header>
      {barra}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
        <div className="min-w-0 space-y-4 lg:col-span-2">
          {/* O bloco traz a própria margem inferior; aqui quem espaça é a coluna. */}
          <div className="empty:hidden [&>section]:mb-0">
            <ParaResponder />
          </div>
          {fila.visivel && <ParaResolver fila={fila} />}
        </div>
        <div className="min-w-0 space-y-4">
          <SuaSemana data={data} />
          {can("ai_chat") && <FeitoPelaPilar />}
        </div>
      </div>
    </>
  );
}
