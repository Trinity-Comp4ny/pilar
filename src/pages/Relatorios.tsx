import { lazy, Suspense, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FileBarChart } from "lucide-react";
import { endOfYear, startOfYear } from "date-fns";
import { EmptyState } from "@/components/EmptyState";
import { FilterBar } from "@/components/filters/FilterBar";
import { FiltroPeriodo } from "@/components/filters/FiltroPeriodo";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { PilarPage } from "@/components/PilarPage";
import { ViewSwitcher } from "@/components/ViewSwitcher";
import { usePageTitle } from "@/hooks/usePageTitle";
import { usePermissions } from "@/hooks/usePermissions";
import { useRegistrarPagina } from "@/hooks/useRecentes";
import {
  AREAS,
  filtrarRelatorios,
  nomeDaArea,
  RELATORIOS,
  type AcessoRelatorio,
  type AreaRelatorio,
  type Relatorio,
  type RelatorioId,
} from "./relatorios/catalogo";

const FechamentoDoMes = lazy(() =>
  import("./relatorios/FechamentoDoMes").then((m) => ({ default: m.FechamentoDoMes }))
);
const RelatorioFinanceiro = lazy(() => import("./relatorios/RelatorioFinanceiro"));
const RelatoriosRentabilidade = lazy(() => import("./relatorios/RelatoriosRentabilidade"));
const RelatorioPrazos = lazy(() => import("./relatorios/RelatorioPrazos"));
const RelatorioObras = lazy(() => import("./obras/components/RelatorioObras"));
const RelatorioFunil = lazy(() => import("./leads/components/RelatorioFunil"));

const LISTA = "/gestao/relatorios";

function Conteudo({ id, de, ate }: { id: RelatorioId; de?: Date; ate?: Date }) {
  switch (id) {
    case "financeiro":
    case "receitas":
    case "despesas":
      // A chave zera os filtros de coluna ao trocar de relatório.
      return <RelatorioFinanceiro key={id} tipo={id} de={de} ate={ate} />;
    case "fechamento":
      return <FechamentoDoMes />;
    case "rentabilidade-cliente":
      return <RelatoriosRentabilidade key={id} modo="cliente" />;
    case "rentabilidade-projeto":
      return <RelatoriosRentabilidade key={id} modo="projeto" />;
    case "prazos":
      return <RelatorioPrazos de={de} ate={ate} />;
    case "obras":
      return <RelatorioObras />;
    case "funil":
      return <RelatorioFunil de={de} ate={ate} />;
  }
}

function CartaoRelatorio({ relatorio: { id, area, titulo, descricao, icone: Icone } }: { relatorio: Relatorio }) {
  return (
    <Link
      to={`${LISTA}?r=${id}`}
      className="flex flex-col gap-1.5 rounded-lg border border-border bg-card p-4 transition-colors hover:border-brand hover:bg-muted/40 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="flex items-center gap-2 text-[13px] text-muted-foreground">
        <Icone className="h-4 w-4 text-ink" aria-hidden />
        {nomeDaArea(area)}
      </span>
      <span className="font-medium text-ink">{titulo}</span>
      <span className="text-sm text-muted-foreground">{descricao}</span>
    </Link>
  );
}

/** Relatórios da empresa num lugar só (SPEC 215): cada um abre na própria tela, com endereço próprio (`?r=`). */
export default function Relatorios() {
  useRegistrarPagina("pagina", LISTA, "Relatórios");
  const { can, isAdmin, role } = usePermissions();
  const [searchParams] = useSearchParams();
  const [area, setArea] = useState<AreaRelatorio | "todos">("todos");
  const [busca, setBusca] = useState("");
  const [{ de, ate }, setPeriodo] = useState<{ de?: Date; ate?: Date }>(() => ({
    de: startOfYear(new Date()),
    ate: endOfYear(new Date()),
  }));

  const libera: Record<AcessoRelatorio, boolean> = {
    financeiro: can("financeiro"),
    // Traz o desempenho de cada responsável: é leitura de quem coordena.
    prazos: can("projetos") && (isAdmin || role === "coordenador"),
    obras: can("obras"),
    leads: can("leads"),
  };
  const liberados = RELATORIOS.filter((r) => libera[r.acesso]);
  const areas = AREAS.filter((a) => liberados.some((r) => r.area === a.value));
  const aberto = liberados.find((r) => r.id === searchParams.get("r"));
  usePageTitle(aberto?.titulo ?? "Relatórios");

  if (aberto) {
    return (
      <PilarPage
        title={aberto.titulo}
        breadcrumbs={[{ label: "Relatórios", to: LISTA }]}
        toolbar={
          aberto.porPeriodo && (
            <FilterBar>
              <FiltroPeriodo
                from={de}
                to={ate}
                onChange={(from, to) => setPeriodo({ de: from, ate: to })}
                align="start"
              />
            </FilterBar>
          )
        }
      >
        <Suspense fallback={<Esqueleto forma="painel" />}>
          <Conteudo id={aberto.id} de={de} ate={ate} />
        </Suspense>
      </PilarPage>
    );
  }

  const visiveis = filtrarRelatorios(liberados, area, busca);
  return (
    <PilarPage
      title="Relatórios"
      search={{ value: busca, onChange: setBusca, placeholder: "Buscar relatório" }}
      toolbar={
        areas.length > 1 && (
          <FilterBar>
            <ViewSwitcher
              options={[{ value: "todos" as const, label: "Todos" }, ...areas]}
              value={area}
              onChange={setArea}
              ariaLabel="Área do relatório"
            />
          </FilterBar>
        )
      }
    >
      {visiveis.length === 0 ? (
        <EmptyState
          icon={FileBarChart}
          title="Nenhum relatório encontrado"
          description={busca ? "Tente outra palavra ou outra área." : "Peça acesso à área que você quer acompanhar."}
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visiveis.map((r) => (
            <CartaoRelatorio key={r.id} relatorio={r} />
          ))}
        </div>
      )}
    </PilarPage>
  );
}
