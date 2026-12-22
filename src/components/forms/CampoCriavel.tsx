import { useState, type Ref } from "react";
import { Check, ChevronsUpDown, Plus } from "lucide-react";
import { toast } from "sonner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { getSafeErrorMessage } from "@/lib/safeError";
import { normalizar } from "@/lib/ajudaBusca";
import { cn } from "@/lib/utils";

export interface OpcaoCriavel {
  id: string;
  nome: string;
  /** Texto curto antes do nome, como o código do centro de custo. */
  codigo?: string | null;
}

interface Props {
  value: string;
  onChange: (id: string) => void;
  opcoes: OpcaoCriavel[];
  /** Nome do campo para leitor de tela, igual ao rótulo visível. */
  ariaLabel: string;
  /** Completa a frase da criação: Adicionar "Marketing" como {comoNovo}. */
  comoNovo: string;
  /** Cria com o nome digitado e devolve o id. Sem ela, o campo só busca. */
  criar?: (nome: string) => Promise<string>;
  placeholder?: string;
  /** Texto da opção que limpa o campo, ex.: "Sem fornecedor". Sem ela, o campo não limpa. */
  semVinculo?: string;
  id?: string;
  disabled?: boolean;
  invalido?: boolean;
  descritoPor?: string;
  gatilhoRef?: Ref<HTMLButtonElement>;
  className?: string;
}

/**
 * Campo de cadastro de apoio (SPEC 197): busca enquanto a pessoa digita e, se o nome não
 * existe, cria ali mesmo e já deixa escolhido. Renomear, juntar e excluir ficam em
 * Configurações > Cadastros.
 */
export function CampoCriavel({
  value,
  onChange,
  opcoes,
  ariaLabel,
  comoNovo,
  criar,
  placeholder = "Buscar ou criar",
  semVinculo,
  id,
  disabled,
  invalido,
  descritoPor,
  gatilhoRef,
  className,
}: Props) {
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState("");
  const [criando, setCriando] = useState(false);
  // O que nasceu aqui aparece na hora, antes de a lista do servidor voltar com ele.
  const [criados, setCriados] = useState<OpcaoCriavel[]>([]);

  const todas = [...opcoes, ...criados.filter((c) => !opcoes.some((o) => o.id === c.id))];
  const atual = todas.find((o) => o.id === value);
  const nome = busca.trim().replace(/\s+/g, " ");
  const termo = normalizar(nome);
  const achadas = termo ? todas.filter((o) => normalizar(`${o.codigo ?? ""} ${o.nome}`).includes(termo)) : todas;
  const jaExiste = todas.some((o) => normalizar(o.nome.trim()) === termo);
  const podeCriar = !!criar && !!nome && !jaExiste;

  const mudarAberto = (abrir: boolean) => {
    setAberto(abrir);
    if (!abrir) setBusca("");
  };

  const escolher = (novo: string) => {
    onChange(novo);
    mudarAberto(false);
  };

  const adicionar = async () => {
    if (!criar || criando) return;
    setCriando(true);
    try {
      const novoId = await criar(nome);
      setCriados((antes) => [...antes.filter((c) => c.id !== novoId), { id: novoId, nome }]);
      escolher(novoId);
    } catch (e) {
      toast.error(`Não foi possível adicionar "${nome}"`, {
        description: getSafeErrorMessage(e, "Tente de novo em instantes."),
      });
    } finally {
      setCriando(false);
    }
  };

  return (
    <Popover open={aberto} onOpenChange={mudarAberto} modal>
      <PopoverTrigger asChild>
        <button
          type="button"
          id={id}
          ref={gatilhoRef}
          role="combobox"
          aria-expanded={aberto}
          aria-label={atual ? `${ariaLabel}: ${atual.nome}` : ariaLabel}
          aria-invalid={invalido || undefined}
          aria-describedby={descritoPor}
          disabled={disabled}
          className={cn(
            "flex h-9 w-full items-center justify-between gap-2 rounded-control border border-input bg-background px-3 text-left text-sm",
            "focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
            invalido && "border-destructive focus-visible:ring-destructive",
            className
          )}
        >
          <span className={cn("truncate", !atual && "text-muted-foreground")}>
            {atual ? <RotuloOpcao opcao={atual} /> : placeholder}
          </span>
          <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-64 p-0">
        <Command shouldFilter={false} label={ariaLabel}>
          <CommandInput
            value={busca}
            onValueChange={setBusca}
            placeholder={criar ? "Buscar ou digitar um novo" : "Buscar"}
            maxLength={120}
            className="h-9 text-sm"
          />
          <CommandList className="max-h-64">
            {achadas.length === 0 && !podeCriar && (
              <p className="px-3 py-4 text-center text-sm text-muted-foreground">
                {criar && !nome ? "Nada cadastrado ainda. Digite o nome para adicionar." : "Nada com esse nome."}
              </p>
            )}
            <CommandGroup>
              {semVinculo && !termo && (
                <CommandItem value="__sem__" onSelect={() => escolher("")} className="text-muted-foreground">
                  {semVinculo}
                </CommandItem>
              )}
              {achadas.map((o) => (
                <CommandItem key={o.id} value={o.id} onSelect={() => escolher(o.id)} className="gap-2">
                  <span className="truncate">
                    <RotuloOpcao opcao={o} />
                  </span>
                  {o.id === value && <Check className="ml-auto h-3.5 w-3.5 shrink-0" aria-hidden />}
                </CommandItem>
              ))}
              {podeCriar && (
                <CommandItem value="__novo__" onSelect={() => void adicionar()} disabled={criando} className="gap-2">
                  <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  <span className="min-w-0 wrap-break-word">
                    {criando ? "Adicionando" : "Adicionar"} <strong className="font-medium">"{nome}"</strong> como{" "}
                    {comoNovo}
                  </span>
                </CommandItem>
              )}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

function RotuloOpcao({ opcao }: { opcao: OpcaoCriavel }) {
  return (
    <>
      {opcao.codigo && <span className="text-muted-foreground">{opcao.codigo} · </span>}
      {opcao.nome}
    </>
  );
}
