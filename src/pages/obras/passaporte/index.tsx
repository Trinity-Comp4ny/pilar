import { useState } from "react";
import { Download, LayoutGrid, Plus } from "lucide-react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { PilarPage } from "@/components/PilarPage";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/contexts/AuthContext";
import { usePageTitle } from "@/hooks/usePageTitle";
import { usePermissions } from "@/hooks/usePermissions";
import { getSafeErrorMessage } from "@/lib/safeError";
import { cn } from "@/lib/utils";
import { useNomesDosAmbientes } from "@/pages/obras/hooks/useNomesDosAmbientes";
import { useObra, type ObraResumo } from "@/pages/obras/hooks/useObras";
import { useObraProjetoArquivos } from "@/pages/obras/hooks/useObraProjetoArquivos";
import { usePlantaDaObra } from "@/pages/obras/hooks/usePlantaDaObra";
import { AmbienteDetalhe } from "./AmbienteDetalhe";
import { AmbienteDialog } from "./AmbienteDialog";
import {
  ambientesQueFaltam,
  contarRegistros,
  nomeDoAmbiente,
  type AmbientePassaporte,
  type DadosPassaporte,
} from "./conteudo";
import { ObraToda } from "./ObraToda";
import { useBaixarPassaporte } from "./useBaixarPassaporte";
import { useEditarPassaporte, usePassaporte } from "./usePassaporte";

const OBRA_TODA = "obra";

function resumo(a: AmbientePassaporte, dados: DadosPassaporte): string {
  const { fotos, itens, vazio } = contarRegistros(a, dados);
  if (vazio) return "Sem registro";
  return (
    [fotos && `${fotos} ${fotos === 1 ? "foto" : "fotos"}`, itens && `${itens} ${itens === 1 ? "item" : "itens"}`]
      .filter(Boolean)
      .join(" · ") || "Só observações"
  );
}

export default function PassaportePage() {
  const { id = "" } = useParams<{ id: string }>();
  const { data: obra, isLoading: carregandoObra } = useObra(id);
  const { data: dados, isLoading, isError, refetch } = usePassaporte(id);
  usePageTitle(obra ? `Passaporte · ${obra.nome}` : "Passaporte da obra");

  const breadcrumbs = [
    { label: "Obras", to: "/obras" },
    ...(obra ? [{ label: obra.nome, to: `/obras/${obra.id}?tab=relatorios` }] : []),
  ];
  if (obra && dados) return <Montagem obra={obra} dados={dados} breadcrumbs={breadcrumbs} />;

  return (
    <PilarPage title="Passaporte da obra" breadcrumbs={breadcrumbs}>
      {carregandoObra || isLoading ? (
        <Esqueleto forma="detalhe" label="Carregando o passaporte" />
      ) : isError ? (
        <div role="alert" className="space-y-3 text-sm text-ink-soft">
          <p>Não deu para carregar o passaporte.</p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Tentar de novo
          </Button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Esta obra não existe ou foi removida.</p>
      )}
    </PilarPage>
  );
}

