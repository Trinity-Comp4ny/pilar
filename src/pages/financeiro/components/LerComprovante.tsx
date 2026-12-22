import { useRef, useState } from "react";
import { Camera } from "lucide-react";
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
  onLido: (c: ComprovanteLido, arquivo: File) => void;
  /** Sem ela, a pessoa não pode cadastrar fornecedor. */
  criarFornecedor?: (nome: string) => Promise<string>;
  onFornecedorCriado: (id: string) => void;
}

/** Começar a despesa pela foto do comprovante (SPEC 196): a IA preenche, a pessoa confere e salva. */
export function LerComprovante({ onLido, criarFornecedor, onFornecedorCriado }: Props) {
  const entrada = useRef<HTMLInputElement>(null);
  const ler = useLerComprovante();
  const [novoFornecedor, setNovoFornecedor] = useState<string | null>(null);
  const [cadastrando, setCadastrando] = useState(false);
  const faltam = ler.data ? faltando(ler.data) : [];

  const escolher = async (file: File | undefined) => {
    if (!file) return;
    setNovoFornecedor(null);
    try {
      const lido = await ler.mutateAsync(file);
      onLido(lido, file);
      if (!lido.fornecedor_id) setNovoFornecedor(lido.fornecedor_nome);
    } catch {
      // A mensagem fica no próprio bloco.
    }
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
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-border bg-muted/30 p-3 text-sm">
      <input
        ref={entrada}
        type="file"
        accept="image/*,application/pdf"
        className="sr-only"
        tabIndex={-1}
        aria-label="Foto ou PDF do comprovante"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          void escolher(file);
        }}
      />
      <div role="status" className="min-w-0 flex-1 basis-52">
        {ler.isPending ? (
          "Lendo o comprovante"
        ) : ler.isError ? (
          <span className="text-danger-strong">{ler.error.message}</span>
        ) : ler.data ? (
          <>
            <p className="font-medium">Lido do comprovante. Confira antes de salvar.</p>
            {faltam.length > 0 && (
              <p className="text-xs text-muted-foreground">{`Não deu para ler: ${faltam.join(", ")}.`}</p>
            )}
          </>
        ) : (
          <>
            <p className="font-medium">Tem o comprovante?</p>
            <p className="text-xs text-muted-foreground">
              A IA lê a foto e preenche os campos. Usa créditos, e o arquivo fica anexado à despesa.
            </p>
          </>
        )}
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="gap-1.5"
        loading={ler.isPending}
        onClick={() => entrada.current?.click()}
      >
        {!ler.isPending && <Camera className="h-4 w-4" aria-hidden="true" />}
        {ler.data || ler.isError ? "Outra foto" : "Foto ou PDF"}
      </Button>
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
