import { useState } from "react";
import {
  IconActivity,
  IconDots,
  IconEdit,
  IconInbox,
  IconPencil,
  IconPin,
  IconPinnedOff,
  IconSearch,
  IconSettingsAutomation,
  IconTrash,
} from "@tabler/icons-react";
import { iconePainel, itemPainel, TITULO_GRUPO } from "@/components/menu/estilos";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { agrupar, type Conversa, SEM_TITULO } from "./conversas";
import { useApagarConversa, useConversas, useMudarConversa } from "./useConversas";

export type Aba = "conversar" | "servicos" | "pendencias" | "historico";

const SECOES = [
  { id: "pendencias", rotulo: "Pendências", icone: IconInbox },
  { id: "servicos", rotulo: "Serviços", icone: IconSettingsAutomation },
  { id: "historico", rotulo: "Registro do que foi feito", icone: IconActivity },
] as const;

type Props = {
  aba: Aba;
  onAba: (aba: Aba) => void;
  numPendencias: number;
  /** Conversa aberta agora. */
  atual?: string;
  onAbrir: (id: string) => void;
  onNova: () => void;
  /** A conversa aberta foi apagada. */
  onApagada: (id: string) => void;
};

/** Histórico de conversas e seções de Agentes: no menu lateral do computador e na gaveta do celular. */
export function PainelConversas({ aba, onAba, numPendencias, atual, onAbrir, onNova, onApagada }: Props) {
  const { data, isLoading, isError, refetch } = useConversas();
  const [busca, setBusca] = useState("");
  const [apagando, setApagando] = useState<Conversa | null>(null);
  const apagar = useApagarConversa();
  const grupos = agrupar(data ?? [], busca);

  return (
    <nav aria-label="Conversas com os agentes" className="flex min-h-full flex-col">
      <Button
        variant="outline"
        data-fecha-painel
        onClick={onNova}
        className="h-9 w-full shrink-0 justify-start gap-2.5 px-2.5 max-md:h-11"
      >
        <IconEdit className="h-[18px] w-[18px]" />
        Nova conversa
      </Button>

      <div className="mt-2 space-y-px">
        {SECOES.map(({ id, rotulo, icone: Icone }) => (
          <button
            key={id}
            type="button"
            data-fecha-painel
            aria-current={aba === id ? "page" : undefined}
            onClick={() => onAba(id)}
            className={cn(itemPainel(aba === id), "w-full text-left max-md:min-h-11")}
          >
            <Icone className={iconePainel(aba === id)} />
            <span className="flex-1 truncate">{rotulo}</span>
            {id === "pendencias" && numPendencias > 0 && (
              <span className="text-[13px] tabular-nums text-muted-foreground">{numPendencias}</span>
            )}
          </button>
        ))}
      </div>

      <div className="relative mb-1 mt-3">
        <IconSearch className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar conversas"
          aria-label="Buscar conversas"
          className="h-9 w-full rounded-md border border-black/10 bg-transparent pl-8 pr-2 text-sm text-ink outline-hidden transition-colors placeholder:text-muted-foreground focus:border-black/25 focus:bg-card max-md:h-11 max-md:text-base"
        />
      </div>

      {isLoading ? (
        <div className="space-y-3 px-2.5 pt-4" aria-hidden="true">
          {["w-4/5", "w-3/5", "w-11/12", "w-2/3"].map((w) => (
            <Skeleton key={w} className={cn("h-4", w)} />
          ))}
        </div>
      ) : isError ? (
        <div className="px-2.5 pt-3 text-[13px] text-muted-foreground">
          <p>Não foi possível carregar as conversas.</p>
          <button type="button" onClick={() => void refetch()} className="mt-1 underline underline-offset-2">
            Tentar de novo
          </button>
        </div>
      ) : grupos.length === 0 ? (
        <p className="px-2.5 pt-3 text-[13px] text-muted-foreground">
          {busca.trim() ? "Nenhuma conversa com esse nome." : "Suas conversas ficam guardadas aqui."}
        </p>
      ) : (
        grupos.map((g) => (
          <section key={g.rotulo} aria-label={g.rotulo} className="pb-2">
            <h3 className={TITULO_GRUPO}>{g.rotulo}</h3>
            <ul className="space-y-px">
              {g.conversas.map((c) => (
                <Item
                  key={c.id}
                  conversa={c}
                  ativo={aba === "conversar" && c.id === atual}
                  onAbrir={() => onAbrir(c.id)}
                  onApagar={() => setApagando(c)}
                />
              ))}
            </ul>
          </section>
        ))
      )}

      <ConfirmDialog
        open={apagando !== null}
        onOpenChange={(aberto) => !aberto && setApagando(null)}
        title="Apagar conversa"
        itemName={apagando?.titulo ?? SEM_TITULO}
        description="As mensagens somem do histórico. O que os agentes já criaram na Pilar continua no lugar."
        confirmText="Apagar"
        variant="destructive"
        onConfirm={() => {
          if (!apagando) return;
          apagar.mutate(apagando.id);
          onApagada(apagando.id);
        }}
      />
    </nav>
  );
}

