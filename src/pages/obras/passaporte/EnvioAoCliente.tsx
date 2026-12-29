import { useState } from "react";
import { Send } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PontoStatus } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/hooks/usePermissions";
import { formatDate } from "@/lib/format";
import { getRpcErrorMessage } from "@/lib/safeError";
import type { DadosPassaporte } from "@/lib/passaporte/conteudo";
import type { PlantaDoPdf } from "@/lib/passaporte/pdf";
import { useEnviarPassaporte, useSituacaoDoEnvio, type SituacaoDoEnvio } from "./useEnvioDoPassaporte";

const instante = (d: string | null) => (d ? Date.parse(d) : 0);

function quemAbriu({ vista_em, vista_por_nome }: SituacaoDoEnvio): string {
  if (!vista_em) return "Ainda não aberta.";
  return `Aberta${vista_por_nome ? ` por ${vista_por_nome}` : ""} em ${formatDate(vista_em)}.`;
}

interface Props {
  obraId: string;
  dados: DadosPassaporte;
  planta: PlantaDoPdf | null;
  lendoAPlanta: boolean;
}

/** O que o cliente vê no portal agora, e o botão que troca essa versão (SPEC 222). */
export function EnvioAoCliente({ obraId, dados, planta, lendoAPlanta }: Props) {
  const podeEnviar = usePermissions().can("portal_cliente", "edit");
  const { data: envio } = useSituacaoDoEnvio(obraId);
  const { enviar, retirar } = useEnviarPassaporte(obraId);
  const [tirando, setTirando] = useState(false);
  if (!envio) return null;

  const { enviado_em, no_portal } = envio;
  if (!no_portal)
    return (
      <p className="mb-4 text-sm text-muted-foreground">
        Esta obra não aparece no portal do cliente. Para entregar o passaporte, baixe o PDF.
      </p>
    );

  const vazio = !dados.ambientes.length && !dados.itens.length;
  const mudou =
    !!enviado_em &&
    (envio.mudou || (!lendoAPlanta && instante(planta?.lidaEm ?? null) !== instante(envio.planta_lida_em)));

  const aoEnviar = () =>
    enviar.mutate(planta, {
      onSuccess: () => toast.success("Passaporte enviado ao portal"),
      onError: (e) => toast.error("Passaporte não enviado", { description: getRpcErrorMessage(e, "Tente de novo.") }),
    });
  const aoTirar = () =>
    retirar.mutate(undefined, {
      onSuccess: () => {
        setTirando(false);
        toast.success("Passaporte retirado do portal");
      },
      onError: (e) =>
        toast.error("O passaporte continua no portal", { description: getRpcErrorMessage(e, "Tente de novo.") }),
    });

  return (
    <section
      aria-label="Passaporte no portal do cliente"
      className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-border bg-card px-4 py-3"
    >
      <div className="min-w-0">
        <PontoStatus tom={!enviado_em ? "neutral" : mudou ? "warning" : "done"}>
          {!enviado_em
            ? "O cliente ainda não vê o passaporte"
            : mudou
              ? "Você mudou o passaporte depois do envio"
              : "O cliente vê a versão atual"}
        </PontoStatus>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {!enviado_em
            ? "Ao enviar, ele aparece na obra, no portal. O que você mudar depois só vai no próximo envio."
            : `${mudou ? "O cliente vê a versão de" : "Enviada em"} ${formatDate(enviado_em)}. ${quemAbriu(envio)}`}
        </p>
      </div>
      {podeEnviar && (
        <div className="flex flex-wrap gap-2">
          {enviado_em && (
            <Button variant="ghost" size="sm" onClick={() => setTirando(true)}>
              Tirar do portal
            </Button>
          )}
          {(!enviado_em || mudou) && (
            <Button
              variant="brand"
              size="sm"
              loading={enviar.isPending}
              // Antes da planta chegar, o PDF do cliente sairia sem ela.
              disabled={vazio || lendoAPlanta}
              onClick={aoEnviar}
            >
              {!enviar.isPending && <Send className="mr-1.5 h-4 w-4" aria-hidden="true" />}
              {enviado_em ? "Enviar de novo" : "Enviar ao cliente"}
            </Button>
          )}
        </div>
      )}
      <ConfirmDialog
        open={tirando}
        onOpenChange={setTirando}
        title="Tirar o passaporte do portal?"
        description="O cliente deixa de ver. O que você preencheu continua aqui."
        confirmText="Tirar do portal"
        keepOpen
        loading={retirar.isPending}
        onConfirm={aoTirar}
      />
    </section>
  );
}
