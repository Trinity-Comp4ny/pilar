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
 * destaque. São linhas fixas, então a troca não empurra o resto.
 */

const LINHA_1 = "Gestão para quem";
const LINHA_2 = "projetos e obras.";

/** Os verbos que giram no destaque. */
const VERBOS = ["entrega", "projeta", "executa", "coordena", "gerencia"];

/** Cada palavra sobe de dentro da própria linha, escalonada. */
function Palavras({ texto, atraso = 0, className }: { texto: string; atraso?: number; className?: string }) {
  const reducedMotion = useReducedMotion();
  const palavras = texto.split(" ");

  return (
    <>
      {palavras.map((palavra, i) => (
        <span key={`${palavra}-${i}`} className="inline-block overflow-hidden align-bottom pb-[0.1em] mb-[-0.1em]">
          <m.span
            className={`inline-block ${className ?? ""}`}
            initial={reducedMotion ? false : { y: "110%" }}
            animate={{ y: "0%" }}
            transition={{ duration: 0.85, ease: EASE.out, delay: atraso + i * 0.055 }}
          >
            {palavra}
          </m.span>
          {i < palavras.length - 1 && <span>&nbsp;</span>}
        </span>
      ))}
    </>
  );
}

export function HeroSection() {
  const reducedMotion = useReducedMotion();

  return (
    <section className="relative isolate overflow-hidden pt-20 md:pt-36 pb-10 md:pb-20">
      <HeroBackdrop />

      <div className="relative z-10 mx-auto max-w-6xl px-4 md:px-10">
        <div className="text-center">
          {/* O H1 lido por busca e leitor de tela é fixo; o desenho que gira é só visual. */}
          <h1 className="mx-auto mb-6 text-[62px] font-medium leading-[1.12] tracking-[-0.035em] text-ink max-[1100px]:text-[50px] max-[850px]:text-[34px] max-[420px]:text-[27px]">
            <span className="sr-only">Gestão para quem entrega projetos e obras.</span>
            <span aria-hidden="true">
              <span className="block min-[851px]:whitespace-nowrap">
                <Palavras texto={LINHA_1} atraso={0.1} />
                {/* No celular o verbo tem a própria linha, para o título não pular. */}
                <span className="max-[850px]:flex max-[850px]:justify-center">
                  <span className="max-[850px]:hidden"> </span>
                  <RotatingWord palavras={VERBOS} atraso={0.26} />
                </span>
              </span>
              <span className="block">
                <Palavras texto={LINHA_2} atraso={0.34} />
              </span>
            </span>
          </h1>

          <m.p
            initial={reducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: EASE.out, delay: 0.55 }}
            className="mx-auto mb-8 max-w-xl px-2 text-[14px] leading-relaxed text-ink-soft md:mb-9 md:text-[17px]"
          >
            Propostas, equipe, prazos e financeiro de cada trabalho em um só lugar. Os agentes de IA preparam os
            registros e você aprova.
          </m.p>

          <m.div
            initial={reducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: EASE.out, delay: 0.65 }}
            className="flex flex-col items-center gap-3"
          >
            {/* Lado a lado também no celular: empilhados, os dois botões comiam
                quase um terço da primeira tela. */}
            <BotoesCta local="hero" className="justify-center" />
          </m.div>
        </div>
      </div>

      {/* A cena do produto sobe por cima da paisagem, como na referência. */}
      <m.div
        initial={reducedMotion ? false : { opacity: 0, y: 48 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 1, ease: EASE.out, delay: 0.8 }}
        className="relative z-10 mx-auto max-w-6xl px-4 md:px-10 mt-10 md:mt-20"
      >
        <div className="mx-auto">
          <HeroScene />
        </div>
      </m.div>
    </section>
  );
}
