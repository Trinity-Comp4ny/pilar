import type { Config } from "tailwindcss";
// Reaproveita o tema (cores/tokens/keyframes) do app raiz — fonte única de
// verdade (ADR 0008 + 0021). Aqui só entram o `content` deste workspace e o
// que é exclusivo da landing: a família Geist e os tons de cartão/moldura.
import rootConfig from "../../tailwind.config";

export default {
  ...rootConfig,
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    ...rootConfig.theme,
    extend: {
      ...rootConfig.theme?.extend,
      fontFamily: {
        sans: ["Geist", "Inter", "system-ui", "sans-serif"],
      },
      // A landing entra no tema do app (src/styles/tema.css) no PR próprio dela; até lá,
      // cantos e pesos ficam como estavam.
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      fontWeight: {},
      colors: {
        ...((rootConfig.theme?.extend as Record<string, unknown>)?.colors as Record<string, unknown>),
        // Superfície da moldura e dos cartões claros sobre o fundo cinza.
        frame: "hsl(var(--surface-landing-white) / <alpha-value>)",
        // Cartões do bento: cheio no verde da marca, e a lavagem clara dele.
        "card-brand": "hsl(var(--brand-accent) / <alpha-value>)",
        "card-brand-soft": "hsl(var(--brand-accent-soft) / <alpha-value>)",
        // Superfícies do shell do app, para os mocks do produto. O app as
        // recebe pelas variáveis do shadcn (index.css), que a landing não
        // importa; aqui apontam direto para os mesmos tokens semânticos.
        app: "hsl(var(--surface-app) / <alpha-value>)",
        "app-muted": "hsl(var(--surface-muted) / <alpha-value>)",
        "app-border": "hsl(var(--border-default) / <alpha-value>)",
      },
    },
  },
} satisfies Config;
