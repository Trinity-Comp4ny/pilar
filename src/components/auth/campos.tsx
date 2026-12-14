import { forwardRef, useState, type ComponentProps, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Medidas dos controles nas telas de entrada (maiores que as do app). */
export const campoAuth = "h-12 rounded-full px-5 text-[15px]";
export const botaoAuth = "h-12 w-full rounded-full text-[15px] font-semibold";
export const linkAuth = "font-medium text-ink underline-offset-4 hover:underline";
/** Link secundário (ex.: "Esqueci a senha"): apagado até o ponteiro chegar. */
export const linkDiscreto = "text-muted-foreground underline-offset-4 transition-colors hover:text-ink hover:underline";

export function TituloAuth({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return (
    <div className="mb-8">
      <h1 className="text-balance text-4xl font-medium leading-tight tracking-tight text-ink">{titulo}</h1>
      {children && <p className="mt-2.5 text-base leading-relaxed text-ink-soft">{children}</p>}
    </div>
  );
}

const voltarClasse =
  "group inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-ink";

/** "Voltar" discreto, logo abaixo do formulário. Com `to` é link; com `onClick`, botão. */
export function VoltarAuth({ to, onClick, children }: { to?: string; onClick?: () => void; children: ReactNode }) {
  const conteudo = (
    <>
      <ArrowLeft aria-hidden="true" className="h-4 w-4 transition-transform group-hover:-translate-x-1" />
      {children}
    </>
  );
  return (
    <div className="mt-6 flex justify-center">
      {to ? (
        <Link to={to} className={voltarClasse}>
          {conteudo}
        </Link>
      ) : (
        <button type="button" onClick={onClick} className={voltarClasse}>
          {conteudo}
        </button>
      )}
    </div>
  );
}

export function Divisor({ children }: { children: ReactNode }) {
  return (
    <div className="my-5 flex items-center gap-3.5 text-[13px] text-muted-foreground">
      <span className="h-px flex-1 bg-border" />
      {children}
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

/** Campo de senha com "Mostrar/Ocultar". Repassa as props ao input (id e aria do FormControl). */
export const SenhaInput = forwardRef<
  HTMLInputElement,
  Omit<ComponentProps<"input">, "type"> & { /** Nome do campo no rótulo do botão. */ nomeCampo?: string }
>(({ className, nomeCampo = "senha", ...props }, ref) => {
  const [visivel, setVisivel] = useState(false);
  return (
    <div className="relative">
      <Input
        ref={ref}
        type={visivel ? "text" : "password"}
        placeholder="••••••••"
        className={cn(campoAuth, "pr-20", className)}
        {...props}
      />
      <button
        type="button"
        onClick={() => setVisivel((v) => !v)}
        aria-label={`${visivel ? "Ocultar" : "Mostrar"} ${nomeCampo}`}
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md px-2.5 py-1.5 text-[13px] font-medium text-ink-soft hover:text-ink"
      >
        {visivel ? "Ocultar" : "Mostrar"}
      </button>
    </div>
  );
});
SenhaInput.displayName = "SenhaInput";
