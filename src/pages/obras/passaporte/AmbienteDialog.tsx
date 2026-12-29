import { useState } from "react";
import { toast } from "sonner";
import { FormDialog } from "@/components/FormDialog";
import { NumberInput } from "@/components/forms/NumberInput";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { getSafeErrorMessage } from "@/lib/safeError";
import type { AmbientePassaporte } from "@/lib/passaporte/conteudo";
import type { EdicaoDoPassaporte } from "./useEditarPassaporte";

interface Props {
  ambiente: AmbientePassaporte | null;
  edicao: EdicaoDoPassaporte;
  onFechar: () => void;
  onCriado: (id: string) => void;
}

export function AmbienteDialog({ ambiente, edicao, onFechar, onCriado }: Props) {
  const [nome, setNome] = useState(ambiente?.nome ?? "");
  const [pavimento, setPavimento] = useState(ambiente?.pavimento ?? "");
  const [area, setArea] = useState(ambiente?.area_m2 ? String(ambiente.area_m2).replace(".", ",") : "");
  const [observacoes, setObservacoes] = useState(ambiente?.observacoes ?? "");

  const salvar = async () => {
    const m2 = parseFloat(area.replace(",", "."));
    const campos = {
      nome: nome.trim(),
      pavimento: pavimento.trim() || null,
      area_m2: m2 > 0 ? m2 : null,
      observacoes: observacoes.trim() || null,
    };
    try {
      if (ambiente) await edicao.mudarAmbiente.mutateAsync({ id: ambiente.id, ...campos });
      else {
        const [id] = await edicao.criarAmbientes.mutateAsync([campos]);
        if (id) onCriado(id);
      }
      onFechar();
    } catch (e) {
      toast.error("Não foi possível salvar o ambiente", { description: getSafeErrorMessage(e, "Tente de novo.") });
    }
  };

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onFechar()}
      title={ambiente ? "Editar ambiente" : "Novo ambiente"}
      onSubmit={() => void salvar()}
      submitDisabled={!nome.trim()}
      isPending={edicao.criarAmbientes.isPending || edicao.mudarAmbiente.isPending}
    >
      <div className="space-y-1.5">
        <Label htmlFor="amb-nome">Nome</Label>
        <Input
          id="amb-nome"
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          maxLength={80}
          placeholder="Cozinha"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="amb-pav">Pavimento</Label>
          <Input
            id="amb-pav"
            value={pavimento}
            onChange={(e) => setPavimento(e.target.value)}
            maxLength={80}
            placeholder="Térreo"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="amb-area">Área</Label>
          <NumberInput id="amb-area" allowDecimal suffix="m²" value={area} onChange={setArea} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="amb-obs">Observações</Label>
        <Textarea
          id="amb-obs"
          value={observacoes}
          onChange={(e) => setObservacoes(e.target.value)}
          maxLength={2000}
          rows={3}
          placeholder="Três caixas de porcelanato guardadas no depósito."
        />
        <p className="text-xs text-muted-foreground">O dono da obra lê este texto no passaporte.</p>
      </div>
    </FormDialog>
  );
}
