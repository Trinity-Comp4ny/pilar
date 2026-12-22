import { useEffect, useState } from "react";
import { CheckCheck, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { RowActions } from "@/components/data/RowActions";
import { FormDialog } from "@/components/FormDialog";
import { PontoStatus } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ListaViva } from "@/components/motion/ListaViva";
import { quandoFecha, situacaoDoPedido } from "@/lib/antesDeFechar";
import {
  useAntesDeFechar,
  useExcluirPedido,
  useSalvarPedido,
  type DadosDoPedido,
  type PedidoDaObra,
} from "@/pages/obras/hooks/useAntesDeFechar";

const VAZIO = { o_que: "", onde: "", mostrar: "", fecha_em: "", fotos_minimas: "3" };

/**
 * O que vai sumir atrás do reboco, do forro ou do piso (SPEC 195). O pedido aparece no Pilar
 * Campo de quem está na obra, e a foto tirada ali entra aqui sozinha.
 */
export function AntesDeFechar({ obraId, canEdit }: { obraId: string; canEdit: boolean }) {
  const { data: pedidos = [], isError } = useAntesDeFechar(obraId);
  const salvar = useSalvarPedido(obraId);
  const excluir = useExcluirPedido(obraId);
  const [editando, setEditando] = useState<PedidoDaObra | "novo" | null>(null);
  const [apagando, setApagando] = useState<PedidoDaObra | null>(null);

  const abertos = pedidos.filter((p) => !p.fechado_em);
  const fechados = pedidos.filter((p) => p.fechado_em);
  if (!canEdit && pedidos.length === 0) return null;

  const marcar = (p: PedidoDaObra, fechado: boolean) =>
    salvar.mutate(
      { id: p.id, fechado_em: fechado ? new Date().toISOString() : null },
      { onError: () => toast.error("Não deu para mudar o pedido", { description: "Tente de novo." }) }
    );

  const apagar = async () => {
    if (!apagando) return;
    try {
      await excluir.mutateAsync(apagando.id);
      toast.success("Pedido apagado");
      setApagando(null);
    } catch {
      toast.error("Não deu para apagar o pedido", { description: "Tente de novo." });
    }
  };

  return (
    <section aria-labelledby="antes-fechar" className="space-y-3 rounded-xl border border-border bg-card p-4">
      <header className="flex items-center justify-between gap-2">
        <h3 id="antes-fechar" className="text-sm font-semibold text-ink">
          Antes de fechar
        </h3>
        {canEdit && (
          <Button variant="outline" size="sm" onClick={() => setEditando("novo")}>
            <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Pedir foto
          </Button>
        )}
      </header>

      {isError ? (
        <p role="alert" className="text-sm text-danger-mid">
          Não deu para carregar os pedidos de foto.
        </p>
      ) : abertos.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {fechados.length > 0
            ? "Nada esperando foto agora."
            : "Peça foto da tubulação e da elétrica antes do reboco. O pedido aparece no Pilar Campo."}
        </p>
      ) : (
        <ListaViva as="ul" className="divide-y divide-border">
          {abertos.map((p) => {
            const s = situacaoDoPedido(p);
            return (
              <li key={p.id} className="flex items-start gap-2 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-ink">{p.o_que}</p>
                  <p className="text-xs text-muted-foreground">
                    {[p.onde, quandoFecha(p.fecha_em)].filter(Boolean).join(" · ") || "Sem data para fechar"}
                  </p>
                  <PontoStatus tom={s.tom} className="mt-1 text-xs">
                    {s.rotulo}
                  </PontoStatus>
                </div>
                {canEdit && s.completo && (
                  <Button variant="outline" size="sm" onClick={() => marcar(p, true)} disabled={salvar.isPending}>
                    Pode fechar
                  </Button>
                )}
                {canEdit && (
                  <RowActions
                    label={p.o_que}
                    actions={[
                      { label: "Editar", icon: Pencil, onClick: () => setEditando(p) },
                      {
                        label: "Fechar sem as fotos",
                        icon: CheckCheck,
                        onClick: () => marcar(p, true),
                        hidden: s.completo,
                      },
                      { label: "Excluir", icon: Trash2, onClick: () => setApagando(p), destructive: true },
                    ]}
                  />
                )}
              </li>
            );
          })}
        </ListaViva>
      )}

      {fechados.length > 0 && (
        <details className="border-t border-border pt-3 text-sm">
          <summary className="cursor-pointer text-muted-foreground">
            {fechados.length === 1 ? "1 já fechado" : `${fechados.length} já fechados`}
          </summary>
          <ul className="mt-2 space-y-2">
            {fechados.map((p) => (
              <li key={p.id} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-ink-soft">
                  {[p.o_que, p.onde].filter(Boolean).join(" · ")}
                </span>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {p.fotos === 0 ? "sem foto" : situacaoDoPedido(p).rotulo}
                </span>
                {canEdit && (
                  <RowActions
                    label={p.o_que}
                    actions={[
                      { label: "Reabrir", icon: RotateCcw, onClick: () => marcar(p, false) },
                      { label: "Excluir", icon: Trash2, onClick: () => setApagando(p), destructive: true },
                    ]}
                  />
                )}
              </li>
            ))}
          </ul>
        </details>
      )}

      <PedidoDialog
        pedido={editando}
        onFechar={() => setEditando(null)}
        salvando={salvar.isPending}
        onSalvar={async (dados) => {
          try {
            await salvar.mutateAsync(editando && editando !== "novo" ? { id: editando.id, ...dados } : dados);
            toast.success(editando === "novo" ? "Pedido feito" : "Pedido atualizado", {
              description: editando === "novo" ? "Já aparece no Pilar Campo desta obra." : undefined,
            });
            setEditando(null);
          } catch {
            toast.error("Não deu para salvar o pedido", { description: "Tente de novo." });
          }
        }}
      />

      <ConfirmDialog
        open={!!apagando}
        onOpenChange={(v) => !v && setApagando(null)}
        onConfirm={() => void apagar()}
        title="Excluir este pedido?"
        itemName={apagando?.o_que}
        description="As fotos já tiradas continuam no diário da obra."
        confirmText="Excluir"
        variant="destructive"
        loading={excluir.isPending}
      />
    </section>
  );
}

