import { useState } from "react";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getSafeErrorMessage } from "@/lib/safeError";
import { useLerComprovante, type ComprovanteLido } from "../hooks/useLerComprovante";

/** O que o comprovante costuma trazer e não deu para ler: a pessoa sabe onde olhar. */
function faltando(c: ComprovanteLido): string[] {
  return [
    !c.valor && "valor",
    !c.data && "data",
    !c.descricao && "descrição",
    !c.categoria_id && "categoria",
    !c.fornecedor_nome && "fornecedor",
  ].filter((f): f is string => !!f);
}

interface Props {
  /** Último arquivo anexado: é ele que a IA lê. */
  arquivo: File;
  onLido: (c: ComprovanteLido, arquivo: File) => void;
  /** Sem ela, a pessoa não pode cadastrar fornecedor. */
  criarFornecedor?: (nome: string) => Promise<string>;
  onFornecedorCriado: (id: string) => void;
}

/** Preencher a despesa pelo arquivo já anexado (SPEC 196): só lê quando a pessoa pede, porque usa créditos. */
export function LerComprovante({ arquivo, onLido, criarFornecedor, onFornecedorCriado }: Props) {
  const ler = useLerComprovante();
  const [novoFornecedor, setNovoFornecedor] = useState<string | null>(null);
  const [cadastrando, setCadastrando] = useState(false);
  // Anexou outro depois da leitura: o resultado era do anterior, e a oferta volta para o novo.
  const desteArquivo = ler.variables === arquivo;
  const lido = desteArquivo ? ler.data : undefined;
  const erro = desteArquivo ? ler.error : null;
  const faltam = lido ? faltando(lido) : [];

  const pedir = () => {
    setNovoFornecedor(null);
    // onSuccess daqui não roda se o anexo for tirado no meio: a resposta não mexe mais no formulário.
    ler.mutate(arquivo, {
      onSuccess: (c) => {
        onLido(c, arquivo);
        if (!c.fornecedor_id) setNovoFornecedor(c.fornecedor_nome);
      },
    });
  };

  const cadastrar = async (nome: string) => {
    if (!criarFornecedor) return;
    setCadastrando(true);
    try {
      onFornecedorCriado(await criarFornecedor(nome));
      setNovoFornecedor(null);
    } catch (e) {
      toast.error("Não foi possível cadastrar o fornecedor", { description: getSafeErrorMessage(e) });
    } finally {
      setCadastrando(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
      <div role="status" className="min-w-0 flex-1 basis-52">
        {ler.isPending ? (
          "Lendo o anexo"
        ) : erro ? (
          <span className="text-danger-strong">{erro.message}</span>
        ) : lido ? (
          <>
            <p className="font-medium">Campos preenchidos pelo anexo. Confira antes de salvar.</p>
            {faltam.length > 0 && (
              <p className="text-xs text-muted-foreground">{`Não deu para ler: ${faltam.join(", ")}.`}</p>
            )}
          </>
        ) : (
          <p className="text-xs text-muted-foreground">A IA lê o último anexo e preenche os campos. Usa créditos.</p>
        )}
      </div>
      {!lido && (
        <Button type="button" variant="outline" size="sm" loading={ler.isPending} onClick={pedir}>
          {!ler.isPending && <Sparkles aria-hidden="true" />}
          {erro ? "Tentar de novo" : "Preencher com IA"}
        </Button>
      )}
      {novoFornecedor && (
        <div className="flex basis-full flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
          <span className="min-w-0 text-xs text-muted-foreground">
            Fornecedor sem cadastro: <span className="font-medium text-foreground">{novoFornecedor}</span>
          </span>
          {criarFornecedor && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              loading={cadastrando}
              onClick={() => void cadastrar(novoFornecedor)}
            >
              Cadastrar e usar
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
