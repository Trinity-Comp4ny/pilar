import { useEffect, useId, useState } from "react";
import { MoneyInput } from "@/components/forms/MoneyInput";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { parseCurrencyString } from "@/lib/currencyUtils";
import { formatCurrency } from "@/lib/format";
import type { AdicionalFolha } from "../types";

export function AdicionaisFolha({
  items,
  onChange,
}: {
  items: AdicionalFolha[];
  onChange?: (items: AdicionalFolha[]) => void;
}) {
  if (!items.length && !onChange) return null;

  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold">Adicionais</h3>
      {items.map((item, index) => (
        <div key={index} className="flex flex-wrap items-start justify-between gap-2 rounded border border-border p-2">
          <div className="min-w-0 flex-1 break-words text-sm">
            <p>{item.motivo}</p>
            {item.projeto_nome && <p className="text-xs text-muted-foreground">{item.projeto_nome}</p>}
          </div>
          <span className="text-sm font-medium">{formatCurrency(item.valor)}</span>
          {onChange && (
            <Button
              type="button"
              size="xs"
              variant="ghost"
              aria-label={`Remover adicional: ${item.motivo}`}
              onClick={() => onChange(items.filter((_, itemIndex) => itemIndex !== index))}
            >
              Remover
            </Button>
          )}
        </div>
      ))}
      {onChange && <NovoAdicional onAdd={(item) => onChange([...items, item])} />}
    </section>
  );
}

function NovoAdicional({ onAdd }: { onAdd: (item: AdicionalFolha) => void }) {
  const id = useId();
  const [motivo, setMotivo] = useState("");
  const [valor, setValor] = useState("");
  const [projetoId, setProjetoId] = useState("nenhum");
  const [projetos, setProjetos] = useState<{ id: string; nome: string }[]>([]);
  const [projetosIndisponiveis, setProjetosIndisponiveis] = useState(false);
  const valorNumerico = parseCurrencyString(valor);
  const podeAdicionar = motivo.trim().length > 0 && Number.isFinite(valorNumerico) && valorNumerico > 0;

  useEffect(() => {
    let ativo = true;
    async function carregarProjetos() {
      const { data, error } = await supabase.from("projetos").select("id, nome").is("deleted_at", null).order("nome");
      if (!ativo) return;
      setProjetosIndisponiveis(Boolean(error));
      setProjetos(data ?? []);
    }
    void carregarProjetos();
    return () => {
      ativo = false;
    };
  }, []);

  function adicionar() {
    if (!podeAdicionar) return;
    const projeto = projetos.find((item) => item.id === projetoId);
    onAdd({
      motivo: motivo.trim(),
      valor: valorNumerico,
      ...(projeto && { projeto_id: projeto.id, projeto_nome: projeto.nome }),
    });
    setMotivo("");
    setValor("");
    setProjetoId("nenhum");
  }

  return (
    <div className="space-y-3 rounded border border-border p-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_8rem]">
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-motivo`}>Motivo</Label>
          <Input
            id={`${id}-motivo`}
            value={motivo}
            maxLength={200}
            onChange={(event) => setMotivo(event.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-valor`}>Valor adicional</Label>
          <MoneyInput id={`${id}-valor`} value={valor} onChange={setValor} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-projeto`}>Projeto (opcional)</Label>
        <Select value={projetoId} onValueChange={setProjetoId}>
          <SelectTrigger id={`${id}-projeto`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="nenhum">Sem projeto</SelectItem>
            {projetos.map((projeto) => (
              <SelectItem key={projeto.id} value={projeto.id}>
                {projeto.nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {projetosIndisponiveis && (
          <p className="text-xs text-muted-foreground">Não foi possível carregar os projetos.</p>
        )}
      </div>
      <Button type="button" variant="outline" size="sm" onClick={adicionar} disabled={!podeAdicionar}>
        Adicionar à folha
      </Button>
    </div>
  );
}
