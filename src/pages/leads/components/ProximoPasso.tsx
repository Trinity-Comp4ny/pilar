import { useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Lead, LeadUpdate } from "@/hooks/useLeads";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

type Props = {
  lead: Lead;
  canEdit: boolean;
  salvando?: boolean;
  onSalvar: (dados: LeadUpdate) => void;
  /** Registra no histórico o passo que acabou de ser feito. */
  onConcluir: (passo: string) => void;
  /** Ação ao lado das outras (ex.: marcar como perdido). */
  extra?: ReactNode;
};

/** Cartão do próximo passo no painel do lead: ver, concluir e marcar. */
export function ProximoPasso({ lead, canEdit, salvando, onSalvar, onConcluir, extra }: Props) {
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState("");
  const [dia, setDia] = useState("");
  const passo = lead.proximo_passo;
  const abrir = () => {
    setTexto(passo ?? "");
    setDia(lead.proximo_passo_em ?? "");
    setEditando(true);
  };
  const atrasado = !!lead.proximo_passo_em && new Date(`${lead.proximo_passo_em}T23:59:59`) < new Date();

  if (!passo && !canEdit) return null;
  const outras = canEdit ? extra : null;

  return (
    <section
      aria-label="Próximo passo"
      className={cn("rounded-xl border p-4", passo ? "border-brand/40 bg-brand/10" : "border-border bg-card")}
    >
      <h3 className="text-sm font-semibold">Próximo passo</h3>
      <p className="text-xs text-muted-foreground">
        O que você combinou fazer com este lead e quando. Aparece no card do quadro.
      </p>
      {editando ? (
        <form
          className="mt-3 flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            onSalvar({ proximo_passo: texto.trim() || null, proximo_passo_em: dia || null });
            setEditando(false);
          }}
        >
          <Input
            aria-label="O que fazer"
            placeholder="Ex.: ligar, visita técnica"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            className="min-w-48 flex-1"
            autoFocus
          />
          <Input
            aria-label="Quando"
            type="date"
            value={dia}
            onChange={(e) => setDia(e.target.value)}
            className="w-40"
          />
          <Button type="submit" size="sm" variant="brand" disabled={!texto.trim()} loading={salvando}>
            Salvar
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setEditando(false)}>
            Cancelar
          </Button>
        </form>
      ) : passo ? (
        <>
          <div className="mt-3 flex items-baseline justify-between gap-3">
            <p className="min-w-0 text-base font-semibold">{passo}</p>
            {lead.proximo_passo_em && (
              <p className={cn("shrink-0 text-sm tabular-nums", atrasado && "text-danger-strong")}>
                {atrasado && "Atrasado · "}
                {formatDate(lead.proximo_passo_em)}
              </p>
            )}
          </div>
          {canEdit && (
            <div className="mt-2 flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="brand"
                onClick={() => {
                  onConcluir(passo);
                  onSalvar({ proximo_passo: null, proximo_passo_em: null });
                  setTexto("");
                  setDia("");
                  setEditando(true);
                }}
              >
                <Check className="mr-1.5 h-3.5 w-3.5" /> Concluir e definir próximo
              </Button>
              <Button size="sm" variant="outline" onClick={abrir}>
                Reagendar
              </Button>
              {outras}
            </div>
          )}
        </>
      ) : (
        <div className="mt-2 flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={abrir}>
            Definir próximo passo
          </Button>
          {outras}
        </div>
      )}
    </section>
  );
}
