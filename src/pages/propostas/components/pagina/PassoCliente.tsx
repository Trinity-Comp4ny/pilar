import { useState } from "react";
import { FileUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { somarAreas } from "@/lib/ambientesDoCliente";
import { formatDecimal } from "@/lib/format";
import { TipoPropostaField } from "../TipoPropostaField";
import type { PropostaFormulario } from "../../hooks/usePropostaFormulario";
import { LerProjetoDialog } from "./LerProjetoDialog";

type Opcao = { id: string; nome: string };

export function PassoCliente({ f, clientes, leads }: { f: PropostaFormulario; clientes: Opcao[]; leads: Opcao[] }) {
  const { form, setForm, vinculoTipo, setVinculoTipo } = f;
  const lead = vinculoTipo === "lead";
  const [lendo, setLendo] = useState(false);

  return (
    <Card className="space-y-4 rounded-xl p-4 shadow-none">
      <h2 className="text-sm font-semibold">Cliente e obra</h2>
      <div className="space-y-1.5">
        <Label htmlFor="proposta-titulo">Título *</Label>
        <Input
          id="proposta-titulo"
          value={form.titulo}
          onChange={(e) => setForm({ ...form, titulo: e.target.value })}
          placeholder="Ex.: Projeto estrutural, Reforma da cozinha"
        />
      </div>
      <TipoPropostaField
        value={form.tipo === "obra" ? "obra" : "projeto"}
        onChange={(tipo) => setForm({ ...form, tipo })}
      />
      <div className="space-y-3">
        <fieldset className="flex flex-wrap items-center gap-4">
          <legend className="sr-only">Vincular a cliente ou lead</legend>
          <span className="text-sm font-medium">Vincular a:</span>
          {(["cliente", "lead"] as const).map((tipo) => (
            <label key={tipo} className="flex cursor-pointer items-center gap-1.5 text-sm">
              <input
                type="radio"
                name="vinculo"
                className="accent-primary"
                checked={vinculoTipo === tipo}
                onChange={() => {
                  setVinculoTipo(tipo);
                  setForm({ ...form, [tipo === "lead" ? "cliente_id" : "lead_id"]: undefined });
                }}
              />
              {tipo === "lead" ? "Lead (prospecto)" : "Cliente existente"}
            </label>
          ))}
        </fieldset>
        <div className="space-y-1">
          <Select
            value={(lead ? form.lead_id : form.cliente_id) || ""}
            onValueChange={(v) =>
              setForm(
                lead ? { ...form, lead_id: v, cliente_id: undefined } : { ...form, cliente_id: v, lead_id: undefined }
              )
            }
          >
            <SelectTrigger aria-label={lead ? "Lead" : "Cliente"}>
              <SelectValue placeholder={lead ? "Selecione o lead" : "Selecione o cliente"} />
            </SelectTrigger>
            <SelectContent>
              {(lead ? leads : clientes).map((o) => (
                <SelectItem key={o.id} value={o.id}>
                  {o.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            {lead
              ? "Ao converter em projeto, o lead será automaticamente promovido a cliente."
              : "Opcional. Você pode criar a proposta sem vínculo e associar depois."}
          </p>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="proposta-localizacao">Localização</Label>
          <Input
            id="proposta-localizacao"
            value={form.localizacao || ""}
            onChange={(e) => setForm({ ...form, localizacao: e.target.value })}
          />
        </div>
        {form.tipo !== "obra" && (
          <div className="relative space-y-1.5">
            <Label htmlFor="proposta-area">Área (m²)</Label>
            <Button
              type="button"
              variant="link"
              size="sm"
              className="absolute right-0 top-0 h-6 p-0"
              onClick={() => setLendo(true)}
            >
              <FileUp className="h-3.5 w-3.5" aria-hidden />
              {f.ambientes.length > 0 ? "Ver ambientes" : "Ler do projeto"}
            </Button>
            <Input
              id="proposta-area"
              type="number"
              min={0}
              value={form.area_m2 || ""}
              onChange={(e) => setForm({ ...form, area_m2: parseFloat(e.target.value) || undefined })}
            />
            {f.ambientes.length > 0 && (
              <p className="text-xs text-muted-foreground">
                {f.ambientes.length} {f.ambientes.length === 1 ? "ambiente" : "ambientes"} do projeto do cliente,
                somando {formatDecimal(somarAreas(f.ambientes))} m². Só o escritório vê.
              </p>
            )}
          </div>
        )}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="proposta-observacao">Observações</Label>
        <Textarea
          id="proposta-observacao"
          value={form.observacao || ""}
          onChange={(e) => setForm({ ...form, observacao: e.target.value })}
          rows={2}
        />
      </div>
      {lendo && (
        <LerProjetoDialog
          gravados={f.ambientes}
          areaAtual={form.area_m2}
          onFechar={() => setLendo(false)}
          onUsar={(ambientes, area) => {
            f.setAmbientes(ambientes);
            if (area !== null) setForm({ ...form, area_m2: area });
            setLendo(false);
          }}
        />
      )}
    </Card>
  );
}
