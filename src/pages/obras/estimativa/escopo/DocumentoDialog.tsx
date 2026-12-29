import { useState } from "react";
import { toast } from "sonner";
import { FormDialog } from "@/components/FormDialog";
import { useAuth } from "@/contexts/AuthContext";
import { errorMessage } from "@/lib/errors";
import { formatCurrency } from "@/lib/format";
import { carregarLogo, nomeDoPdf } from "@/lib/pdfMarca";
import { gerarDocumentoPdf, montarDocumento, type DadosDoDocumento } from "./documento";

function Lista({ titulo, itens }: { titulo: string; itens: string[] }) {
  if (!itens.length) return null;
  return (
    <section className="space-y-1">
      <h4 className="font-semibold text-ink">{titulo}</h4>
      <ul className="list-disc space-y-0.5 pl-5">
        {itens.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    </section>
  );
}

interface Props {
  dados: DadosDoDocumento;
  /** Grava a estimativa e a versão; o PDF só é baixado se isso der certo. */
  onRegistrar: () => Promise<void>;
  onFechar: () => void;
}

/** Prévia do que o cliente vai receber, com o mesmo conteúdo do PDF. */
export function DocumentoDialog({ dados, onRegistrar, onFechar }: Props) {
  const { profile } = useAuth();
  const [gerando, setGerando] = useState(false);
  const c = montarDocumento(dados);
  const escritorio = profile?.empresas?.nome ?? "";

  const baixar = async () => {
    setGerando(true);
    try {
      const logo = await carregarLogo(profile?.empresas?.logo_url);
      const pdf = await gerarDocumentoPdf(c, { nome: escritorio, logo });
      await onRegistrar();
      const url = URL.createObjectURL(pdf);
      const link = document.createElement("a");
      link.href = url;
      link.download = nomeDoPdf("estimativa", c.titulo);
      link.click();
      URL.revokeObjectURL(url);
      toast.success("PDF baixado e versão salva");
      onFechar();
    } catch (erro) {
      toast.error(errorMessage(erro, "Não foi possível gerar o documento"));
    } finally {
      setGerando(false);
    }
  };

  return (
    <FormDialog
      open
      onOpenChange={(aberto) => !aberto && !gerando && onFechar()}
      title="Documento do cliente"
      description="Prévia do PDF. Preço unitário e BDI não aparecem."
      size="lg"
      onSubmit={() => void baixar()}
      submitLabel="Baixar PDF"
      isPending={gerando}
    >
      <article className="space-y-4 rounded-md border p-4 text-sm text-ink-soft">
        <header className="space-y-1">
          <p className="text-xs">{[escritorio, c.cliente].filter(Boolean).join(" · ")}</p>
          <h3 className="text-lg font-semibold text-ink">{c.titulo}</h3>
          {c.escopo && <p className="whitespace-pre-line">{c.escopo}</p>}
        </header>
        <div>
          {c.etapas.map((e) => (
            <section key={e.etapa} className="border-t py-3">
              <div className="flex justify-between gap-3 font-medium text-ink">
                <h4>{e.etapa}</h4>
                <span className="shrink-0 tabular-nums">{formatCurrency(e.total)}</span>
              </div>
              <ul className="mt-1 space-y-0.5 text-xs">
                {e.servicos.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </section>
          ))}
          <div className="flex justify-between gap-3 border-t pt-3 text-base font-semibold text-ink">
            <span>Total estimado</span>
            <span className="tabular-nums">{formatCurrency(c.total)}</span>
          </div>
        </div>
        <Lista titulo="Premissas consideradas" itens={c.premissas} />
        <Lista titulo="Não está incluído" itens={c.exclusoes} />
        <Lista titulo="Ainda não orçado" itens={c.naoOrcados} />
        <p className="text-xs">{c.aviso}</p>
      </article>
    </FormDialog>
  );
}
