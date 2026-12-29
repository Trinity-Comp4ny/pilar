import { lazy, Suspense } from "react";
import { useParams, useOutletContext, useSearchParams } from "react-router-dom";
import { SectionTabs, type SectionTab } from "@/components/SectionTabs";
import { KPICard } from "@/components/KPICard";
import { Card, CardContent } from "@/components/ui/card";
import { Building2 } from "lucide-react";
import { ClienteShell } from "./ClienteShell";
import { useClienteObraData } from "./useClienteObraData";
import { usePortalObraFotos, usePortalRegistroFotos, usePortalResumoSemana } from "./usePortalObraFotos";
import { usePassaportePortal } from "./usePassaportePortal";
import { PortalAtualizacoes } from "./PortalAtualizacoes";
import { SemanaNaObra } from "./SemanaNaObra";
import { RegistrosPortal } from "./RegistrosPortal";
import { CronogramaObraContent, ResumoFrentes } from "./PortalCronogramaObra";
import { ContaObraContent } from "@/pages/portal/PortalContaObra";
import { EntregasContent } from "@/components/portal/PortalEntregas";
import { RdoFeedCard } from "@/pages/obras/components/RdoFeedCard";
import { EmptyState } from "@/components/EmptyState";
import type { ClienteAccount } from "@/hooks/useClienteAuth";
import { usePageTitle } from "@/hooks/usePageTitle";
import { formatDate as formatDateLib } from "@/lib/format";

import { useNomeDaLista, usePouso } from "@/components/motion/cardVoador";
import { Esqueleto } from "@/components/motion/Esqueleto";

// Só baixa quando a aba abre: traz junto o que monta o PDF.
const PassaportePortal = lazy(() => import("./PassaportePortal").then((m) => ({ default: m.PassaportePortal })));

// Fallback próprio ("A definir") preservado: o lib devolve "-" para vazio.
function formatDate(d: string | null | undefined): string {
  if (!d) return "A definir";
  return formatDateLib(d);
}

const ABAS_OBRA: SectionTab[] = [
  { id: "geral", label: "Visão geral" },
  { id: "passaporte", label: "Passaporte" },
  { id: "cronograma", label: "Cronograma" },
  { id: "rdo", label: "RDO" },
  { id: "financeiro", label: "Financeiro" },
];
type Aba = "geral" | "passaporte" | "cronograma" | "rdo" | "financeiro";