function PedidoDialog({
  pedido,
  onFechar,
  onSalvar,
  salvando,
}: {
  pedido: PedidoDaObra | "novo" | null;
  onFechar: () => void;
  onSalvar: (dados: DadosDoPedido) => Promise<void>;
  salvando: boolean;
}) {
  const [form, setForm] = useState(VAZIO);

  useEffect(() => {
    if (pedido === "novo") setForm(VAZIO);
    else if (pedido)
      setForm({
        o_que: pedido.o_que,
        onde: pedido.onde ?? "",
        mostrar: pedido.mostrar ?? "",
        fecha_em: pedido.fecha_em ?? "",
        fotos_minimas: String(pedido.fotos_minimas),
      });
  }, [pedido]);

  const mudar = (campo: keyof typeof VAZIO) => (valor: string) => setForm((f) => ({ ...f, [campo]: valor }));
  const quantas = Number(form.fotos_minimas);
  const quantasOk = Number.isInteger(quantas) && quantas >= 1 && quantas <= 12;

  return (
    <FormDialog
      open={!!pedido}
      onOpenChange={(v) => !v && onFechar()}
      size="sm"
      title={pedido === "novo" ? "Pedir foto antes de fechar" : "Editar pedido"}
      description="Quem está na obra vê o pedido no Pilar Campo e fotografa por ali."
      submitLabel={pedido === "novo" ? "Pedir" : "Salvar"}
      isPending={salvando}
      submitDisabled={!form.o_que.trim() || !quantasOk}
      onSubmit={() =>
        void onSalvar({
          o_que: form.o_que.trim(),
          onde: form.onde.trim() || null,
          mostrar: form.mostrar.trim() || null,
          fecha_em: form.fecha_em || null,
          fotos_minimas: quantas,
        })
      }
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="af-oque">O que vai fechar *</Label>
          <Input
            id="af-oque"
            value={form.o_que}
            onChange={(e) => mudar("o_que")(e.target.value)}
            placeholder="Ex: Parede da pia"
            maxLength={120}
            autoFocus
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="af-onde">Onde</Label>
          <Input
            id="af-onde"
            value={form.onde}
            onChange={(e) => mudar("onde")(e.target.value)}
            placeholder="Ex: Cozinha"
            maxLength={120}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="af-quando">Fecha em</Label>
            <DatePicker id="af-quando" value={form.fecha_em} onChange={mudar("fecha_em")} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="af-fotos">Fotos, no mínimo</Label>
            <Input
              id="af-fotos"
              type="number"
              min={1}
              max={12}
              value={form.fotos_minimas}
              onChange={(e) => mudar("fotos_minimas")(e.target.value)}
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="af-mostrar">O que precisa aparecer</Label>
          <Input
            id="af-mostrar"
            value={form.mostrar}
            onChange={(e) => mudar("mostrar")(e.target.value)}
            placeholder="Ex: tubulação de água, ponto elétrico, visão geral"
            maxLength={300}
          />
        </div>
      </div>
    </FormDialog>
  );
}