function Item({
  conversa,
  ativo,
  onAbrir,
  onApagar,
}: {
  conversa: Conversa;
  ativo: boolean;
  onAbrir: () => void;
  onApagar: () => void;
}) {
  const titulo = conversa.titulo ?? SEM_TITULO;
  const [renomeando, setRenomeando] = useState(false);
  const mudar = useMudarConversa();

  if (renomeando) {
    const salvar = (novo: string) => {
      setRenomeando(false);
      const limpo = novo.trim().slice(0, 80);
      if (limpo && limpo !== titulo) mudar.mutate({ id: conversa.id, titulo: limpo });
    };
    return (
      <li>
        <input
          autoFocus
          data-renomeando
          defaultValue={titulo}
          aria-label="Novo nome da conversa"
          maxLength={80}
          onFocus={(e) => e.target.select()}
          onBlur={(e) => salvar(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") {
              e.preventDefault(); // só desiste do nome: o painel continua aberto
              e.currentTarget.value = titulo;
              e.currentTarget.blur();
            }
          }}
          className="h-9 w-full rounded-md border border-black/25 bg-card px-2.5 text-sm text-ink outline-hidden max-md:h-11 max-md:text-base"
        />
      </li>
    );
  }

  return (
    <li
      className={cn(
        "group/conversa flex items-center rounded-control transition-colors",
        ativo ? "bg-brand-soft" : "hover:bg-black/5"
      )}
    >
      <button
        type="button"
        data-fecha-painel
        onClick={onAbrir}
        aria-current={ativo ? "page" : undefined}
        title={titulo}
        className={cn(
          "min-h-9 min-w-0 flex-1 truncate rounded-control pl-2.5 text-left text-sm focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring max-md:min-h-11",
          ativo ? "font-medium text-ink" : "text-ink-soft"
        )}
      >
        {titulo}
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`Opções de ${titulo}`}
            className="grid h-9 w-8 shrink-0 place-items-center rounded-control text-muted-foreground transition-opacity hover:text-ink focus-visible:opacity-100 data-[state=open]:opacity-100 max-md:h-11 max-md:w-11 md:opacity-0 md:group-hover/conversa:opacity-100"
          >
            <IconDots className="h-[18px] w-[18px]" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" onCloseAutoFocus={(e) => e.preventDefault()}>
          <DropdownMenuItem
            className="gap-2.5"
            onSelect={() =>
              mudar.mutate({ id: conversa.id, fixada_em: conversa.fixada_em ? null : new Date().toISOString() })
            }
          >
            {conversa.fixada_em ? <IconPinnedOff className="h-4 w-4" /> : <IconPin className="h-4 w-4" />}
            {conversa.fixada_em ? "Desafixar" : "Fixar"}
          </DropdownMenuItem>
          {/* Depois de o menu sair: senão ele devolve o foco e fecha o campo na hora. */}
          <DropdownMenuItem className="gap-2.5" onSelect={() => setTimeout(() => setRenomeando(true), 0)}>
            <IconPencil className="h-4 w-4" />
            Renomear
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="gap-2.5 text-danger-strong focus:text-danger-strong" onSelect={onApagar}>
            <IconTrash className="h-4 w-4" />
            Apagar
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}