export default function ClienteObraDetail() {
  const { id } = useParams<{ id: string }>();
  usePageTitle("Portal | Obra");
  const account = useOutletContext<ClienteAccount>();
  const { data, loading, error } = useClienteObraData(id);
  const nomeDaLista = useNomeDaLista();
  usePouso(id);
  const [params, setParams] = useSearchParams();
  const abaParam = params.get("aba");
  const { data: passaporte, isLoading: lendoPassaporte } = usePassaportePortal(id);
  // A aba só existe depois que o escritório envia o passaporte.
  const abas = passaporte ? ABAS_OBRA : ABAS_OBRA.filter((a) => a.id !== "passaporte");
  const aba = (abas.find((a) => a.id === abaParam)?.id ?? "geral") as Aba;
  const fotoIds = (data?.diario ?? []).flatMap((d) => d.fotos.map((f) => f.id));
  const { data: urlPorFoto = {} } = usePortalObraFotos(fotoIds);
  const registros = data?.registros ?? [];
  const resumoSemana = usePortalResumoSemana(id, registros.length > 0);
  const { data: fotosPorRegistro = {} } = usePortalRegistroFotos(
    registros.filter((r) => r.num_fotos > 0).map((r) => r.id)
  );

  if (loading || (abaParam === "passaporte" && lendoPassaporte)) {
    return (
      <ClienteShell account={account} obraNome={nomeDaLista ?? "Obra"}>
        <Esqueleto forma="detalhe" linhas={4} label="Carregando a obra" />
      </ClienteShell>
    );
  }

  if (error || !data) {
    return (
      <ClienteShell account={account}>
        <div className="flex justify-center py-12">
          <Card className="max-w-md">
            <CardContent className="p-8 text-center">
              <Building2 className="h-10 w-10 mx-auto mb-4 text-muted-foreground" />
              <h2 className="text-lg font-semibold mb-2">Obra não encontrada</h2>
              <p className="text-sm text-muted-foreground">{error || "Não foi possível carregar os dados da obra."}</p>
            </CardContent>
          </Card>
        </div>
      </ClienteShell>
    );
  }

  return (
    <ClienteShell account={account} obraNome={data.nome} obraId={data.obra_id}>
      <div className="space-y-6">
        <SectionTabs
          tabs={abas}
          value={aba}
          onValueChange={(v) => setParams(v === "geral" ? {} : { aba: v }, { replace: true })}
          ariaLabel="Seções da obra"
        />
        {aba === "geral" && (
          <div className="space-y-6">
            <EntregasContent obraId={data.obra_id} apenasPendentes />

            <PortalAtualizacoes obraId={data.obra_id} />

            <SemanaNaObra
              registros={registros}
              diario={data.diario}
              fotosPorRegistro={fotosPorRegistro}
              urlPorFoto={urlPorFoto}
              resumo={{ carregando: resumoSemana.isLoading, texto: resumoSemana.data ?? null }}
              onVerTudo={() => setParams({ aba: "rdo" }, { replace: true })}
            />

            <div className="grid grid-cols-2 gap-4">
              <Card>
                <CardContent className="p-4">
                  <p className="text-xs text-muted-foreground">Início previsto</p>
                  <p className="text-sm font-semibold mt-1">{formatDate(data.data_inicio_prevista)}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <p className="text-xs text-muted-foreground">Previsão de conclusão</p>
                  <p className="text-sm font-semibold mt-1">{formatDate(data.data_fim_prevista)}</p>
                </CardContent>
              </Card>
            </div>

            <ResumoFrentes frentes={data.frentes} />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <KPICard label="Aportado pelo cliente" value={data.conta.total_aportado} tone="neutral" />
              <KPICard label="Gasto na obra" value={data.conta.total_gasto} tone="warning" />
              <KPICard
                label="Saldo em conta"
                value={data.conta.saldo}
                tone={data.conta.saldo < 0 ? "danger" : "positive"}
              />
            </div>
          </div>
        )}

        {aba === "passaporte" && passaporte && (
          <Suspense fallback={<Esqueleto forma="detalhe" linhas={4} label="Carregando o passaporte" />}>
            <PassaportePortal obraId={data.obra_id} passaporte={passaporte} previa={account?.previa} />
          </Suspense>
        )}

        {aba === "cronograma" && (
          <div className="">
            <CronogramaObraContent frentes={data.frentes} />
          </div>
        )}

        {aba === "rdo" && (
          <div className="space-y-6">
            <RegistrosPortal
              registros={registros}
              fotosPorRegistro={fotosPorRegistro}
              resumo={{ carregando: resumoSemana.isLoading, texto: resumoSemana.data ?? null }}
            />

            <div>
              <h2 className="text-sm font-semibold mb-3">Diário</h2>
              {data.diario.length === 0 ? (
                <EmptyState
                  icon={Building2}
                  title="Nenhum registro ainda"
                  description="Assim que a equipe lançar o dia, ele aparece aqui."
                />
              ) : (
                <div className="mx-auto max-w-xl">
                  {data.diario.map((dia, i) => (
                    <RdoFeedCard
                      key={dia.id}
                      data={dia.data}
                      clima={dia.clima}
                      atividades={dia.atividades}
                      fotos={dia.fotos.flatMap((f) => {
                        const url = urlPorFoto[f.id];
                        return url ? [{ id: f.id, url }] : [];
                      })}
                      ultimo={i === data.diario.length - 1}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {aba === "financeiro" && (
          <div className="">
            <h2 className="text-sm font-semibold mb-3">Prestação de contas</h2>
            <ContaObraContent conta={data.conta} taxaPct={data.taxa_administracao_pct} obraId={data.obra_id} />
          </div>
        )}
      </div>
    </ClienteShell>
  );
}
