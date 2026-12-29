import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ChevronRight, Download } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { getPortalToken } from "@/hooks/useClienteAuth";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/format";
import { montarPassaporte, SOBRE_O_DOCUMENTO, type ConteudoPassaporte } from "@/lib/passaporte/conteudo";
import { useBaixarPassaporte } from "@/hooks/useBaixarPassaporte";
import {
  assinarFotosDoPortal,
  lerPassaporte,
  useFotosDoPassaportePortal,
  type PassaporteEnviado,
} from "./usePassaportePortal";

type Linha = { titulo: string; detalhe?: string; lado?: string };
type Ambiente = ConteudoPassaporte["ambientes"][number];

const junta = (...partes: string[]) => partes.filter(Boolean).join(" · ");

function Secao({ titulo, linhas }: { titulo: string; linhas: Linha[] }) {
  if (!linhas.length) return null;
  return (
    <section aria-label={titulo} className="space-y-2">
      <h3 className="text-sm font-semibold text-ink">{titulo}</h3>
      <ul className="divide-y divide-border rounded-xl border border-border bg-card px-4">
        {linhas.map((l, i) => (
          <li key={i} className="flex items-start justify-between gap-4 py-3">
            <div className="min-w-0">
              <p className="break-words text-sm text-ink">{l.titulo}</p>
              {l.detalhe && <p className="break-words text-xs text-muted-foreground">{l.detalhe}</p>}
            </div>
            {l.lado && <p className="max-w-[45%] shrink-0 text-right text-xs text-ink-soft">{l.lado}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function PaginaDoAmbiente({
  ambiente: a,
  urls,
  onVoltar,
}: {
  ambiente: Ambiente;
  urls: Map<string, string> | undefined;
  onVoltar: () => void;
}) {
  const [aberta, setAberta] = useState<{ path: string; legenda: string } | null>(null);
  return (
    <div className="space-y-6">
      <div>
        <Button variant="ghost" size="sm" className="-ml-2.5" onClick={onVoltar}>
          <ArrowLeft className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Ambientes
        </Button>
        <h2 className="mt-2 text-xl font-semibold text-ink">{a.nome}</h2>
        {a.detalhe && <p className="text-sm text-muted-foreground">{a.detalhe}</p>}
      </div>
      {a.fotos.length > 0 && (
        <section aria-label="O que ficou dentro da parede" className="space-y-4">
          <h3 className="text-sm font-semibold text-ink">O que ficou dentro da parede</h3>
          {a.fotos.map((g) => {
            const legenda = junta(g.legenda, g.data);
            return (
              <figure key={g.paths[0]} className="space-y-2">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                  {g.paths.map((path, i) => (
                    <button
                      key={path}
                      type="button"
                      aria-label={`Ampliar foto ${i + 1}${legenda && `: ${legenda}`}`}
                      disabled={!urls?.has(path)}
                      onClick={() => setAberta({ path, legenda })}
                      className="aspect-4/3 overflow-hidden rounded-lg bg-surface-muted"
                    >
                      {urls?.has(path) && (
                        <img src={urls.get(path)} alt="" loading="lazy" className="h-full w-full object-cover" />
                      )}
                    </button>
                  ))}
                </div>
                {legenda && <figcaption className="text-xs text-muted-foreground">{legenda}</figcaption>}
              </figure>
            );
          })}
        </section>
      )}
      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <Secao
          titulo="Materiais usados"
          linhas={a.materiais.map(([onde, titulo, referencia]) => ({ titulo, detalhe: referencia, lado: onde }))}
        />
        <Secao
          titulo="Garantias"
          linhas={a.garantias.map(([titulo, quem, ate]) => ({ titulo, detalhe: quem, lado: ate }))}
        />
        <Secao titulo="Manutenção" linhas={a.manutencao.map(([titulo, quando]) => ({ titulo, lado: quando }))} />
        {a.observacoes && (
          <section aria-label="Observações" className="space-y-2">
            <h3 className="text-sm font-semibold text-ink">Observações</h3>
            <p className="whitespace-pre-line text-sm text-ink">{a.observacoes}</p>
          </section>
        )}
      </div>
      <Dialog open={!!aberta} onOpenChange={(o) => !o && setAberta(null)}>
        <DialogContent className="max-w-3xl" aria-describedby={undefined}>
          <DialogTitle className="pr-8 text-sm font-medium">{aberta?.legenda || a.nome}</DialogTitle>
          {aberta && (
            <img src={urls?.get(aberta.path)} alt="" className="max-h-[75dvh] w-full rounded-lg object-contain" />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Aba Passaporte da obra (SPEC 222): a cópia que o escritório enviou, na tela e em PDF. */
export function PassaportePortal({
  obraId,
  passaporte,
  previa,
}: {
  obraId: string;
  passaporte: PassaporteEnviado;
  previa?: boolean;
}) {
  const [params, setParams] = useSearchParams();
  const { conteudo: copia, enviado_em, escritorio } = passaporte;
  const c = useMemo(() => montarPassaporte(copia.obra, copia), [copia]);
  const { data: urls, isError } = useFotosDoPassaportePortal(obraId, enviado_em, copia.fotos.length > 0);
  const { baixar, gerando } = useBaixarPassaporte();

  useEffect(() => {
    const token = getPortalToken();
    // A prévia do escritório não conta como aberto. O banco também recusa.
    if (!token || previa) return;
    // O `then` é o que dispara a chamada. Falhar aqui não atrapalha a leitura.
    supabase.rpc("portal_passaporte_visto", { p_token: token, p_obra_id: obraId }).then(undefined, () => {});
  }, [obraId, previa, enviado_em]);

  const abrirAmbiente = (id: string | null) => {
    setParams(id ? { aba: "passaporte", ambiente: id } : { aba: "passaporte" });
    window.scrollTo(0, 0);
  };

  const ambiente = c.ambientes.find((a) => a.id === params.get("ambiente"));
  if (ambiente) return <PaginaDoAmbiente ambiente={ambiente} urls={urls} onVoltar={() => abrirAmbiente(null)} />;

  const capa = c.capa ? urls?.get(c.capa) : undefined;
  const baixarPdf = () =>
    void baixar({
      obra: copia.obra,
      dados: copia,
      planta: async () => {
        const planta = (await lerPassaporte(obraId, true))?.planta;
        return planta ? { planta, nomes: [], lidaEm: passaporte.planta_lida_em } : null;
      },
      empresa: { nome: escritorio.nome, logoUrl: escritorio.logo_url },
      assinar: () => assinarFotosDoPortal(obraId),
    });

  return (
    <div className="space-y-6">
      <div className="overflow-hidden rounded-xl border border-border bg-card sm:flex">
        {c.capa && (
          <div className="aspect-2/1 w-full shrink-0 bg-surface-muted sm:w-80">
            {capa && <img src={capa} alt="" className="h-full w-full object-cover" />}
          </div>
        )}
        <div className="space-y-4 p-4 sm:p-6">
          <div>
            <h2 className="text-lg font-semibold text-ink">Passaporte da obra</h2>
            <p className="text-sm text-muted-foreground">
              O que ficou dentro da parede, os materiais e as garantias. Enviado por {escritorio.nome} em{" "}
              {formatDate(enviado_em)}.
            </p>
          </div>
          <Button variant="brand" size="sm" loading={gerando} onClick={baixarPdf}>
            {!gerando && <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />}
            Baixar PDF
          </Button>
        </div>
      </div>

      {isError && (
        <p role="alert" className="text-sm text-danger-strong">
          As fotos não abriram. Confira a conexão e recarregue a página.
        </p>
      )}

      {(c.ambientes.length > 0 || c.semRegistro.length > 0) && (
        <section aria-label="Ambientes" className="space-y-2">
          <h3 className="text-sm font-semibold text-ink">Ambientes</h3>
          {c.ambientes.length > 0 && (
            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
              {c.ambientes.map((a) => {
                const foto = a.fotos[0] && urls?.get(a.fotos[0].paths[0]);
                return (
                  <li key={a.id}>
                    <button
                      type="button"
                      onClick={() => abrirAmbiente(a.id)}
                      className="flex w-full items-center gap-3 p-3 text-left hover:bg-surface-muted/60"
                    >
                      <span className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-surface-muted">
                        {foto && <img src={foto} alt="" className="h-full w-full object-cover" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-ink">{a.rotulo}</span>
                        <span className="block text-xs text-muted-foreground">{a.resumo}</span>
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {c.semRegistro.length > 0 && (
            <p className="text-xs text-muted-foreground">Sem registro: {c.semRegistro.join(", ")}.</p>
          )}
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-3 lg:items-start">
        <Secao
          titulo="Garantias"
          linhas={c.garantias.map(([titulo, onde, quem, ate]) => ({
            titulo,
            detalhe: junta(onde, quem),
            lado: ate && `até ${ate}`,
          }))}
        />
        <Secao
          titulo="Manutenção"
          linhas={c.manutencao.map(([titulo, onde, quando]) => ({ titulo, detalhe: onde, lado: quando }))}
        />
        <Secao titulo="Quem fez" linhas={c.quemFez.map(([servico, quem]) => ({ titulo: servico, detalhe: quem }))} />
      </div>
      <p className="text-xs text-muted-foreground">{SOBRE_O_DOCUMENTO}</p>
    </div>
  );
}
