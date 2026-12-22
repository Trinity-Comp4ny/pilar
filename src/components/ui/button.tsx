import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { BusyMark } from "@/components/motion/BusyMark";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  // 5 estados do botão (Memorisely R37), cada um com seu sinal visual:
  // Enabled — sombra (`shadow-btn`, o sinal mais acessível de "clica");
  // Hover — sombra maior + mudança de fundo; Pressed — sombra externa some
  // e entra sombra interna leve (`shadow-btn-pressed`, afundar) + scale 0.96, rápido ao
  // apertar (75ms) e com mola curta ao soltar (`--ease-toque`);
  // Focused — anel `ring-2` (navegação por teclado, ver R38);
  // Disabled — opacidade 50% + sem sombra. Base premium: faixa de luz (sheen)
  // que varre o botão no hover via ::before, sem deslocamento vertical;
  // motion-reduce desliga sheen e press, mantendo só a troca de cor.
  // O respiro entre ícone e texto é o `gap-2`: o `mr-*` do ícone é zerado para não somar.
  "group/btn relative isolate inline-flex items-center justify-center gap-2 overflow-hidden whitespace-nowrap rounded-control text-sm font-medium ring-offset-background transform-gpu transition-[box-shadow,background-color,border-color,color,scale] duration-fast ease-out-quint [transition-timing-function:var(--ease-out-quint),var(--ease-out-quint),var(--ease-out-quint),var(--ease-out-quint),var(--ease-toque)] active:scale-[0.96] active:duration-75 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 [&>svg]:mr-0 [&_.icone-copiar]:size-4 before:pointer-events-none before:absolute before:inset-0 before:translate-x-[-150%] before:skew-x-[-20deg] before:bg-linear-to-r before:from-transparent before:via-white/20 before:to-transparent before:transition-transform before:duration-slow before:ease-out-expo before:content-[''] hover:before:translate-x-[150%] motion-reduce:transition-colors motion-reduce:active:scale-100 motion-reduce:before:hidden",
  {
    variants: {
      variant: {
        // Sem variante = ação principal: verde da marca, igual a `brand` (o preto saiu do app).
        // R37: os 5 estados vivem aqui — sombra no enabled, maior no hover,
        // interna no pressed, nenhuma no disabled. Outline/ghost/link não
        // levam sombra: o sinal deles é borda/fundo, não elevação.
        default:
          "bg-brand text-ink shadow-btn hover:bg-brand/90 hover:shadow-btn-hover active:shadow-btn-pressed disabled:shadow-none",
        destructive:
          "bg-destructive text-destructive-foreground shadow-btn hover:bg-destructive/90 hover:shadow-btn-hover active:shadow-btn-pressed disabled:shadow-none",
        outline: "border border-input bg-background hover:bg-accent hover:text-accent-foreground",
        secondary:
          "bg-secondary text-secondary-foreground shadow-btn hover:bg-secondary/80 hover:shadow-btn-hover active:shadow-btn-pressed disabled:shadow-none",
        ghost: "before:hidden hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 before:hidden hover:underline",
        brand:
          "bg-brand text-ink shadow-btn hover:bg-brand/90 hover:shadow-btn-hover active:shadow-btn-pressed disabled:shadow-none",
        /** @deprecated nome legado; use "brand" (ADR 0008). Remover após a onda 1. */
        orange:
          "bg-brand text-ink shadow-btn hover:bg-brand/90 hover:shadow-btn-hover active:shadow-btn-pressed disabled:shadow-none",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-9 px-3",
        /** Ação secundária em barra densa/linha de tabela: h-8, texto xs. */
        xs: "h-8 px-3 text-xs",
        lg: "h-11 px-8",
        icon: "h-10 w-10",
        "icon-sm": "h-8 w-8",
      },
    },
    defaultVariants: {
      // ADR 0008 D2: verde (brand) é a ação primária padrão. Botão sem variant
      // explícita nasce primário — todos os 650 usos atuais já declaram o papel,
      // então isto só blinda código futuro contra o "preto por acidente".
      variant: "brand",
      size: "default",
    },
    compoundVariants: [
      {
        // R17 (Q7): botão primário nunca mais estreito que 120px (token
        // --button-primary-min-width, via min-w-btn-primary). Só nas sizes com
        // texto: icon/icon-sm têm largura fixa própria e não podem herdar o mínimo.
        variant: ["default", "brand", "orange"],
        size: ["default", "sm", "lg"],
        class: "min-w-btn-primary",
      },
    ],
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  /**
   * Mostra o ritmo da marca antes do conteúdo e desabilita o botão (ADR 0049).
   * A cor do botão não muda. Substitui o par manual `disabled` + ícone girando.
   * Ignorado com `asChild` (o Slot exige um único filho).
   */
  loading?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, loading = false, disabled, children, ...props }, ref) => {
    const classes = cn(buttonVariants({ variant, size, className }));

    if (asChild) {
      return (
        <Slot className={classes} ref={ref} {...props}>
          {children}
        </Slot>
      );
    }

    return (
      <button className={classes} ref={ref} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
        {/* Abre espaço aos poucos: o rótulo desliza para o lado em vez de pular. */}
        {loading && <BusyMark className="espera-abre" />}
        {children}
      </button>
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
