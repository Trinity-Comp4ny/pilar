import { useMemo, useState } from "react";
import { Check, ChevronDown, Plus } from "lucide-react";
import { Popover, PopoverContent } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { FilterTrigger } from "./FilterTrigger";

export interface MultiSelectOption {
  value: string;
  label: string;
}

interface Props {
  label: string;
  options: MultiSelectOption[];
  selected: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  className?: string;
  align?: "start" | "center" | "end";
  /** Criação de cadastro simples em rascunho; o chamador decide quando gravar. */
  create?: { label: string; onCreate: (nome: string) => void; maxLength?: number };
}

export function MultiSelectFilter({
  label,
  options,
  selected,
  onChange,
  placeholder = "Buscar…",
  className,
  align = "start",
  create,
}: Props) {
  const [open, setOpen] = useState(false);
  const [busca, setBusca] = useState("");
  const termo = busca.trim().replace(/\s+/g, " ");
  const normalizar = (s: string) => s.trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");
  const podeCriar =
    !!create &&
    termo.length > 0 &&
    termo.length <= (create.maxLength ?? 80) &&
    !options.some((o) => normalizar(o.label) === normalizar(termo));

  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const selectedLabels = useMemo(
    () => selected.map((value) => options.find((o) => o.value === value)?.label ?? "Indisponível"),
    [options, selected]
  );

  const toggle = (value: string) => {
    if (selectedSet.has(value)) onChange(selected.filter((v) => v !== value));
    else onChange([...selected, value]);
  };

  const hasSelection = selected.length > 0;
  const triggerLabel = !hasSelection
    ? label
    : selected.length === 1
      ? `${label}: ${selectedLabels[0]}`
      : `${label} (${selected.length})`;

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setBusca("");
      }}
    >
      <FilterTrigger
        active={hasSelection}
        label={label}
        accessibleName={triggerLabel}
        onClear={() => onChange([])}
        className={className}
      >
        <span className="truncate">{triggerLabel}</span>
        {!hasSelection && <ChevronDown className="h-3 w-3 opacity-60" aria-hidden />}
      </FilterTrigger>
      <PopoverContent className="w-[260px] p-0" align={align}>
        <Command>
          <CommandInput
            placeholder={placeholder}
            value={busca}
            onValueChange={setBusca}
            className="h-9"
          />
          <CommandList>
            <CommandEmpty>Nenhum resultado</CommandEmpty>
            <CommandGroup>
              {options.map((o) => {
                const checked = selectedSet.has(o.value);
                return (
                  <CommandItem
                    key={o.value}
                    value={o.value}
                    keywords={[o.label]}
                    onSelect={() => toggle(o.value)}
                    className="cursor-pointer"
                  >
                    <div
                      className={cn(
                        "mr-2 flex h-4 w-4 items-center justify-center rounded-sm border",
                        checked ? "bg-brand border-brand text-ink" : "border-input"
                      )}
                    >
                      {checked && <Check className="h-3 w-3" />}
                    </div>
                    <span className="truncate">{o.label}</span>
                  </CommandItem>
                );
              })}
              {podeCriar && create && (
                <CommandItem
                  value={`__novo__:${termo}`}
                  keywords={[termo]}
                  onSelect={() => {
                    create.onCreate(termo);
                    setBusca("");
                  }}
                  className="cursor-pointer"
                >
                  <Plus className="mr-2 h-4 w-4 shrink-0" aria-hidden />
                  <span className="min-w-0 break-words">
                    {create.label}: {termo}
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
