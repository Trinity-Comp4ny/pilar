import { useId, useState } from "react";
import { FormDialog } from "@/components/FormDialog";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatDecimal } from "@/lib/format";
import { useBriefingDoLead, useRascunhoEscopo } from "../../hooks/useRascunhoEscopo";
import { MAX_BRIEFING, MIN_BRIEFING, type ItemDoRascunho, type RascunhoDeEscopo } from "../../lib/rascunhoEscopo";

/** Do briefing ao escopo (SPEC 207): a pessoa confere o texto, manda ler e escolhe o que entra. */
export function RascunhoEscopoDialog({
  leadId,
  fluxoId,
  onFechar,
  onUsar,
}: {
  leadId: string | null;
  fluxoId: string | null;
  onFechar: () => void;
  onUsar: (itens: ItemDoRascunho[], rascunho: RascunhoDeEscopo) => void;
}) {
  const id = useId();
  const doLead = useBriefingDoLead(leadId, true);
  const ler = useRascunhoEscopo();
  const [digitado, setDigitado] = useState<string | null>(null);
  const [fora, setFora] = useState<Set<string>>(new Set());
  const texto = digitado ?? doLead.data ?? "";
  const r = ler.data;
  const escolhidos = r?.itens.filter((i) => !fora.has(i.nome)) ?? [];
  const temItens = !!r && r.itens.length > 0;

  const alternar = (nome: string) =>
    setFora((atual) => {
      const novo = new Set(atual);
      if (!novo.delete(nome)) novo.add(nome);
      return novo;
    });
  const mudarTexto = (valor: string) => {
    setDigitado(valor);
    // Texto novo pede leitura nova: a anterior já não corresponde a ele.
    if (r || ler.isError) {
      ler.reset();
      setFora(new Set());
    }
  };

  return (
    <FormDialog
      open
      onOpenChange={(aberto) => !aberto && onFechar()}
      forma="painel"
      title="Escopo pelo briefing"
      description="Separa o que o cliente pediu em disciplinas. Preço e prazo ficam com você. Usa créditos de IA."
      submitLabel={temItens ? `Usar ${escolhidos.length} no escopo` : "Ler briefing"}
      isPending={ler.isPending}
      submitDisabled={temItens ? escolhidos.length === 0 : texto.trim().length < MIN_BRIEFING}
      onSubmit={() => {
        if (r && temItens) onUsar(escolhidos, r);
        else ler.mutate({ briefing: texto, fluxoId });
      }}
    >
      <div className="space-y-5">
        <div className="space-y-1.5">
          <Label htmlFor={`${id}b`}>O que o cliente pediu</Label>
          {leadId && doLead.isLoading ? (
            <Esqueleto forma="lista" linhas={3} label="Buscando o histórico do lead" />
          ) : (
            <Textarea
              id={`${id}b`}
              rows={temItens ? 4 : 9}
              maxLength={MAX_BRIEFING}
              value={texto}
              disabled={ler.isPending}
              onChange={(e) => mudarTexto(e.target.value)}
              placeholder="Cole a conversa, o e-mail ou as anotações da reunião"
            />
          )}
          {doLead.data && digitado === null && (
            <p className="text-xs text-muted-foreground">Veio das anotações do lead. Tire o que não interessa.</p>
          )}
          {doLead.isError && (
            <p className="text-xs text-muted-foreground">
              Não consegui buscar as anotações do lead. Cole o texto aqui.
            </p>
          )}
        </div>

        {ler.isPending && <Esqueleto forma="lista" linhas={3} label="Lendo o briefing" />}
        {ler.isError && (
          <p role="alert" className="text-sm text-danger-strong">
            {ler.error.message}
          </p>
        )}

        {r && !temItens && (
          <p role="status" className="text-sm">
            Não achei nenhum serviço pedido neste texto. Complete o que o cliente quer e leia de novo.
          </p>
        )}
        {temItens && (
          <section aria-label="Itens encontrados" className="space-y-2">
            <h3 className="text-sm font-semibold">Itens encontrados</h3>
            <ul className="divide-y divide-border rounded-lg border border-border">
              {r.itens.map((i, n) => (
                <li key={i.nome} className="flex items-start gap-3 p-3">
                  <Checkbox
                    id={`${id}i${n}`}
                    className="mt-0.5"
                    checked={!fora.has(i.nome)}
                    onCheckedChange={() => alternar(i.nome)}
                  />
                  <label htmlFor={`${id}i${n}`} className="min-w-0 flex-1 cursor-pointer space-y-1 text-sm">
                    <span className="block font-medium">{i.nome}</span>
                    {i.entregaveis.length > 0 && (
                      <span className="block text-muted-foreground">{i.entregaveis.join(", ")}</span>
                    )}
                    <q className="block text-xs text-muted-foreground">{i.trecho}</q>
                  </label>
                </li>
              ))}
            </ul>
          </section>
        )}
        {temItens && (r.local || r.area_m2) && (
          <p className="text-sm text-muted-foreground">
            {[r.local, r.area_m2 && `${formatDecimal(r.area_m2)} m²`].filter(Boolean).join(" · ")}. Entra na proposta se
            o campo estiver vazio.
          </p>
        )}
        {r && r.perguntas.length > 0 && (
          <section aria-label="Falta perguntar ao cliente" className="space-y-2">
            <h3 className="text-sm font-semibold">Falta perguntar ao cliente</h3>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {r.perguntas.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </FormDialog>
  );
}
