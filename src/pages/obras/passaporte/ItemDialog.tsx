import { useState } from "react";
import { toast } from "sonner";
import { FormDialog } from "@/components/FormDialog";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getSafeErrorMessage } from "@/lib/safeError";
import type { ItemPassaporte, TipoItem } from "@/lib/passaporte/conteudo";
import type { EdicaoDoPassaporte } from "./useEditarPassaporte";

type CampoTexto = "titulo" | "onde" | "referencia" | "responsavel" | "contato" | "frequencia";
type Campo = { campo: CampoTexto; rotulo: string; exemplo: string; maximo: number };

const FORMULARIO: Record<TipoItem, { novo: string; editar: string; campos: Campo[] }> = {
  equipe: {
    novo: "Quem fez",
    editar: "Editar quem fez",
    campos: [
      { campo: "titulo", rotulo: "Serviço", exemplo: "Hidráulica", maximo: 160 },
      { campo: "responsavel", rotulo: "Nome", exemplo: "Hidro Souza", maximo: 160 },
      { campo: "contato", rotulo: "Telefone", exemplo: "(11) 90000-0000", maximo: 80 },
    ],
  },
  material: {
    novo: "Novo material",
    editar: "Editar material",
    campos: [
      { campo: "titulo", rotulo: "Material", exemplo: "Porcelanato 60x60 acetinado", maximo: 160 },
      { campo: "onde", rotulo: "Onde", exemplo: "Piso", maximo: 160 },
      { campo: "referencia", rotulo: "Marca e referência", exemplo: "Portobello, lote 2611", maximo: 160 },
    ],
  },
  garantia: {
    novo: "Nova garantia",
    editar: "Editar garantia",
    campos: [
      { campo: "titulo", rotulo: "Item", exemplo: "Bancada em granito", maximo: 160 },
      { campo: "responsavel", rotulo: "Quem responde", exemplo: "Marmoraria Silva", maximo: 160 },
    ],
  },
  manutencao: {
    novo: "Nova manutenção",
    editar: "Editar manutenção",
    campos: [
      { campo: "titulo", rotulo: "O que fazer", exemplo: "Limpar o filtro do ar-condicionado", maximo: 160 },
      { campo: "frequencia", rotulo: "Quando", exemplo: "a cada 3 meses", maximo: 80 },
    ],
  },
};

interface Props {
  tipo: TipoItem;
  /** null: vale para a obra toda. */
  ambienteId: string | null;
  item: ItemPassaporte | null;
  edicao: EdicaoDoPassaporte;
  onFechar: () => void;
}

export function ItemDialog({ tipo, ambienteId, item, edicao, onFechar }: Props) {
  const { novo, editar, campos } = FORMULARIO[tipo];
  const [valores, setValores] = useState<Partial<Record<CampoTexto, string>>>(() =>
    Object.fromEntries(campos.map(({ campo }) => [campo, item?.[campo] ?? ""]))
  );
  const [valeAte, setValeAte] = useState(item?.vale_ate ?? "");

  const salvar = async () => {
    const textos = Object.fromEntries(campos.map(({ campo }) => [campo, valores[campo]?.trim() || null]));
    try {
      await edicao.salvarItem.mutateAsync({
        ...textos,
        titulo: valores.titulo!.trim(),
        ...(tipo === "garantia" ? { vale_ate: valeAte || null } : {}),
        id: item?.id,
        tipo,
        ambiente_id: ambienteId,
      });
      onFechar();
    } catch (e) {
      toast.error("Não foi possível salvar", { description: getSafeErrorMessage(e, "Tente de novo.") });
    }
  };

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onFechar()}
      title={item ? editar : novo}
      onSubmit={() => void salvar()}
      submitDisabled={!valores.titulo?.trim()}
      isPending={edicao.salvarItem.isPending}
    >
      {campos.map(({ campo, rotulo, exemplo, maximo }) => (
        <div key={campo} className="space-y-1.5">
          <Label htmlFor={`pass-${campo}`}>{rotulo}</Label>
          <Input
            id={`pass-${campo}`}
            value={valores[campo] ?? ""}
            onChange={(e) => setValores((v) => ({ ...v, [campo]: e.target.value }))}
            maxLength={maximo}
            placeholder={exemplo}
          />
        </div>
      ))}
      {tipo === "garantia" && (
        <div className="space-y-1.5">
          <Label htmlFor="pass-vale">Vale até</Label>
          <DatePicker id="pass-vale" value={valeAte} onChange={setValeAte} captionLayout="dropdown" toYear={2060} />
        </div>
      )}
    </FormDialog>
  );
}
