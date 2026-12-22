import { useId, useState } from "react";
import { toast } from "sonner";
import { FormDialog } from "@/components/FormDialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { getRpcErrorMessage } from "@/lib/safeError";
import { useDocumentoMutations } from "@/pages/projetos/hooks/useDocumentos";
import { proximaRevisao, type Documento } from "@/pages/projetos/lib/documentos";

const SEM = "sem";
const TITULO = { criar: "Novo documento", editar: "Editar documento", versao: "Nova versão" };

interface Props {
  projetoId: string;
  modo: "criar" | "editar" | "versao";
  documento?: Documento;
  disciplinas: { id: string; nome: string }[];
  onFechar: () => void;
}

/** Cadastra o documento (com a primeira versão), corrige os dados dele ou acrescenta uma versão (SPEC 188). */
export function DocumentoDialog({ projetoId, modo, documento, disciplinas, onFechar }: Props) {
  const id = useId();
  const { salvar, adicionarVersao } = useDocumentoMutations(projetoId);
  const [codigo, setCodigo] = useState(documento?.codigo ?? "");
  const [titulo, setTitulo] = useState(documento?.titulo ?? "");
  const [disciplina, setDisciplina] = useState(documento?.disciplina_id ?? "");
  const [revisao, setRevisao] = useState(() => proximaRevisao(documento));
  const [url, setUrl] = useState("");
  const [descricao, setDescricao] = useState("");
  const [enviando, setEnviando] = useState(false);
  /** O documento já foi criado e só a versão falhou: tentar de novo não pode duplicar o cadastro. */
  const [criadoId, setCriadoId] = useState(documento?.id);
  const pedeDados = modo !== "versao";
  const pedeVersao = modo !== "editar";

  const enviar = async () => {
    setEnviando(true);
    try {
      let alvo = criadoId;
      if (pedeDados) {
        alvo = await salvar.mutateAsync({ id: criadoId, codigo, titulo, disciplina });
        setCriadoId(alvo);
      }
      if (pedeVersao && alvo) await adicionarVersao.mutateAsync({ documento: alvo, revisao, url, descricao });
      toast.success(modo === "editar" ? "Documento atualizado" : "Versão guardada como rascunho");
      onFechar();
    } catch (e) {
      toast.error("Não foi salvo", { description: getRpcErrorMessage(e, "Tente de novo.") });
      setEnviando(false);
    }
  };

  return (
    <FormDialog
      open
      onOpenChange={onFechar}
      title={TITULO[modo]}
      description={modo === "versao" ? `${documento?.codigo} · ${documento?.titulo}` : undefined}
      onSubmit={() => void enviar()}
      submitLabel={modo === "editar" ? "Salvar" : "Guardar rascunho"}
      isPending={enviando}
      submitDisabled={
        (pedeDados && (!codigo.trim() || !titulo.trim())) || (pedeVersao && (!revisao.trim() || !url.trim()))
      }
    >
      <div className="space-y-4">
        {pedeDados && (
          <>
            <div className="grid gap-4 sm:grid-cols-[9rem_1fr]">
              <div className="space-y-1.5">
                <Label htmlFor={`${id}c`}>Código</Label>
                <Input
                  id={`${id}c`}
                  value={codigo}
                  maxLength={60}
                  placeholder="EST-05"
                  onChange={(e) => setCodigo(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`${id}t`}>Título</Label>
                <Input
                  id={`${id}t`}
                  value={titulo}
                  maxLength={200}
                  placeholder="Pilares do térreo"
                  onChange={(e) => setTitulo(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${id}d`}>Disciplina</Label>
              <Select value={disciplina || SEM} onValueChange={(v) => setDisciplina(v === SEM ? "" : v)}>
                <SelectTrigger id={`${id}d`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={SEM}>A definir</SelectItem>
                  {disciplinas.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </>
        )}
        {pedeVersao && (
          <>
            <div className="grid gap-4 sm:grid-cols-[9rem_1fr]">
              <div className="space-y-1.5">
                <Label htmlFor={`${id}r`}>Revisão</Label>
                <Input id={`${id}r`} value={revisao} maxLength={20} onChange={(e) => setRevisao(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`${id}u`}>Endereço do arquivo</Label>
                <Input
                  id={`${id}u`}
                  type="url"
                  inputMode="url"
                  value={url}
                  maxLength={2000}
                  placeholder="https://drive.google.com/..."
                  onChange={(e) => setUrl(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${id}x`}>O que mudou</Label>
              <Textarea
                id={`${id}x`}
                rows={3}
                value={descricao}
                maxLength={1000}
                onChange={(e) => setDescricao(e.target.value)}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              O arquivo continua onde está. Use um endereço por versão: trocar o arquivo no mesmo endereço muda o que já
              foi liberado.
            </p>
          </>
        )}
      </div>
    </FormDialog>
  );
}
