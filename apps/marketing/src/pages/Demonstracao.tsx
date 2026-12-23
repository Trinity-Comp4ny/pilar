import { useEffect, useRef } from "react";
import { Check } from "lucide-react";
import { trackCta } from "../analytics";
import { IconeWhatsapp } from "../components/IconeWhatsapp";
import { HeroBackdrop } from "../components/hero/HeroBackdrop";
import { Reveal } from "../components/Reveal";
import { DEMO_EMBED_URL, DEMO_URL, linkWhatsapp } from "../lib/contato";
import { usePageMeta } from "../lib/seo";

const ROTEIRO = [
  "Seu fluxo de hoje: como chegam os clientes, como sai a proposta, como a obra é acompanhada.",
  "A Pilar no seu caso: proposta, projeto, obra e financeiro com dados de demonstração.",
  "Os agentes de IA preparando o trabalho e esperando a sua aprovação.",
  "Plano, implantação e o que fica pronto no primeiro dia.",
];

/**
 * Agendamento da demonstração dentro do site (decisão de 2026-11-24). Antes todo
 * botão abria o Google Agenda em outra aba; agora a agenda vem embutida aqui, com
 * o link externo de reserva para quem bloqueia iframe de terceiros.
 */
export function Demonstracao() {
  const agendaRef = useRef<HTMLIFrameElement>(null);

  // A agenda é um iframe do Calendly: não dá para ouvir o clique lá dentro. Quando
  // a janela perde o foco para o iframe, a pessoa começou a agendar. A conclusão
  // chega por postMessage (`calendly.event_scheduled`), só do domínio do Calendly,
  // sem dado pessoal. Quem bloqueia script/iframe de terceiros não é contado.
  useEffect(() => {
    let iniciado = false;
    let confirmado = false;
    const aoPerderFoco = () => {
      if (iniciado || document.activeElement !== agendaRef.current) return;
      iniciado = true;
      trackCta("agendamento_iniciado", "demonstracao");
    };
    const aoReceberMensagem = (evento: MessageEvent) => {
      if (evento.origin !== "https://calendly.com" || confirmado) return;
      if ((evento.data as { event?: string } | null)?.event !== "calendly.event_scheduled") return;
      confirmado = true;
      trackCta("agendamento_confirmado", "demonstracao");
    };
    window.addEventListener("blur", aoPerderFoco);
    window.addEventListener("message", aoReceberMensagem);
    return () => {
      window.removeEventListener("blur", aoPerderFoco);
      window.removeEventListener("message", aoReceberMensagem);
    };
  }, []);

  usePageMeta({
    titulo: "Agende uma demonstração da Pilar",
    descricao:
      "Agende uma demonstração da Pilar e veja o sistema com o fluxo do seu escritório. Proposta, projeto, obra e financeiro em um só lugar. Sem compromisso.",
    caminho: "/demonstracao",
  });

  return (
    <section className="relative isolate overflow-hidden px-5 pb-16 pt-24 md:px-10 md:pb-24 md:pt-32">
      <HeroBackdrop />
      <div className="relative z-10 mx-auto grid max-w-6xl gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-14">
        <Reveal variant="up" className="min-w-0">
          <h1 className="mb-5 text-[52px] font-medium leading-[1.06] tracking-[-0.035em] text-ink max-[1100px]:text-[40px] max-[850px]:text-[30px] max-[420px]:text-[26px]">
            Veja a Pilar <span className="italic text-ink/55">no seu negócio.</span>
          </h1>
          <p className="mb-8 max-w-md text-[15px] leading-relaxed text-ink-soft md:text-[16px]">
            Escolha um horário na agenda. A conversa dura 1 hora, por vídeo, com alguém da equipe da Pilar, e segue o
            jeito que o seu escritório ou a sua obra já trabalha.
          </p>
          <h2 className="mb-3 text-[11px] font-medium uppercase tracking-[0.16em] text-ink-muted">
            O que a gente mostra
          </h2>
          <ul className="flex flex-col gap-3">
            {ROTEIRO.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-[14px] leading-snug text-ink">
                <span className="mt-[1px] flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-brand">
                  <Check className="h-3 w-3 text-ink" strokeWidth={2.6} />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </Reveal>

        <Reveal variant="up" delay={0.1} className="min-w-0">
          <div className="overflow-hidden rounded-2xl border border-paper-border bg-white">
            <iframe
              ref={agendaRef}
              title="Agenda da demonstração da Pilar"
              src={DEMO_EMBED_URL}
              loading="lazy"
              className="block h-[720px] w-full border-0 max-md:h-[820px]"
            />
          </div>
          <p className="mt-3 text-[12.5px] text-ink-muted">
            A agenda não carregou?{" "}
            <a
              href={DEMO_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackCta("agendamento_iniciado", "demonstracao_link_externo")}
              className="text-ink underline underline-offset-2 hover:text-ink/70"
            >
              Abra a agenda em outra aba
            </a>
            .
          </p>

          <div className="mt-6 flex flex-col items-start gap-4 rounded-2xl border border-paper-border bg-frame p-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-[15px] font-medium text-ink">Ainda não quer marcar horário?</p>
              <p className="text-[13px] leading-snug text-ink-soft">Mande sua dúvida pelo WhatsApp.</p>
            </div>
            <a
              href={linkWhatsapp()}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackCta("whatsapp", "demonstracao")}
              className="inline-flex h-11 shrink-0 items-center gap-2 rounded-control bg-brand px-5 text-[14px] font-medium text-ink transition-colors hover:bg-brand/85"
            >
              <IconeWhatsapp className="h-5 w-5" />
              Chamar no WhatsApp
            </a>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
