import { useRef, useState } from "react";
import { Camera, Plus } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { ACEITA_PLANILHA, VISUAL_DO_ARQUIVO } from "./arquivos";

type Origem = { rotulo: string; icone: typeof Camera; aceita: string; camera?: boolean };
const FOTO: Origem = { rotulo: "Tirar foto", icone: Camera, aceita: "image/*", camera: true };
const ORIGENS: Origem[] = [
  { rotulo: "Foto ou imagem", icone: VISUAL_DO_ARQUIVO.imagem.icone, aceita: "image/*" },
  { rotulo: "PDF", icone: VISUAL_DO_ARQUIVO.pdf.icone, aceita: "application/pdf,.pdf" },
  { rotulo: "Planilha", icone: VISUAL_DO_ARQUIVO.planilha.icone, aceita: ACEITA_PLANILHA },
];

/** O "+" da caixa: folha de baixo no celular, menu acima da caixa no computador. */
export function Anexar({
  onArquivo,
  desabilitado,
}: {
  onArquivo: (a: File | undefined) => void;
  desabilitado?: boolean;
}) {
  const celular = useIsMobile();
  const [aberto, setAberto] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);

  const escolher = (o: Origem) => {
    const el = entrada.current;
    if (!el) return;
    el.accept = o.aceita;
    if (o.camera) el.setAttribute("capture", "environment");
    else el.removeAttribute("capture");
    el.click();
    setAberto(false);
  };

  const botao = (
    <button
      type="button"
      aria-label="Anexar arquivo"
      title="Anexar arquivo"
      disabled={desabilitado}
      onClick={celular ? () => setAberto(true) : undefined}
      className="toque grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink-soft transition-colors hover:bg-muted hover:text-ink disabled:opacity-50 data-[state=open]:bg-muted"
    >
      <Plus className="h-[22px] w-[22px]" />
    </button>
  );

  return (
    <>
      <input
        ref={entrada}
        type="file"
        className="sr-only"
        tabIndex={-1}
        aria-label="Arquivo para os agentes"
        onChange={(e) => {
          onArquivo(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {celular ? (
        <>
          {botao}
          <Sheet open={aberto} onOpenChange={setAberto}>
            <SheetContent
              side="bottom"
              className="gap-0 rounded-t-lg p-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))]"
            >
              <SheetTitle className="px-3 pb-2 pt-1.5 text-base font-semibold">Anexar</SheetTitle>
              {[FOTO, ...ORIGENS].map((o) => (
                <button
                  key={o.rotulo}
                  type="button"
                  onClick={() => escolher(o)}
                  className="toque flex min-h-12 w-full items-center gap-3 rounded-control px-3 text-left text-base text-ink transition-colors hover:bg-muted"
                >
                  <o.icone className="h-5 w-5 text-ink-soft" aria-hidden />
                  {o.rotulo}
                </button>
              ))}
              <SheetDescription className="px-3 pt-2 text-[13px]">
                PDF até 6 MB e planilha até 5 MB. Ler foto ou PDF usa créditos.
              </SheetDescription>
            </SheetContent>
          </Sheet>
        </>
      ) : (
        <DropdownMenu open={aberto} onOpenChange={setAberto}>
          <DropdownMenuTrigger asChild>{botao}</DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" sideOffset={10} className="w-56">
            {ORIGENS.map((o) => (
              <DropdownMenuItem key={o.rotulo} onSelect={() => escolher(o)} className="h-10 gap-2.5">
                <o.icone className="h-4 w-4 text-ink-soft" aria-hidden />
                {o.rotulo}
              </DropdownMenuItem>
            ))}
            <p className="px-2 pb-1.5 pt-1 text-xs text-muted-foreground">Ler foto ou PDF usa créditos.</p>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </>
  );
}
