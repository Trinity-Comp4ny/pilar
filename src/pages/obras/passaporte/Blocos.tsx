import { useState, type ReactNode } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { RowActions } from "@/components/data/RowActions";
import { ListaViva } from "@/components/motion/ListaViva";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/lib/format";
import { getSafeErrorMessage } from "@/lib/safeError";
import type { DadosPassaporte, FotoPassaporte, ItemPassaporte, TipoItem } from "@/lib/passaporte/conteudo";
import { EscolherFotos } from "./EscolherFotos";
import { ItemDialog } from "./ItemDialog";
import { useFotosAssinadas, type EdicaoDoPassaporte } from "./useEditarPassaporte";

export function Bloco({ titulo, acoes, children }: { titulo: string; acoes?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={titulo} className="space-y-3 rounded-xl border border-border bg-card p-4">
      <header className="flex min-h-8 flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink">{titulo}</h3>
        {acoes && <div className="flex flex-wrap gap-2">{acoes}</div>}
      </header>
      {children}
    </section>
  );
}

const Vazio = ({ children }: { children: ReactNode }) => <p className="text-sm text-muted-foreground">{children}</p>;

const TITULO: Record<TipoItem, string> = {
  equipe: "Quem fez",
  material: "Materiais usados",
  garantia: "Garantias",
  manutencao: "Manutenção",
};

function detalheDoItem(i: ItemPassaporte): string {
  const partes: Record<TipoItem, (string | null)[]> = {
    equipe: [i.responsavel, i.contato],
    material: [i.onde, i.referencia],
    garantia: [i.responsavel, i.vale_ate && `até ${formatDate(i.vale_ate)}`],
    manutencao: [i.frequencia],
  };
  return partes[i.tipo as TipoItem].filter(Boolean).join(" · ");
}

interface BlocoDeItensProps {
  tipo: TipoItem;
  ambienteId: string | null;
  dados: DadosPassaporte;
  edicao: EdicaoDoPassaporte;
  canEdit: boolean;
  vazio: string;
  acaoExtra?: ReactNode;
}

export function BlocoDeItens({ tipo, ambienteId, dados, edicao, canEdit, vazio, acaoExtra }: BlocoDeItensProps) {
  const [editando, setEditando] = useState<ItemPassaporte | "novo" | null>(null);
  const [apagando, setApagando] = useState<ItemPassaporte | null>(null);
  const itens = dados.itens.filter((i) => i.tipo === tipo && i.ambiente_id === ambienteId);

  const apagar = async () => {
    if (!apagando) return;
    try {
      await edicao.excluir.mutateAsync({ tabela: "obra_passaporte_item", id: apagando.id });
      setApagando(null);
    } catch (e) {
      toast.error("Não foi possível excluir", { description: getSafeErrorMessage(e, "Tente de novo.") });
    }
  };

  return (
    <Bloco
      titulo={TITULO[tipo]}
      acoes={
        canEdit && (
          <>
            {acaoExtra}
            <Button variant="outline" size="sm" onClick={() => setEditando("novo")}>
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Adicionar
            </Button>
          </>
        )
      }
    >
      {itens.length === 0 ? (
        <Vazio>{vazio}</Vazio>
      ) : (
        <ListaViva as="ul" className="divide-y divide-border">
          {itens.map((i) => (
            <li key={i.id} className="flex items-center gap-2 py-2 first:pt-0 last:pb-0">
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm text-ink">{i.titulo}</p>
                {detalheDoItem(i) && <p className="break-words text-xs text-muted-foreground">{detalheDoItem(i)}</p>}
              </div>
              {canEdit && (
                <RowActions
                  label={i.titulo}
                  actions={[
                    { label: "Editar", icon: Pencil, onClick: () => setEditando(i) },
                    { label: "Excluir", icon: Trash2, onClick: () => setApagando(i), destructive: true },
                  ]}
                />
              )}
            </li>
          ))}
        </ListaViva>
      )}
      {editando && (
        <ItemDialog
          tipo={tipo}
          ambienteId={ambienteId}
          item={editando === "novo" ? null : editando}
          edicao={edicao}
          onFechar={() => setEditando(null)}
        />
      )}
      <ConfirmDialog
        open={!!apagando}
        onOpenChange={(v) => !v && setApagando(null)}
        onConfirm={() => void apagar()}
        title="Excluir do passaporte?"
        itemName={apagando?.titulo}
        description="Sai do próximo PDF. O que já foi baixado não muda."
        confirmText="Excluir"
        loading={edicao.excluir.isPending}
        keepOpen
      />
    </Bloco>
  );
}

