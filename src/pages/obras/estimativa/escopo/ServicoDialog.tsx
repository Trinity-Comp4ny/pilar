import { useState } from "react";
import { FormDialog } from "@/components/FormDialog";
import { MoneyInput } from "@/components/forms/MoneyInput";
import { BusyMark } from "@/components/motion/BusyMark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { formatCurrency } from "@/lib/format";
import { formatCurrencyInput, parseCurrencyString } from "@/lib/currencyUtils";
import type { LinhaSalva } from "@/schemas/estimativaEscopo";
import type { Regime, Uf } from "@/schemas/estimativaObra";
import { TERMO_MINIMO, useBuscaSinapi, type ServicoSinapi } from "./hooks";
import { ROTULO_DA_ORIGEM } from "./rotulos";

interface Props {
  linha: LinhaSalva | null;
  etapas: string[];
  uf: Uf;
  regime: Regime;
  onFechar: () => void;
  onSalvar: (linha: LinhaSalva) => void;
}

const numero = (texto: string): number | null => {
  const v = Number(texto.trim().replace(/\./g, "").replace(",", "."));
  return texto.trim() && Number.isFinite(v) && v >= 0 ? v : null;
};

/** Adiciona ou edita um serviço: composição do SINAPI por busca, ou item escrito à mão com preço próprio. */
export function ServicoDialog({ linha, etapas, uf, regime, onFechar, onSalvar }: Props) {
  const [busca, setBusca] = useState("");
  const [servico, setServico] = useState(() => ({
    codigo: linha?.codigo,
    descricao: linha?.descricao ?? "",
    unidade: linha?.unidade ?? "",
    precoSinapi: linha?.precoSinapi ?? null,
    mesBase: linha?.mesBase,
  }));
  const [etapa, setEtapa] = useState(linha?.etapa ?? etapas.at(-1) ?? "");
  const [quantidade, setQuantidade] = useState(linha?.quantidade?.toLocaleString("pt-BR") ?? "");
  const [origem, setOrigem] = useState<LinhaSalva["origem"]>(linha?.origem ?? "informada");
  const [base, setBase] = useState(linha?.base ?? "");
  const [preco, setPreco] = useState(
    linha?.precoInformado ? formatCurrencyInput(String(Math.round(linha.precoInformado * 100))) : ""
  );
  const resultados = useBuscaSinapi(useDebouncedValue(busca), uf, regime);

  const escolher = (s: ServicoSinapi) => {
    setServico({
      codigo: s.codigo,
      descricao: s.descricao,
      unidade: s.unidade,
      precoSinapi: s.valor,
      mesBase: s.mesBase,
    });
    setBusca("");
  };

  const incompleto =
    !etapa.trim() || !servico.descricao.trim() || !servico.unidade.trim() || (origem === "premissa" && !base.trim());

  const salvar = () =>
    onSalvar({
      id: linha?.id ?? crypto.randomUUID(),
      etapa: etapa.trim(),
      ...servico,
      descricao: servico.descricao.trim(),
      unidade: servico.unidade.trim(),
      quantidade: origem === "a_definir" ? null : numero(quantidade),
      origem,
      base: base.trim() || undefined,
      // Mudou a premissa, precisa conferir de novo.
      confirmada:
        origem === "premissa" &&
        linha?.confirmada &&
        base.trim() === linha.base &&
        numero(quantidade) === linha.quantidade,
      precoInformado: parseCurrencyString(preco) || null,
    });

  return (
    <FormDialog
      open
      onOpenChange={(aberto) => !aberto && onFechar()}
      title={linha ? "Editar serviço" : "Adicionar serviço"}
      size="lg"
      onSubmit={salvar}
      submitLabel={linha ? "Salvar" : "Adicionar"}
      submitDisabled={incompleto}
    >
      <div className="space-y-1.5">
        <Label htmlFor="busca-sinapi">Buscar no SINAPI</Label>
        <Input
          id="busca-sinapi"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Ex.: concreto muro de arrimo, ou o código"
        />
        {busca.trim().length >= TERMO_MINIMO && (
          <div className="max-h-52 overflow-y-auto rounded-md border" aria-live="polite">
            {resultados.isLoading && (
              <p className="flex items-center gap-2 p-3 text-sm text-ink-soft">
                <BusyMark /> Buscando
              </p>
            )}
            {resultados.error && <p className="p-3 text-sm text-danger-strong">Não foi possível buscar agora.</p>}
            {resultados.data?.length === 0 && (
              <p className="p-3 text-sm text-ink-soft">
                Nenhum serviço encontrado. Tente menos palavras ou escreva o item abaixo com o seu preço.
              </p>
            )}
            {resultados.data?.map((s) => (
              <button
                key={s.codigo}
                type="button"
                onClick={() => escolher(s)}
                className="flex w-full items-start justify-between gap-3 border-b p-3 text-left text-sm last:border-0 hover:bg-muted"
              >
                <span>
                  {s.descricao}
                  <span className="block text-xs text-ink-soft">SINAPI {s.codigo}</span>
                </span>
                <span className="shrink-0 tabular-nums">
                  {s.valor ? `${formatCurrency(s.valor)} / ${s.unidade}` : `sem custo em ${uf}`}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="descricao-servico">Serviço</Label>
        <Input
          id="descricao-servico"
          value={servico.descricao}
          readOnly={!!servico.codigo}
          onChange={(e) => setServico((s) => ({ ...s, descricao: e.target.value }))}
          maxLength={600}
        />
        {servico.codigo && (
          <p className="text-xs text-ink-soft">
            SINAPI {servico.codigo} ·{" "}
            {servico.precoSinapi ? `${formatCurrency(servico.precoSinapi)} / ${servico.unidade}` : `sem custo em ${uf}`}{" "}
            <button
              type="button"
              className="underline"
              onClick={() => setServico((s) => ({ ...s, codigo: undefined, precoSinapi: null, mesBase: undefined }))}
            >
              Escrever à mão
            </button>
          </p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="etapa-servico">Etapa</Label>
          <Input
            id="etapa-servico"
            value={etapa}
            onChange={(e) => setEtapa(e.target.value)}
            placeholder="Ex.: Fundação"
            maxLength={80}
          />
          {etapas.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {etapas.map((e) => (
                <Button
                  key={e}
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-pressed={etapa === e}
                  onClick={() => setEtapa(e)}
                >
                  {e}
                </Button>
              ))}
            </div>
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="unidade-servico">Unidade</Label>
          <Input
            id="unidade-servico"
            value={servico.unidade}
            readOnly={!!servico.codigo}
            onChange={(e) => setServico((s) => ({ ...s, unidade: e.target.value }))}
            maxLength={20}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="origem-servico">De onde veio a quantidade</Label>
          <Select value={origem} onValueChange={(v) => setOrigem(v as LinhaSalva["origem"])}>
            <SelectTrigger id="origem-servico">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(ROTULO_DA_ORIGEM).map(([valor, rotulo]) => (
                <SelectItem key={valor} value={valor}>
                  {rotulo}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="quantidade-servico">Quantidade</Label>
          <Input
            id="quantidade-servico"
            inputMode="decimal"
            value={origem === "a_definir" ? "" : quantidade}
            disabled={origem === "a_definir"}
            onChange={(e) => setQuantidade(e.target.value)}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="base-servico">
          {origem === "premissa" ? "Base da premissa (obrigatória)" : "Observação sobre a quantidade"}
        </Label>
        <Input
          id="base-servico"
          value={base}
          onChange={(e) => setBase(e.target.value)}
          placeholder={origem === "premissa" ? "Norma, caderno do SINAPI ou padrão do escritório" : "Ex.: 40 m x 3 m"}
          maxLength={300}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="preco-servico">Preço próprio ou cotado (opcional)</Label>
        <MoneyInput id="preco-servico" value={preco} onChange={setPreco} />
      </div>
    </FormDialog>
  );
}
