import { trackCta } from "../analytics";
import { linkWhatsapp } from "../lib/contato";
import { IconeWhatsapp } from "./IconeWhatsapp";

/**
 * Botão flutuante de WhatsApp em todas as páginas, no verde da marca com tinta
 * escura (o verde é fundo, nunca texto). Só o círculo com o
 * logo, sem contorno. O anel pulsa em intervalos e fica parado para quem pede
 * menos movimento.
 */
export function BotaoWhatsapp() {
  return (
    <a
      href={linkWhatsapp()}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => trackCta("whatsapp", "botao_flutuante")}
      aria-label="Conversar com a Pilar pelo WhatsApp"
      className="group fixed right-4 bottom-4 z-30 flex h-16 w-16 items-center justify-center rounded-full bg-brand text-ink shadow-[0_12px_32px_-8px_rgba(0,0,0,0.35)] transition-transform hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink sm:right-6 sm:bottom-6"
      style={{ marginBottom: "env(safe-area-inset-bottom, 0px)" }}
    >
      <span
        aria-hidden="true"
        className="whats-pulso pointer-events-none absolute inset-0 rounded-full border-2 border-brand"
      />
      <IconeWhatsapp className="h-8 w-8" />
    </a>
  );
}
