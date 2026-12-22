import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Mail, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { FormDialog } from "@/components/FormDialog";
import { EscolhaChips } from "@/components/forms/EscolhaChips";
import { IconeCopiar } from "@/components/motion/IconeCopiar";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Proposta } from "@/hooks/usePropostas";
import { supabase } from "@/integrations/supabase/client";
import { getSafeErrorMessage } from "@/lib/safeError";
import { useRegistrarRetorno } from "../hooks/useRetornos";
import {
  CANAIS,
  rascunhoDaMensagem,
  telefoneWhatsApp,
  type CanalRetorno,
  type RetornoDaProposta,
  type TipoRetorno,
} from "../lib/retorno";

type Props = {
  proposta: Proposta;
  retorno?: RetornoDaProposta;
  tipo: TipoRetorno;
  onFechar: () => void;
};

/** Retomar o contato ou anotar a resposta. A Pilar escreve o rascunho; quem envia é a pessoa. */
export function RetornoDialog({ proposta, retorno, tipo, onFechar }: Props) {
  const contato = tipo === "contato";
  const [canal, setCanal] = useState<CanalRetorno>("whatsapp");
  // Nulo até a pessoa mexer: aí o rascunho para de mandar no campo.
  const [editado, setEditado] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const registrar = useRegistrarRetorno();

  const { data: pessoa, isLoading } = useQuery({
    queryKey: ["proposta-destinatario", proposta.lead_id, proposta.cliente_id],
    enabled: contato && (!!proposta.lead_id || !!proposta.cliente_id),
    queryFn: async () => {
      const tabela = proposta.cliente_id ? "clientes" : "leads";
      const id = (proposta.cliente_id ?? proposta.lead_id) as string;
      const { data, error } = await supabase.from(tabela).select("nome, email, contato").eq("id", id).single();
      if (error) throw error;
      return data;
    },
  });

  const rascunho = rascunhoDaMensagem({
    // Lead é gente; cliente costuma ser empresa, e "Olá, Construtora" não dá.
    nome: proposta.cliente_id ? null : pessoa?.nome,
    titulo: proposta.titulo,
    enviadaEm: retorno?.enviada_em ?? null,
    validade: proposta.validade,
    contatos: retorno?.contatos ?? 0,
  });
  const texto = editado ?? (contato ? rascunho : "");
  const telefone = telefoneWhatsApp(pessoa?.contato);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1600);
    } catch {
      toast.error("Não foi possível copiar", { description: "Selecione o texto e copie." });
    }
  };

  const salvar = async () => {
    try {
      await registrar.mutateAsync({ propostaId: proposta.id, empresaId: proposta.empresa_id, tipo, canal, texto });
      toast.success(contato ? "Contato registrado" : "Resposta registrada");
      onFechar();
    } catch (e) {
      toast.error("Não foi possível registrar", { description: getSafeErrorMessage(e) });
    }
  };

  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onFechar()}
      title={contato ? "Retomar contato" : "Registrar resposta do cliente"}
      description={
        contato
          ? "Confirme antes se o cliente já não respondeu por outro canal. O envio é seu: a Pilar só guarda que o contato aconteceu."
          : "Com a resposta registrada, a Pilar para de sugerir retorno. Aceite e recusa você marca na proposta."
      }
      submitLabel={contato ? "Já enviei, registrar" : "Registrar resposta"}
      submitDisabled={!contato && !texto.trim()}
      isPending={registrar.isPending}
      onSubmit={() => void salvar()}
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label>Canal</Label>
          <EscolhaChips ariaLabel="Canal" opcoes={CANAIS} value={canal} onChange={(v) => setCanal(v as CanalRetorno)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="retorno-texto">{contato ? "Mensagem" : "O que o cliente disse"}</Label>
          <Textarea
            id="retorno-texto"
            rows={contato ? 7 : 4}
            maxLength={2000}
            value={texto}
            placeholder={contato ? undefined : "Ex.: gostou do escopo, pediu para parcelar em 4 vezes"}
            onChange={(e) => setEditado(e.target.value)}
          />
        </div>
        {contato && (
          <div className="flex flex-wrap items-center gap-2">
            {telefone && (
              <Button variant="outline" size="sm" asChild>
                <a
                  href={`https://wa.me/${telefone}?text=${encodeURIComponent(texto)}`}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => setCanal("whatsapp")}
                >
                  <MessageCircle className="h-4 w-4" /> Abrir no WhatsApp
                </a>
              </Button>
            )}
            {pessoa?.email && (
              <Button variant="outline" size="sm" asChild>
                <a
                  href={`mailto:${pessoa.email}?subject=${encodeURIComponent(`Proposta: ${proposta.titulo}`)}&body=${encodeURIComponent(texto)}`}
                  onClick={() => setCanal("email")}
                >
                  <Mail className="h-4 w-4" /> Abrir no e-mail
                </a>
              </Button>
            )}
            <Button type="button" variant="outline" size="sm" onClick={() => void copiar()}>
              <IconeCopiar copiado={copiado} /> {copiado ? "Copiada" : "Copiar"}
            </Button>
            {!isLoading && !telefone && !pessoa?.email && (
              <p className="text-xs text-muted-foreground">O cadastro não tem telefone nem e-mail.</p>
            )}
          </div>
        )}
      </div>
    </FormDialog>
  );
}
