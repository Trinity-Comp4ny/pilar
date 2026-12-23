import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { m, useReducedMotion } from "framer-motion";
import { ArrowRight, Check, WifiOff } from "lucide-react";
import { Reveal } from "./Reveal";
import { EASE } from "../lib/motion";

/**
 * Funcionalidades: cada cartão desenha o que o recurso faz. Só entra o que está
 * no ar; o que ainda não está leva o selo "Em breve".
 */

const VISTA = { once: true, amount: 0.35 } as const;

/**
 * Cabeçalho comum dos cartões: rótulo, título, legenda à esquerda e a seta de
 * navegação à direita, na mesma linha. O que varia entre os cartões é o corpo,
 * nunca este topo, senão o visitante reaprende a navegar a cada cartão.
 */
function CabecalhoCartao({
  rotulo,
  titulo,
  legenda,
  href,
  escuro,
}: {
  rotulo: string;
  titulo: string;
  legenda: string;
  href: string;
  escuro?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        {/* Alphas no piso de 4.5:1 do WCAG AA: sobre o verde da marca e sobre o
            paper, ink precisa de 65 e white de 50. Rótulo e legenda mantêm a
            diferença de peso, só uma faixa acima. */}
        <p className={`mb-1.5 text-xs uppercase tracking-[0.16em] ${escuro ? "text-white/70" : "text-ink/70"}`}>
          {rotulo}
        </p>
        <h3
          className={`mb-1.5 text-[20px] md:text-[22px] font-medium tracking-tight leading-[1.15] ${
            escuro ? "text-white" : "text-ink"
          }`}
        >
          {titulo}
        </h3>
        <p className={`text-[12.5px] leading-snug ${escuro ? "text-white/85" : "text-ink/85"}`}>{legenda}</p>
      </div>
      <Link
        to={href}
        aria-label={`Ver ${rotulo}`}
        className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-control border transition-colors ${
          escuro
            ? "border-white/20 text-white hover:bg-white hover:text-ink"
            : "border-ink/15 text-ink hover:bg-ink hover:text-white"
        }`}
      >
        <ArrowRight className="h-4 w-4" strokeWidth={1.9} />
      </Link>
    </div>
  );
}

/** Moldura comum dos cartões claros: cabeçalho em cima, desenho embaixo. */
function Cartao({
  children,
  atraso = 0,
  className = "bg-frame border border-paper-border/80",
  cena,
}: {
  children: ReactNode;
  atraso?: number;
  className?: string;
  /** Cartão que não descreve o que está no ar: fica fora do /index.md. */
  cena?: boolean;
}) {
  return (
    <Reveal variant="scale" delay={atraso} className="h-full">
      <div data-cena={cena || undefined} className={`flex h-full flex-col rounded-2xl p-7 ${className}`}>
        {children}
      </div>
    </Reveal>
  );
}

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <span className="flex items-center justify-between gap-4 text-[11.5px]">
      <span className="text-ink-soft">{rotulo}</span>
      <span className="font-semibold tabular-nums text-ink">{valor}</span>
    </span>
  );
}

/** Obra por cômodo: ainda não está no ar, por isso o selo "Em breve". */
function CartaoComodos() {
  const reducedMotion = useReducedMotion();
  const comodos = [
    ["Sala de TV", 70],
    ["Cozinha", 55],
    ["Serviço", 20],
    ["Banho social", 70],
    ["Circulação", 80],
    ["Quarto 1", 95],
    ["Suíte", 60],
    ["Varanda", 100],
  ] as const;

  return (
    <Cartao cena className="bg-card-brand">
      <span className="mb-3 self-start rounded-tag bg-ink px-3 py-1 text-xs font-semibold text-white">Em breve</span>
      <CabecalhoCartao
        rotulo="Obra por cômodo"
        titulo="A planta mostra o que avançou"
        legenda="Avanço de cada cômodo direto na planta da obra."
        href="/obra"
      />
      <div className="mt-6 grid flex-1 grid-cols-2 gap-1.5 rounded-xl bg-frame p-3 sm:grid-cols-4">
        {comodos.map(([nome, pct], i) => (
          <m.div
            key={nome}
            className="relative flex min-h-[76px] flex-col justify-between overflow-hidden rounded-md border border-ink/10 p-2.5"
            initial={reducedMotion ? false : { opacity: 0, scale: 0.94 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={VISTA}
            transition={{ duration: 0.4, delay: 0.15 + i * 0.07, ease: EASE.out }}
          >
            <span
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 bg-brand/45"
              style={{ height: `${pct}%` }}
            />
            <span className="relative text-xs font-medium text-ink">{nome}</span>
            <span className="relative text-[13px] font-semibold tabular-nums text-ink">{pct}%</span>
          </m.div>
        ))}
      </div>
    </Cartao>
  );
}

function CartaoComercial() {
  return (
    <Cartao atraso={0.08}>
      <CabecalhoCartao
        rotulo="Comercial"
        titulo="Da proposta aceita ao projeto"
        legenda="Leads, propostas e acompanhamento. O aceite abre o projeto com as parcelas."
        href="/gestao"
      />
      <div data-cena className="mt-auto flex flex-col gap-2 pt-6">
        <div className="rounded-xl border border-paper-border/70 p-4">
          <Linha rotulo="Proposta · Centro cirúrgico" valor="Aceita" />
          <p className="mt-2 text-[20px] font-semibold tabular-nums text-ink">R$ 128.400</p>
        </div>
        <div className="rounded-xl bg-card-brand-soft p-4">
          <Linha rotulo="Projeto criado" valor="4 disciplinas · 3 parcelas" />
        </div>
      </div>
    </Cartao>
  );
}

function CartaoFinanceiro() {
  return (
    <Cartao atraso={0.16}>
      <CabecalhoCartao
        rotulo="Financeiro"
        titulo="O caixa de cada contrato"
        legenda="Parcelas, contas e compras ligadas ao projeto."
        href="/gestao"
      />
      <div data-cena className="mt-auto flex flex-col gap-2 pt-6">
        <Linha rotulo="Recebido" valor="R$ 85.600" />
        <Linha rotulo="A receber" valor="R$ 42.800" />
        <Linha rotulo="Despesas do projeto" valor="R$ 51.200" />
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-paper-alt">
          <span className="block h-full w-2/3 rounded-full bg-brand" />
        </div>
        <span className="text-xs text-ink-muted">2 de 3 parcelas recebidas</span>
      </div>
    </Cartao>
  );
}

/** Cartão 2: Projetos, o cronograma na lavagem clara. */
function CartaoProjetos() {
  const reducedMotion = useReducedMotion();
  const barras = [
    { nome: "Estrutural", inicio: 0, larg: 0.5, tom: "bg-status-done", pct: "100%" },
    { nome: "Elétrico", inicio: 0.18, larg: 0.46, tom: "bg-status-done", pct: "100%" },
    { nome: "Climatização", inicio: 0.4, larg: 0.52, tom: "bg-status-progress", pct: "45%" },
  ];

  return (
    <Reveal variant="scale" delay={0.08} className="h-full">
      <div className="flex h-full flex-col rounded-2xl bg-card-brand-soft p-7">
        <CabecalhoCartao
          rotulo="Projetos"
          titulo="Disciplina, prazo e responsável"
          legenda="Mudou o escopo contratado, vira aditivo."
          href="/projetos"
        />

        <div aria-hidden="true" className="mt-6 rounded-xl border border-paper-border/70 bg-frame p-4">
          {/* Régua de meses: sem ela as barras não significam prazo. */}
          <div className="mb-2.5 flex gap-2 pl-[80px]">
            {["ago", "set", "out", "nov"].map((mes) => (
              <span key={mes} className="flex-1 text-center text-[7.5px] uppercase tracking-wider text-ink-muted">
                {mes}
              </span>
            ))}
          </div>

          <div className="relative">
            {barras.map((b, i) => (
              <div key={b.nome} className="mb-2.5 flex items-center gap-2.5 last:mb-0">
                <span className="w-[74px] shrink-0 truncate text-[9px] text-ink-soft">{b.nome}</span>
                <span className="relative h-3.5 flex-1">
                  <m.span
                    className={`absolute top-0 flex h-full items-center rounded-[4px] px-1.5 ${b.tom}`}
                    style={{ left: `${b.inicio * 100}%`, width: `${b.larg * 100}%` }}
                    initial={reducedMotion ? false : { scaleX: 0, originX: 0 }}
                    whileInView={{ scaleX: 1 }}
                    viewport={VISTA}
                    transition={{ duration: 0.65, delay: 0.2 + i * 0.14, ease: EASE.out }}
                  >
                    <span className="truncate text-[6.5px] font-medium text-ink">{b.pct}</span>
                  </m.span>
                </span>
              </div>
            ))}

            {/* Linha de hoje, atravessando as três barras. */}
            <m.span
              className="absolute bottom-0 top-0 w-px bg-ink/25"
              style={{ left: "calc(80px + 46%)" }}
              initial={reducedMotion ? false : { scaleY: 0, originY: 0 }}
              whileInView={{ scaleY: 1 }}
              viewport={VISTA}
              transition={{ duration: 0.5, delay: 0.6, ease: EASE.out }}
            />
          </div>

          <m.p
            className="mt-3 border-t border-paper-border/60 pt-2.5 text-[9px] text-ink-muted"
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={VISTA}
            transition={{ duration: 0.4, delay: 0.75 }}
          >
            Concluiu, <span className="font-medium text-ink">próximo avisado na hora</span>
          </m.p>
        </div>
      </div>
    </Reveal>
  );
}

/**
 * Cartão 4: Pilar Campo, o único escuro do bento: o canteiro é outro mundo,
 * e a cor diz isso antes do texto. O corpo mostra o registro do dia com as
 * fotos e a fila offline virando sincronizado, que é a promessa inteira do
 * módulo em uma cena.
 */
function CartaoCampo() {
  return (
    <Reveal variant="scale" delay={0.24} className="h-full">
      <div className="flex h-full flex-col rounded-2xl bg-ink p-7">
        <CabecalhoCartao
          escuro
          rotulo="Pilar Campo"
          titulo="O canteiro registra pelo celular"
          legenda="Diário, fotos e medição. Sem sinal, fica na fila e sobe sozinho."
          href="/campo"
        />

        <div aria-hidden="true" className="mt-6 rounded-xl border border-white/10 bg-white/6 p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[9px] uppercase tracking-[0.09em] text-white/50">
              <WifiOff className="h-3 w-3" strokeWidth={2.2} />
              Sem sinal · na fila
            </span>
            <m.span
              className="flex items-center gap-1 text-[9.5px] font-medium text-brand"
              initial={{ opacity: 0 }}
              whileInView={{ opacity: 1 }}
              viewport={VISTA}
              transition={{ duration: 0.4, delay: 0.9 }}
            >
              <Check className="h-3 w-3" strokeWidth={2.5} />
              Sincronizado às 7h32
            </m.span>
          </div>

          <div className="flex items-center gap-2.5">
            {[0, 1, 2].map((i) => (
              <m.span
                key={i}
                className="h-11 w-11 shrink-0 rounded-md border border-white/10 bg-linear-to-br from-white/20 to-white/5"
                initial={{ opacity: 0, scale: 0.85 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={VISTA}
                transition={{ duration: 0.4, delay: 0.25 + i * 0.1, ease: EASE.out }}
              />
            ))}
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-white">Diário de hoje</p>
              <p className="text-[9.5px] text-white/70">3 fotos · frente Estrutura</p>
            </div>
          </div>
        </div>
      </div>
    </Reveal>
  );
}

/**
 * Cartão 5: Portal do cliente. O corpo é a experiência do cliente em
 * miniatura: a barra de endereço com o link (a promessa "é só um link"),
 * o andamento que ele vê, e o "visto às 9h14" que prova que ele acompanha
 * sozinho, sem cobrar relatório de ninguém.
 */
function CartaoPortal() {
  const reducedMotion = useReducedMotion();

  return (
    <Reveal variant="scale" delay={0.32} className="h-full">
      <div className="flex h-full flex-col rounded-2xl bg-card-brand-soft p-7">
        <CabecalhoCartao
          rotulo="Portal do cliente"
          titulo="Seu cliente acompanha por uma plataforma"
          legenda="Andamento, entregas e parcelas pelo navegador."
          href="/portal"
        />

        <div aria-hidden="true" className="mt-6 rounded-xl border border-paper-border/70 bg-frame p-4">
          <div className="mb-3.5 flex items-center gap-2 rounded-control bg-paper-alt px-3.5 py-2">
            <span className="h-2 w-2 shrink-0 rounded-full bg-brand" />
            <span className="truncate text-xs text-ink-soft">pilar.app/portal/centro-cirurgico</span>
          </div>

          <div className="flex items-center gap-3.5">
            <div className="relative h-[52px] w-[52px] shrink-0">
              <svg viewBox="0 0 44 44" className="h-full w-full -rotate-90">
                <circle cx="22" cy="22" r="19" fill="none" stroke="hsl(var(--border-landing))" strokeWidth="5" />
                <m.circle
                  cx="22"
                  cy="22"
                  r="19"
                  fill="none"
                  stroke="hsl(var(--brand-accent))"
                  strokeWidth="5"
                  strokeLinecap="round"
                  pathLength={1}
                  initial={reducedMotion ? false : { pathLength: 0 }}
                  whileInView={{ pathLength: 0.72 }}
                  viewport={VISTA}
                  transition={{ duration: 1.1, delay: 0.2, ease: EASE.out }}
                />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center text-xs font-semibold tabular-nums text-ink">
                72%
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-ink">Centro cirúrgico</p>
              <p className="text-[9.5px] text-ink-muted">Parcela 2 de 3 · R$ 42.800</p>
            </div>

            <div className="shrink-0 text-right">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-brand text-[9px] font-semibold text-ink ring-2 ring-frame">
                MA
              </span>
              <p className="mt-1 text-[8.5px] text-ink-muted">visto às 9h14</p>
            </div>
          </div>
        </div>
      </div>
    </Reveal>
  );
}

export function BentoSection() {
  return (
    <section id="produto" className="w-full bg-paper px-5 md:px-10 pb-16 md:pb-28 scroll-mt-28">
      <div className="max-w-6xl mx-auto">
        <Reveal variant="up" className="max-w-2xl mb-8">
          <h2 className="text-h1 font-medium tracking-[-0.035em] text-ink">
            Cada módulo resolve uma fase. <span className="italic text-ink/70">Juntos, fecham o ciclo.</span>
          </h2>
        </Reveal>

        <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
          <CartaoComodos />
          <CartaoCampo />
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <CartaoProjetos />
          <CartaoComercial />
          <CartaoFinanceiro />
        </div>
        <div className="mt-4">
          <CartaoPortal />
        </div>
      </div>
    </section>
  );
}
