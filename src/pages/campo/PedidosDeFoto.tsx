import { useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { Camera } from "lucide-react";
import { toast } from "sonner";
import { PontoStatus } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { quandoFecha, situacaoDoPedido, type PedidoDeFoto } from "@/lib/antesDeFechar";
import { comprimirFoto } from "@/lib/comprimirFoto";
import { dataLocalIso } from "@/lib/registrosObra";
import { novoItemDeRegistro, type FilaRegistroItem } from "./campoRegistroFila";
import { getCampoToken } from "./useCampoAuth";

/**
 * O que o escritório pediu para fotografar antes de fechar (SPEC 195). A foto entra na mesma
 * fila dos registros: sem sinal, fica no aparelho e já conta aqui como tirada.
 */
export function PedidosDeFoto({
  accountId,
  locais,
  registrar,
}: {
  accountId: string;
  locais: FilaRegistroItem[];
  registrar: (item: FilaRegistroItem) => Promise<void>;
}) {
  const entrada = useRef<HTMLInputElement>(null);
  const alvo = useRef<string | null>(null);
  const { data: pedidos = [] } = useQuery({
    // Debaixo de "campo_registros": a sincronização da fila já refaz esta contagem.
    queryKey: ["campo_registros", accountId, "antes_fechar"],
    queryFn: async (): Promise<PedidoDeFoto[]> => {
      const token = getCampoToken();
      if (!token) return [];
      const { data, error } = await supabase.rpc("campo_listar_antes_fechar", { p_token: token });
      if (error) throw error;
      const r = data as unknown as { ok: boolean; pedidos?: PedidoDeFoto[] } | null;
      return r?.ok ? (r.pedidos ?? []) : [];
    },
    staleTime: 15_000,
  });

  const fotografar = async (file: File | undefined) => {
    const pedido = alvo.current;
    if (!file || !pedido) return;
    try {
      const blob = await comprimirFoto(file);
      await registrar(
        novoItemDeRegistro({
          data: dataLocalIso(),
          fotos: [{ blob, contentType: "image/jpeg" }],
          aceiteAudio: false,
          antesFecharId: pedido,
        })
      );
    } catch {
      toast.error("Não deu para usar essa foto", { description: "Tire outra." });
    }
  };

  if (pedidos.length === 0) return null;

  return (
    <section aria-labelledby="pedidos-foto" className="space-y-3">
      <div>
        <h2 id="pedidos-foto" className="text-base font-semibold text-ink">
          Fotografe antes de fechar
        </h2>
        <p className="text-sm text-muted-foreground">Depois de fechado, ninguém vê de novo o que está dentro.</p>
      </div>
      <input
        ref={entrada}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        aria-label="Foto do pedido"
        onChange={(e) => {
          void fotografar(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <ul className="space-y-2">
        {pedidos.map((p) => {
          const noAparelho = locais
            .filter((l) => l.antesFecharId === p.id && !l.erroDefinitivo)
            .reduce((n, l) => n + l.fotos.length, 0);
          const s = situacaoDoPedido({ ...p, fotos: p.fotos + noAparelho });
          const quando = quandoFecha(p.fecha_em);
          return (
            <li key={p.id} className="space-y-3 rounded-2xl border border-border bg-card p-4">
              <div>
                <p className="text-base font-semibold text-ink">{p.o_que}</p>
                <p className="text-sm text-muted-foreground">
                  {[p.onde, quando].filter(Boolean).join(" · ") || "Sem data para fechar"}
                </p>
                {p.mostrar && <p className="mt-1.5 text-sm text-ink">Mostre: {p.mostrar}</p>}
              </div>
              <div className="flex items-center justify-between gap-3">
                <PontoStatus tom={s.tom} className="text-sm">
                  {s.completo ? `${s.rotulo}, pode fechar` : s.rotulo}
                </PontoStatus>
                <Button
                  variant={s.completo ? "outline" : "brand"}
                  className="h-12 text-base font-semibold"
                  onClick={() => {
                    alvo.current = p.id;
                    entrada.current?.click();
                  }}
                  aria-label={`Tirar foto de ${p.o_que}`}
                >
                  <Camera className="mr-2 h-5 w-5" aria-hidden="true" />
                  Tirar foto
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
