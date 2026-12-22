import { useState, type ReactNode } from "react";
import { Copy, FileText, Plus, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { PilarPage } from "@/components/PilarPage";
import { EscolhaChips } from "@/components/forms/EscolhaChips";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePageTitle } from "@/hooks/usePageTitle";
import { MODULES, MODULE_ORDER } from "@/lib/modules";
import {
  FONTES,
  OPCOES,
  PILULA,
  TEMA_PADRAO,
  contrasteComTexto,
  guardarTema,
  lerTema,
  sanear,
  temaEmTexto,
  type AjusteTema,
} from "@/lib/tema";

const px = (n: number) => (n === 0 ? "Reto" : n === PILULA ? "Pílula" : `${n} px`);
const PESOS: Record<number, string> = { 400: "Leve", 500: "Médio", 600: "Forte", 700: "Negrito" };

const NUMERICOS: { campo: keyof typeof OPCOES; nome: string; texto: (n: number) => string }[] = [
  { campo: "cantoBotao", nome: "Canto do botão", texto: px },
  { campo: "cantoCampo", nome: "Canto do campo", texto: px },
  { campo: "cantoCartao", nome: "Canto do cartão", texto: px },
  { campo: "cantoSelo", nome: "Canto do selo", texto: px },
  { campo: "pesoForte", nome: "Peso dos títulos", texto: (n) => PESOS[n] },
  { campo: "traco", nome: "Traço dos ícones", texto: (n) => String(n).replace(".", ",") },
];

function Ajuste({ nome, children }: { nome: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-ink">{nome}</p>
      {children}
    </div>
  );
}

/**
 * Aparência: mexe no visual do produto por um lugar só (src/styles/tema.css) e mostra o efeito
 * na hora. Vale só neste aparelho; "Copiar ajustes" gera o texto que vira o padrão de todos.
 */
export default function Aparencia() {
  usePageTitle("Aparência · Ultra admin");
  const [tema, setTema] = useState<AjusteTema>(lerTema);
  // O campo de texto aceita cor pela metade enquanto a pessoa digita.
  const [corDigitada, setCorDigitada] = useState(tema.verde);

  const mudar = (parte: Partial<AjusteTema>) => {
    const novo = sanear({ ...tema, ...parte });
    setTema(novo);
    guardarTema(novo);
  };
  const mudarCor = (valor: string) => {
    setCorDigitada(valor);
    if (/^#[0-9a-f]{6}$/i.test(valor)) mudar({ verde: valor });
  };
  const voltar = () => {
    mudar(TEMA_PADRAO);
    setCorDigitada(TEMA_PADRAO.verde);
  };
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(temaEmTexto(tema));
      toast.success("Ajustes copiados");
    } catch {
      toast.error("Não foi possível copiar. Selecione o texto no fim da página.");
    }
  };

  const mudou = JSON.stringify(tema) !== JSON.stringify(TEMA_PADRAO);
  const contraste = contrasteComTexto(tema.verde);

  return (
    <PilarPage
      title="Aparência"
      actions={
        <Button type="button" variant="brand" size="sm" onClick={() => void copiar()} disabled={!mudou}>
          <Copy aria-hidden />
          Copiar ajustes
        </Button>
      }
    >
      <p className="mb-5 max-w-2xl text-sm text-muted-foreground">
        O que você muda aqui aparece no app inteiro, só neste aparelho. Para valer para todos, copie os ajustes e cole
        na conversa com o Claude.
      </p>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card>
          <CardContent className="space-y-5 p-5">
            <Ajuste nome="Verde da marca">
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Escolher o verde"
                  value={tema.verde}
                  onChange={(e) => mudarCor(e.target.value.toUpperCase())}
                  className="h-10 w-12 shrink-0 cursor-pointer rounded-md border border-input bg-background p-1"
                />
                <Input
                  aria-label="Código do verde"
                  value={corDigitada}
                  maxLength={7}
                  onChange={(e) => mudarCor(e.target.value)}
                  className="w-32 tabular-nums"
                />
              </div>
              {contraste < 4.5 && (
                <p role="status" className="text-xs text-danger-strong">
                  Cor escura demais: o texto do botão fica difícil de ler.
                </p>
              )}
            </Ajuste>

            <Ajuste nome="Fonte">
              <EscolhaChips
                ariaLabel="Fonte"
                value={tema.fonte}
                onChange={(v) => mudar({ fonte: v as AjusteTema["fonte"] })}
                opcoes={Object.entries(FONTES).map(([value, f]) => ({ value, label: f.nome }))}
              />
            </Ajuste>

            {NUMERICOS.map(({ campo, nome, texto }) => (
              <Ajuste key={campo} nome={nome}>
                <EscolhaChips
                  ariaLabel={nome}
                  value={String(tema[campo])}
                  onChange={(v) => mudar({ [campo]: Number(v) })}
                  opcoes={OPCOES[campo].map((n) => ({ value: String(n), label: texto(n) }))}
                />
              </Ajuste>
            ))}

            <Button type="button" variant="outline" size="sm" onClick={voltar} disabled={!mudou}>
              <RotateCcw aria-hidden />
              Voltar ao padrão
            </Button>
          </CardContent>
        </Card>

        <div className="space-y-5 lg:sticky lg:top-5">
          <Card>
            <CardContent className="space-y-5 p-5">
              <h2 className="text-lg font-semibold tracking-tight text-ink">Retrofit do 3º andar</h2>
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" variant="brand">
                  <Plus aria-hidden />
                  Nova proposta
                </Button>
                <Button type="button" variant="outline">
                  Enviar ao cliente
                </Button>
                <Button type="button" variant="ghost">
                  Cancelar
                </Button>
                <Button type="button" variant="outline" size="icon" aria-label="Documento">
                  <FileText aria-hidden />
                </Button>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="aparencia-exemplo">Cliente</Label>
                <Input id="aparencia-exemplo" defaultValue="Construtora Horizonte" />
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline">Rascunho</Badge>
                <Badge variant="secondary">Em revisão</Badge>
                <Badge className="border-transparent bg-brand text-ink hover:bg-brand">Aceita</Badge>
              </div>
              <div className="flex gap-1.5 rounded-lg bg-surface-rail p-2">
                {MODULE_ORDER.map((id, i) => {
                  const Icone = MODULES[id].icon;
                  return (
                    <span
                      key={id}
                      className={`grid h-10 w-10 place-items-center rounded-control ${i === 0 ? "bg-brand text-ink" : "text-ink-soft"}`}
                    >
                      <Icone size={20} aria-hidden />
                    </span>
                  );
                })}
              </div>
            </CardContent>
          </Card>
          {mudou && (
            <pre
              aria-label="Ajustes para copiar"
              className="overflow-x-auto rounded-lg border border-border bg-surface-muted p-4 text-xs text-ink-soft"
            >
              {temaEmTexto(tema)}
            </pre>
          )}
        </div>
      </div>
    </PilarPage>
  );
}
