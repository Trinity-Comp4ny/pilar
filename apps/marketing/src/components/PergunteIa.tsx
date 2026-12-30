import { trackCta } from "../analytics";
import logoChatgpt from "../assets/marcas/chatgpt.svg";
import logoClaude from "../assets/marcas/claude.svg";
import { PERGUNTA_IA } from "../lib/perguntaIa";

const DESTINOS = [
  { nome: "ChatGPT", cta: "perguntar_chatgpt", base: "https://chatgpt.com/?q=", logo: logoChatgpt },
  { nome: "Claude", cta: "perguntar_claude", base: "https://claude.ai/new?q=", logo: logoClaude },
];

export function PergunteIa({ className }: { className?: string }) {
  return (
    <div className={`text-center ${className ?? ""}`}>
      <p className="mb-3 text-[14px] text-ink-soft">Pergunte à sua IA como a Pilar se encaixa nos seus projetos</p>
      <div className="flex justify-center gap-2.5">
        {DESTINOS.map(({ nome, cta, base, logo }) => (
          <a
            key={nome}
            href={`${base}${encodeURIComponent(PERGUNTA_IA)}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackCta(cta, "hero")}
            aria-label={`Perguntar ao ${nome} (abre em nova aba)`}
            className="inline-flex h-11 items-center gap-2 rounded-control border border-paper-border bg-frame px-5 text-[14px] font-medium text-ink transition-colors hover:bg-paper-alt"
          >
            <img src={logo} alt="" className="h-[18px] w-[18px]" />
            {nome}
          </a>
        ))}
      </div>
    </div>
  );
}
