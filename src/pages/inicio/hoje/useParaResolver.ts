import { useAgentePendencias, type PendenciaArea } from "@/hooks/useAgentePendencias";
import { usePendenciasAgentes } from "@/hooks/useEscopos";
import { usePermissions } from "@/hooks/usePermissions";
import { agrupar, diasDesde, ehPronta, num, plural } from "@/lib/pendencias";
import { usePainelGestao } from "@/pages/inicio/hooks/usePainelGestao";

export const FILA = "/agentes?aba=pendencias";
/** Dias úteis de folga: obra sem diário por mais que isso merece um olhar. */
const DIAS_SEM_DIARIO = 3;

export const ASSUNTOS = [
  { id: "aprovar", rotulo: "Aprovar" },
  { id: "dinheiro", rotulo: "Dinheiro" },
  { id: "prazos", rotulo: "Prazos" },
  { id: "obras", rotulo: "Obras" },
  { id: "vender", rotulo: "Vender" },
  { id: "planejar", rotulo: "Planejar" },
] as const;

export type Assunto = (typeof ASSUNTOS)[number]["id"];

const DA_AREA: Record<PendenciaArea, Assunto> = {
  financeiro: "dinheiro",
  prazos: "prazos",
  obra: "obras",
  comercial: "vender",
  orcamento: "planejar",
  planejamento: "planejar",
};

export type ItemResolver = {
  id: string;
  assunto: Assunto;
  titulo: string;
  motivo: string;
  valor: number | null;
  tom: "pronto" | "urgente" | "atencao";
  para: string;
};

/**
 * O que espera uma pessoa (SPEC 179): aditivo preparado, ação pronta, pendência crítica ou alta
 * e obra sem diário. A tela Hoje e o menu do Início contam daqui, para nunca divergirem.
 */
export function useParaResolver() {
  const { can } = usePermissions();
  const agentes = can("ai_chat");
  const obras = can("obras");
  const pendencias = useAgentePendencias();
  const aditivos = usePendenciasAgentes();
  const painel = usePainelGestao();
  const grupos = agrupar(pendencias.data ?? []);

  const preparados: ItemResolver[] = agentes
    ? [
        ...(aditivos.data ?? []).map((a) => ({
          id: a.id,
          assunto: "aprovar" as const,
          titulo: `Aditivo de ${a.projeto_nome}`,
          motivo: "Aguarda sua aprovação",
          valor: null,
          tom: "pronto" as const,
          para: FILA,
        })),
        ...[...grupos.prontas, ...grupos.urgentes].map((p) => {
          const dias = diasDesde(p.primeira_deteccao);
          return {
            id: p.id,
            assunto: DA_AREA[p.area],
            titulo: p.titulo,
            motivo: p.detalhe ?? (dias === 0 ? "Nova hoje" : `Aberta há ${plural(dias, "dia", "dias")}`),
            valor: num(p.dados.valor),
            tom: ehPronta(p) ? ("pronto" as const) : ("urgente" as const),
            para: ehPronta(p) ? FILA : (p.link ?? FILA),
          };
        }),
      ]
    : [];

  const semDiario: ItemResolver[] = obras
    ? (painel.data?.obras.rdoPorObra ?? [])
        .filter((o) => o.diasSemRdo === null || o.diasSemRdo > DIAS_SEM_DIARIO)
        .map((o) => ({
          id: `rdo-${o.obraId}`,
          assunto: "obras" as const,
          titulo: o.obra,
          motivo: o.diasSemRdo === null ? "Ainda sem diário" : `Sem diário há ${plural(o.diasSemRdo, "dia", "dias")}`,
          valor: null,
          tom: "atencao" as const,
          para: `/obras/${o.obraId}`,
        }))
    : [];

  return {
    visivel: agentes || obras,
    itens: [...preparados, ...semDiario],
    isPending: agentes && (pendencias.isPending || aditivos.isPending),
    isError: agentes && (pendencias.isError || aditivos.isError),
    refetch: () => {
      void pendencias.refetch();
      void aditivos.refetch();
    },
  };
}
