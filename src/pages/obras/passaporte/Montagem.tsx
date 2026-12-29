import { useState } from "react";
import { Download, LayoutGrid, Plus } from "lucide-react";
import { toast } from "sonner";
import { PilarPage } from "@/components/PilarPage";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/contexts/AuthContext";
import { usePermissions } from "@/hooks/usePermissions";
import { getSafeErrorMessage } from "@/lib/safeError";
import { cn } from "@/lib/utils";
import { useNomesDosAmbientes } from "@/pages/obras/hooks/useNomesDosAmbientes";
import type { ObraResumo } from "@/pages/obras/hooks/useObras";
import { useObraProjetoArquivos } from "@/pages/obras/hooks/useObraProjetoArquivos";
import { usePlantaDaObra } from "@/pages/obras/hooks/usePlantaDaObra";
import { AmbienteDetalhe } from "./AmbienteDetalhe";
import { AmbienteDialog } from "./AmbienteDialog";
import {
  ambientesQueFaltam,
  nomeDoAmbiente,
  resumoDoAmbiente,
  type AmbientePassaporte,
  type DadosPassaporte,
} from "@/lib/passaporte/conteudo";
import { EnvioAoCliente } from "./EnvioAoCliente";
import { ObraToda } from "./ObraToda";
import { useBaixarPassaporte } from "@/hooks/useBaixarPassaporte";
import { useEditarPassaporte } from "./useEditarPassaporte";

const OBRA_TODA = "obra";

export function Montagem({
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
  const lendoAPlanta = lendoArquivos || lendoPlanta || lendoNomes;
  const lidaEm = arquivos.find((a) => a.status === "pronto" || a.status === "revisar")?.created_at ?? null;

  const plantaDoPdf = planta ? { planta, nomes, lidaEm } : null;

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
      detalhe: resumoDoAmbiente(a, dados),
    })),
  ];

  return (
    <PilarPage
      title="Passaporte da obra"
      breadcrumbs={breadcrumbs}
      actions={
        <Button
          size="sm"
          variant="outline"
          loading={gerando}
          // Antes da planta chegar, o PDF sairia sem ela.
          disabled={lendoAPlanta}
          onClick={() =>
            void baixar({
              obra,
              dados,
              planta: plantaDoPdf,
              empresa: { nome: profile?.empresas?.nome ?? "", logoUrl: profile?.empresas?.logo_url },
            })
          }
        >
          {!gerando && <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />}
          Baixar PDF
        </Button>
      }
    >
      <EnvioAoCliente obraId={obra.id} dados={dados} planta={plantaDoPdf} lendoAPlanta={lendoAPlanta} />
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
