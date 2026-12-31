/**
 * Ponte entre o chat e os importadores do app (ADR 0055): o chat abre o MESMO diálogo da tela, já com
 * o arquivo que a pessoa mandou na conversa. Conferir e gravar continuam sendo do diálogo.
 */
import { lazy, Suspense } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { TipoContato } from "@/lib/importarContatos";
import type { ImportTipoDoc } from "@/pages/financeiro/lib/importFinanceiro";

export type TipoDeImportacao = TipoContato | "lancamentos" | "projetos";

const Contatos = lazy(() =>
  import("@/components/ImportarContatosDialog").then((m) => ({ default: m.ImportarContatosDialog }))
);
const Lancamentos = lazy(() =>
  import("@/pages/financeiro/components/ImportarLancamentosDialog").then((m) => ({
    default: m.ImportarLancamentosDialog,
  }))
);
const Projetos = lazy(() => import("./ImportadorProjetos").then((m) => ({ default: m.ImportadorProjetos })));

type Props = {
  tipo: TipoDeImportacao;
  arquivo: File;
  onFechar: () => void;
  onImportado: () => void;
};

/** Extrato e fatura são lidos de jeitos diferentes: o nome do arquivo costuma dizer qual é. */
function documento(nome: string): ImportTipoDoc {
  if (/fatura|cart[aã]o/i.test(nome)) return "fatura";
  if (/extrato/i.test(nome) || /\.(ofx|pdf)$/i.test(nome)) return "extrato";
  return "planilha";
}

export function ImportadorDoApp({ tipo, arquivo, onFechar, onImportado }: Props) {
  const queryClient = useQueryClient();
  const aoMudar = (aberto: boolean) => {
    if (!aberto) onFechar();
  };
  const importado = () => {
    void queryClient.invalidateQueries();
    onImportado();
  };
  return (
    <Suspense fallback={null}>
      {tipo === "lancamentos" ? (
        <Lancamentos
          open
          onOpenChange={aoMudar}
          arquivoInicial={arquivo}
          tipoInicial={documento(arquivo.name)}
          onImported={importado}
        />
      ) : tipo === "projetos" ? (
        <Projetos arquivo={arquivo} onOpenChange={aoMudar} onImportado={importado} />
      ) : (
        <Contatos tipo={tipo} arquivoInicial={arquivo} onClose={onFechar} onImportado={importado} />
      )}
    </Suspense>
  );
}