interface BlocoDeFotosProps {
  obraId: string;
  ambienteId: string;
  ambienteNome: string;
  dados: DadosPassaporte;
  edicao: EdicaoDoPassaporte;
  canEdit: boolean;
}

export function BlocoDeFotos({ obraId, ambienteId, ambienteNome, dados, edicao, canEdit }: BlocoDeFotosProps) {
  const [escolhendo, setEscolhendo] = useState(false);
  const fotos = dados.fotos.filter((f) => f.ambiente_id === ambienteId);
  const { data: urls } = useFotosAssinadas(fotos.map((f) => f.path));
  const falhou = (oQue: string) => (e: unknown) =>
    toast.error(oQue, { description: getSafeErrorMessage(e, "Tente de novo.") });

  const legendar = (f: FotoPassaporte, valor: string) => {
    const legenda = valor.trim() || null;
    if (legenda !== f.legenda)
      edicao.legendar.mutate({ id: f.id, legenda }, { onError: falhou("Não foi possível salvar a legenda") });
  };

  return (
    <Bloco
      titulo="O que ficou dentro da parede"
      acoes={
        canEdit && (
          <Button variant="outline" size="sm" onClick={() => setEscolhendo(true)}>
            <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Escolher fotos
          </Button>
        )
      }
    >
      {fotos.length === 0 ? (
        <Vazio>Nenhuma foto escolhida. Só entram no passaporte as que você marcar.</Vazio>
      ) : (
        <ListaViva as="ul" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {fotos.map((f) => (
            <li key={f.id} className="min-w-0 space-y-1.5">
              <div className="relative aspect-4/3 overflow-hidden rounded-md border border-border bg-surface-muted">
                {urls?.get(f.path) && (
                  <img
                    src={urls.get(f.path)}
                    alt={f.legenda ?? `Foto de ${ambienteNome}`}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                )}
                {canEdit && (
                  <Button
                    variant="outline"
                    size="icon-sm"
                    className="absolute right-1.5 top-1.5"
                    aria-label={`Tirar foto ${f.legenda ?? ""} do passaporte`}
                    title="Tirar do passaporte"
                    onClick={() =>
                      edicao.excluir.mutate(
                        { tabela: "obra_passaporte_foto", id: f.id },
                        { onError: falhou("Não foi possível tirar a foto") }
                      )
                    }
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                )}
              </div>
              {canEdit ? (
                <Input
                  key={f.legenda ?? ""}
                  defaultValue={f.legenda ?? ""}
                  maxLength={160}
                  placeholder="Legenda"
                  aria-label="Legenda da foto"
                  className="h-8 text-xs"
                  onBlur={(e) => legendar(f, e.target.value)}
                />
              ) : (
                f.legenda && <p className="text-xs text-ink-soft">{f.legenda}</p>
              )}
            </li>
          ))}
        </ListaViva>
      )}
      {escolhendo && (
        <EscolherFotos
          obraId={obraId}
          titulo={`Fotos de ${ambienteNome}`}
          usadas={fotos.map((f) => f.path)}
          onEscolher={(escolhidas) => edicao.adicionarFotos.mutateAsync({ ambienteId, fotos: escolhidas })}
          salvando={edicao.adicionarFotos.isPending}
          onFechar={() => setEscolhendo(false)}
        />
      )}
    </Bloco>
  );
}
