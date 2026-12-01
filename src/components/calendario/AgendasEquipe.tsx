import { useMemo, useState } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { ColegaAgenda } from "@/hooks/useGoogleAgenda";
import { cn } from "@/lib/utils";
import { type ColegaSelecionado, PALETA_COLEGAS } from "./agendaColegas";

interface AgendasEquipeProps {
  /** Colegas que deixam a agenda visível (o seletor oferece os que ainda não foram adicionados). */
  disponiveis: ColegaAgenda[];
  selecionados: ColegaSelecionado[];
  onAdicionar: (colega: ColegaAgenda) => void;
  onRemover: (usuarioId: string) => void;
  onToggle: (usuarioId: string, visivel: boolean) => void;
  /** Layout em linha (celular), sem o título de seção. */
  compacto?: boolean;
}

/** "Agendas da equipe": adicionar pessoa, cor por pessoa e mostrar/ocultar, como no Google Agenda. */
export function AgendasEquipe({
  disponiveis,
  selecionados,
  onAdicionar,
  onRemover,
  onToggle,
  compacto = false,
}: AgendasEquipeProps) {
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState("");

  const opcoes = useMemo(() => {
    const ja = new Set(selecionados.map((s) => s.usuarioId));
    const termo = busca.trim().toLowerCase();
    return disponiveis.filter((c) => !ja.has(c.usuarioId) && c.nome.toLowerCase().includes(termo));
  }, [disponiveis, selecionados, busca]);

  const modoDe = (id: string) => disponiveis.find((c) => c.usuarioId === id)?.compartilhamento;

  return (
    <div className="space-y-1.5">
      {!compacto && (
        <h3 className="text-2xs font-medium uppercase tracking-[0.08em] text-muted-foreground">Agendas da equipe</h3>
      )}

      <Popover open={aberto} onOpenChange={setAberto}>
        <PopoverTrigger asChild>
          <Button variant="outline" size="sm" className="h-9 w-full justify-start gap-2 text-muted-foreground">
            <Plus className="h-4 w-4" />
            Adicionar pessoa
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" collisionPadding={12} className="w-72 max-w-[calc(100vw-2rem)] p-2">
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar pessoa da equipe"
            aria-label="Buscar pessoa da equipe"
            className="mb-2 h-9"
          />
          {opcoes.length === 0 ? (
            <p className="px-2 py-3 text-xs text-muted-foreground">
              {disponiveis.length === 0
                ? "Ninguém deixou a agenda visível ainda. Cada pessoa escolhe em Configurações, Integrações."
                : "Nenhuma pessoa encontrada."}
            </p>
          ) : (
            <ul className="max-h-60 overflow-y-auto">
              {opcoes.map((c) => (
                <li key={c.usuarioId}>
                  <button
                    type="button"
                    onClick={() => {
                      onAdicionar(c);
                      setBusca("");
                      setAberto(false);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded px-2 py-2 text-left text-sm hover:bg-muted"
                  >
                    <span className="truncate">{c.nome}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {c.compartilhamento === "detalhes" ? "título" : "só ocupado"}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </PopoverContent>
      </Popover>

      {selecionados.length > 0 && (
        <ul className={cn(compacto ? "flex flex-wrap gap-x-4" : "space-y-0.5")} aria-label="Agendas da equipe">
          {selecionados.map((c) => (
            <li key={c.usuarioId} className="group flex items-center gap-2 py-1">
              <Checkbox
                id={`colega-${c.usuarioId}`}
                checked={c.visivel}
                onCheckedChange={(v) => onToggle(c.usuarioId, v === true)}
                aria-label={`Mostrar a agenda de ${c.nome}`}
              />
              <span aria-hidden className={cn("h-2.5 w-2.5 shrink-0 rounded-full", PALETA_COLEGAS[c.cor].swatch)} />
              <label
                htmlFor={`colega-${c.usuarioId}`}
                className="min-w-0 flex-1 cursor-pointer truncate text-sm text-ink"
              >
                {c.nome}
                {modoDe(c.usuarioId) === undefined && (
                  <span className="ml-1 text-xs text-muted-foreground">(deixou de compartilhar)</span>
                )}
              </label>
              <button
                type="button"
                onClick={() => onRemover(c.usuarioId)}
                aria-label={`Tirar ${c.nome} da agenda`}
                className="rounded p-0.5 text-muted-foreground opacity-0 hover:text-ink focus-visible:opacity-100 group-hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
