import { useState } from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { FormDialog } from "@/components/FormDialog";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { getSafeErrorMessage } from "@/lib/safeError";
import { cn } from "@/lib/utils";
import { useObraRegistros } from "@/pages/obras/hooks/useObraRegistros";
import { useFotosAssinadas, type FotoEscolhida } from "./useEditarPassaporte";

const POR_VEZ = 24;

interface Props {
  obraId: string;
  titulo: string;
  /** Uma só: é a foto da capa. */
  uma?: boolean;
  /** Já escolhidas para este lugar: não aparecem de novo. */
  usadas: string[];
  onEscolher: (fotos: FotoEscolhida[]) => Promise<unknown>;
  onFechar: () => void;
  salvando: boolean;
}

/** Fotos dos registros da obra. As tiradas pelo pedido "Antes de fechar" vêm primeiro e já trazem a legenda. */
export function EscolherFotos({ obraId, titulo, uma = false, usadas, onEscolher, onFechar, salvando }: Props) {
  const { data: registros = [], isLoading, isError } = useObraRegistros(obraId);
  const [marcadas, setMarcadas] = useState<string[]>([]);
  const [limite, setLimite] = useState(POR_VEZ);

  const todas = [...registros]
    .sort((a, b) => Number(!!b.antes_fechar) - Number(!!a.antes_fechar))
    .flatMap((r) =>
      r.fotos.map((path) => ({
        registro_id: r.id,
        path,
        legenda: r.antes_fechar?.o_que.slice(0, 160) ?? null,
        data: r.data_registro,
      }))
    )
    .filter((f) => !usadas.includes(f.path));
  const visiveis = todas.slice(0, limite);
  const { data: urls, isError: semUrls } = useFotosAssinadas(visiveis.map((f) => f.path));

  const alternar = (path: string) =>
    setMarcadas((m) => (m.includes(path) ? m.filter((p) => p !== path) : uma ? [path] : [...m, path]));

  const confirmar = async () => {
    const escolhidas = todas.filter((f) => marcadas.includes(f.path));
    try {
      await onEscolher(escolhidas.map(({ registro_id, path, legenda }) => ({ registro_id, path, legenda })));
      onFechar();
    } catch (e) {
      toast.error("Não foi possível guardar a escolha", { description: getSafeErrorMessage(e, "Tente de novo.") });
    }
  };

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onFechar()}
      title={titulo}
      description={uma ? "Toque na foto que abre o passaporte." : "Só entram as fotos que você marcar."}
      size="lg"
      onSubmit={() => void confirmar()}
      submitLabel={uma ? "Usar na capa" : marcadas.length ? `Adicionar ${marcadas.length}` : "Adicionar"}
      submitDisabled={!marcadas.length}
      isPending={salvando}
    >
      {isLoading ? (
        <Esqueleto forma="cards" label="Carregando as fotos" />
      ) : isError || semUrls ? (
        <p role="alert" className="text-sm text-danger-mid">
          Não deu para carregar as fotos da obra. Feche e abra de novo.
        </p>
      ) : todas.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          {usadas.length
            ? "Todas as fotos do diário já estão aqui."
            : "Esta obra ainda não tem foto. Elas chegam pelo Pilar Campo ou por Registrar dia."}
        </p>
      ) : (
        <>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {visiveis.map((f) => {
              const marcada = marcadas.includes(f.path);
              const rotulo = [f.legenda, formatDate(f.data)].filter(Boolean).join(" · ");
              return (
                <li key={f.path}>
                  <button
                    type="button"
                    aria-pressed={marcada}
                    aria-label={`Foto ${rotulo}`}
                    onClick={() => alternar(f.path)}
                    className="block w-full rounded-control text-left focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span
                      className={cn(
                        "relative block aspect-4/3 overflow-hidden rounded-md border bg-surface-muted",
                        marcada ? "border-ink ring-1 ring-ink" : "border-border"
                      )}
                    >
                      {urls?.get(f.path) && (
                        <img src={urls.get(f.path)} alt="" loading="lazy" className="h-full w-full object-cover" />
                      )}
                      {marcada && (
                        <span className="absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-brand text-ink">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      )}
                    </span>
                    <span className="mt-1 block truncate text-xs text-muted-foreground">{rotulo}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {todas.length > limite && (
            <Button type="button" variant="outline" size="sm" onClick={() => setLimite((l) => l + POR_VEZ)}>
              Ver mais fotos
            </Button>
          )}
        </>
      )}
    </FormDialog>
  );
}