function Montagem({
  obra,
  dados,
  breadcrumbs,
}: {
  obra: ObraResumo;
  dados: DadosPassaporte;
  breadcrumbs: { label: string; to: string }[];
}) {
  const { can } = usePermissions();
  const { profile } = useAuth();
  const canEdit = can("obras", "edit");
  const edicao = useEditarPassaporte(obra.id, dados);
  const { data: arquivos = [], isLoading: lendoArquivos } = useObraProjetoArquivos(obra.id);
  const { data: planta, isLoading: lendoPlanta } = usePlantaDaObra(obra.id, obra.empresa_id, arquivos);
  const { data: nomes = [], isLoading: lendoNomes } = useNomesDosAmbientes(obra.id);
  const { baixar, gerando } = useBaixarPassaporte();

  const [aberto, setAberto] = useState(OBRA_TODA);
  const [editando, setEditando] = useState<AmbientePassaporte | "novo" | null>(null);

  const ambiente = dados.ambientes.find((a) => a.id === aberto);
  const faltam = planta ? ambientesQueFaltam(planta, nomes, dados.ambientes) : [];
  const lidaEm = arquivos.find((a) => a.status === "pronto" || a.status === "revisar")?.created_at ?? null;

  const trazerDaPlanta = () =>
    edicao.criarAmbientes.mutate(faltam, {
      onError: (e) =>
        toast.error("Não foi possível trazer os ambientes", { description: getSafeErrorMessage(e, "Tente de novo.") }),
    });

  const lugares = [
    { id: OBRA_TODA, nome: "Obra toda", detalhe: "Capa, quem fez e garantias gerais" },
    ...dados.ambientes.map((a) => ({
      id: a.id,
      nome: nomeDoAmbiente(a, dados.ambientes),
      detalhe: resumo(a, dados),
    })),
  ];

  return (
    <PilarPage
      title="Passaporte da obra"
      breadcrumbs={breadcrumbs}
      actions={
        <Button
          size="sm"
          loading={gerando}
          // Antes da planta chegar, o PDF sairia sem ela.
          disabled={lendoArquivos || lendoPlanta || lendoNomes}
          onClick={() =>
            void baixar({
              obra,
              dados,
              planta: planta ? { planta, nomes, lidaEm } : null,
              empresa: { nome: profile?.empresas?.nome ?? "", logoUrl: profile?.empresas?.logo_url },
            })
          }
        >
          {!gerando && <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />}
          Baixar PDF
        </Button>
      }
    >
      <div className="grid gap-4 lg:grid-cols-[19rem_minmax(0,1fr)] lg:items-start">
        <div className="space-y-3">
          <div className="lg:hidden">
            <Select value={ambiente ? aberto : OBRA_TODA} onValueChange={setAberto}>
              <SelectTrigger aria-label="Parte do passaporte">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {lugares.map((l) => (
                  <SelectItem key={l.id} value={l.id}>
                    {l.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <nav
            aria-label="Partes do passaporte"
            className="hidden rounded-xl border border-border bg-card p-1.5 lg:block"
          >
            {lugares.map((l) => {
              const ativo = l.id === (ambiente ? aberto : OBRA_TODA);
              return (
                <button
                  key={l.id}
                  type="button"
                  aria-current={ativo || undefined}
                  onClick={() => setAberto(l.id)}
                  className={cn(
                    "block w-full rounded-control px-2.5 py-2 text-left",
                    ativo ? "bg-surface-muted" : "hover:bg-surface-muted/60"
                  )}
                >
                  <span className={cn("block truncate text-sm text-ink", ativo && "font-medium")}>{l.nome}</span>
                  <span className="block truncate text-xs text-muted-foreground">{l.detalhe}</span>
                </button>
              );
            })}
          </nav>
          {canEdit && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setEditando("novo")}>
                <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Ambiente
              </Button>
              {faltam.length > 0 && (
                <Button variant="outline" size="sm" onClick={trazerDaPlanta} loading={edicao.criarAmbientes.isPending}>
                  <LayoutGrid className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  Trazer {faltam.length} da planta
                </Button>
              )}
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            Preencha aos poucos, durante a obra. Preço e anotação interna não entram. Ambiente sem registro é listado no
            fim do PDF.
          </p>
        </div>

        {ambiente ? (
          <AmbienteDetalhe
            key={ambiente.id}
            obraId={obra.id}
            ambiente={ambiente}
            dados={dados}
            edicao={edicao}
            canEdit={canEdit}
            onEditar={() => setEditando(ambiente)}
            onExcluido={() => setAberto(OBRA_TODA)}
          />
        ) : (
          <ObraToda obraId={obra.id} dados={dados} edicao={edicao} canEdit={canEdit} />
        )}
      </div>

      {editando && (
        <AmbienteDialog
          ambiente={editando === "novo" ? null : editando}
          edicao={edicao}
          onFechar={() => setEditando(null)}
          onCriado={setAberto}
        />
      )}
    </PilarPage>
  );
}
