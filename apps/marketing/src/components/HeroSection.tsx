import { m, useReducedMotion } from "framer-motion";
import { HeroScene } from "./hero/HeroScene";
import { HeroBackdrop } from "./hero/HeroBackdrop";
import { RotatingWord } from "./RotatingWord";
import { EASE } from "../lib/motion";
import { BotoesCta } from "./BotoesCta";

/**
 * Hero.
 *
 * "Gestão para quem entrega projetos e obras.", com o verbo girando no
 * destaque. Título, subtítulo e botões saem prontos no HTML, sem animação de
 * entrada: é o que carrega primeiro, e esperar o JavaScript atrasava a página.
 */

/** Os verbos que giram no destaque. O primeiro é o que o Google e as IAs leem. */
const VERBOS = ["entrega", "projeta", "executa", "coordena", "gerencia"];

export function HeroSection() {
  const reducedMotion = useReducedMotion();

  return (
    <section className="relative isolate overflow-hidden pt-20 md:pt-36 pb-10 md:pb-20">
      <HeroBackdrop />

      <div className="relative z-10 mx-auto max-w-6xl px-4 md:px-10">
        <div className="text-center">
          {/* Um H1 só, com os espaços no texto: robôs leem a frase como ela é. O
              aria-label mantém a frase fixa para o leitor de tela. */}
          <h1
            aria-label="Gestão para quem entrega projetos e obras."
            className="mx-auto mb-6 text-[62px] font-medium leading-[1.12] tracking-[-0.035em] text-ink max-[1100px]:text-[50px] max-[850px]:text-[34px] max-[420px]:text-[27px]"
          >
            <span className="block min-[851px]:whitespace-nowrap">
              Gestão para quem {/* No celular o verbo tem a própria linha, para o título não pular. */}
              <span className="max-[850px]:flex max-[850px]:justify-center">
                <RotatingWord palavras={VERBOS} />
              </span>
            </span>{" "}
            <span className="block">projetos e obras.</span>
          </h1>

          <p className="mx-auto mb-8 max-w-xl px-2 text-[14px] leading-relaxed text-ink-soft md:mb-9 md:text-[17px]">
            Propostas, equipe, prazos e financeiro de cada trabalho em um só lugar. Os agentes de IA preparam os
            registros e você aprova.
          </p>

          {/* Lado a lado também no celular: empilhados, comiam um terço da primeira tela. */}
          <BotoesCta local="hero" className="justify-center" />
        </div>
      </div>

      {/* A cena do produto sobe por cima da paisagem, como na referência. */}
      <m.div
        initial={reducedMotion ? false : { y: 48 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.8, ease: EASE.out }}
        className="relative z-10 mx-auto max-w-6xl px-4 md:px-10 mt-10 md:mt-20"
      >
        <div className="mx-auto">
          <HeroScene />
        </div>
      </m.div>
    </section>
  );
}
