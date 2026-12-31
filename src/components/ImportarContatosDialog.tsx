import { useRef, useState } from "react";
import { Download, FileSpreadsheet } from "lucide-react";
import { toast } from "sonner";
import { FormDialog } from "@/components/FormDialog";
import { Button } from "@/components/ui/button";
import { useArquivoInicial } from "@/hooks/useArquivoInicial";
import { lerExistentes, useImportarContatos } from "@/hooks/useImportarContatos";
import { MODELO_CONTATOS, planejarContatos, type PlanoContatos, type TipoContato } from "@/lib/importarContatos";
import { baixarCsv, lerPlanilha } from "@/lib/planilha";
import { getSafeErrorMessage } from "@/lib/safeError";

const LIMITE_BYTES = 5 * 1024 * 1024;
const TEXTO = {
  clientes: { um: "cliente", varios: "clientes", colunas: "Nome, CPF/CNPJ, Telefone, E-mail e Endereço" },
  fornecedores: { um: "fornecedor", varios: "fornecedores", colunas: "Nome, CNPJ, Telefone, E-mail e Categoria" },
} as const;

const ILEGIVEL = "Não deu para ler esse arquivo. Use .xlsx, .xls ou .csv.";

/** Traz clientes ou fornecedores de uma planilha. Mostra o que entra antes de gravar. */
export function ImportarContatosDialog({
  tipo,
  arquivoInicial,
  onClose,
  onImportado,
}: {
  tipo: TipoContato;
  /** Planilha já escolhida em outra tela: abre lida. */
  arquivoInicial?: File;
  onClose: () => void;
  onImportado?: () => void;
}) {
  const texto = TEXTO[tipo];
  const importar = useImportarContatos(tipo);
  const entrada = useRef<HTMLInputElement>(null);
  const [arquivo, setArquivo] = useState<string | null>(null);
  const [plano, setPlano] = useState<PlanoContatos | null>(null);
  const [lendo, setLendo] = useState(false);
  const contar = (n: number) => `${n} ${n === 1 ? texto.um : texto.varios}`;

  const escolher = async (escolhido: File | undefined) => {
    if (!escolhido) return;
    if (escolhido.size > LIMITE_BYTES) {
      toast.error("Arquivo grande demais", { description: "O limite é 5 MB." });
      return;
    }
    setLendo(true);
    setArquivo(escolhido.name);
    setPlano(null);
    const falhou = (erro: string) => setPlano({ novos: [], repetidos: [], avisos: [], erro });
    try {
      const linhas = await lerPlanilha(escolhido).catch(() => null);
      if (!linhas) falhou(ILEGIVEL);
      else setPlano(planejarContatos(linhas, await lerExistentes(tipo), tipo));
    } catch (e) {
      falhou(getSafeErrorMessage(e, `Não deu para conferir os ${texto.varios} já cadastrados. Tente de novo.`));
    } finally {
      setLendo(false);
    }
  };

  useArquivoInicial(arquivoInicial, true, escolher);

  const confirmar = async () => {
    try {
      const n = await importar.mutateAsync(plano!.novos);
      toast.success(n === 1 ? `1 ${texto.um} importado` : `${n} ${texto.varios} importados`);
      onImportado?.();
      onClose();
    } catch (e) {
      toast.error("Nada foi importado", { description: e instanceof Error ? e.message : "Tente de novo." });
    }
  };

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={`Importar ${texto.varios}`}
      description={`Suba uma planilha com as colunas ${texto.colunas}. Só o nome é obrigatório.`}
      size="md"
      submitLabel={plano?.novos.length ? `Importar ${contar(plano.novos.length)}` : "Importar"}
      onSubmit={() => void confirmar()}
      isPending={importar.isPending}
      submitDisabled={!plano?.novos.length}
    >
      <div className="space-y-4">
        <input
          ref={entrada}
          type="file"
          accept=".xlsx,.xls,.csv"
          className="sr-only"
          aria-label={`Planilha de ${texto.varios}`}
          onChange={(e) => {
            void escolher(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" onClick={() => entrada.current?.click()} loading={lendo}>
            <FileSpreadsheet className="mr-1.5 h-4 w-4" aria-hidden />
            <span className="max-w-56 truncate">{arquivo ?? "Escolher planilha"}</span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => baixarCsv(`modelo-${tipo}.csv`, MODELO_CONTATOS[tipo])}
          >
            <Download className="mr-1.5 h-4 w-4" aria-hidden />
            Baixar modelo
          </Button>
        </div>

        {plano?.erro && (
          <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2.5 text-sm text-danger-strong">
            {plano.erro}
          </p>
        )}

        {plano && !plano.erro && (
          <div className="space-y-3 text-sm">
            <p className="text-ink">
              {plano.novos.length ? `Vai entrar: ${contar(plano.novos.length)}.` : "Nada novo nesta planilha."}
              {plano.repetidos.length > 0 &&
                ` ${plano.repetidos.length} já ${plano.repetidos.length === 1 ? "existe e fica" : "existem e ficam"} como ${plano.repetidos.length === 1 ? "está" : "estão"}.`}
            </p>
            {plano.novos.length > 0 && (
              <ul className="max-h-44 divide-y divide-border overflow-y-auto rounded-lg border border-border">
                {plano.novos.slice(0, 50).map((c, i) => (
                  <li key={i} className="flex items-baseline justify-between gap-3 px-3 py-2">
                    <span className="min-w-0 truncate text-ink">{c.nome}</span>
                    <span className="shrink-0 truncate text-xs text-muted-foreground">
                      {c.email ?? c.categorias.join(", ")}
                    </span>
                  </li>
                ))}
                {plano.novos.length > 50 && (
                  <li className="px-3 py-2 text-xs text-muted-foreground">E mais {plano.novos.length - 50}.</li>
                )}
              </ul>
            )}
            {plano.avisos.length > 0 && (
              <ul className="max-h-28 space-y-0.5 overflow-y-auto rounded-lg bg-warning-soft px-3 py-2.5 text-xs text-warning-strong">
                {plano.avisos.slice(0, 20).map((a) => (
                  <li key={a}>{a}</li>
                ))}
                {plano.avisos.length > 20 && <li>E mais {plano.avisos.length - 20}.</li>}
              </ul>
            )}
          </div>
        )}
      </div>
    </FormDialog>
  );
}
