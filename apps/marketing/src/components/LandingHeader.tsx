import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronDown, Menu, X } from "lucide-react";
import { trackCta } from "../analytics";
import { useAcesso } from "../loginHint";
import { DEMO_PATH } from "../lib/contato";
import { COLUNAS_MENU, PUBLICOS_NAV } from "../lib/navegacao";
import { Logo } from "./Logo";

const PAINEIS = [
  {
    nome: "Plataforma",
    destaque: "Ver todas as funcionalidades",
    destino: "/funcionalidades",
    imagem: "/screens/projetos.png",
    grupos: COLUNAS_MENU.map((c) => ({
      titulo: c.titulo,
      to: c.href,
      links: c.links.map((l) => ({ ...l, resumo: "" })),
    })),
  },
  {
    nome: "Soluções",
    destaque: "Ver na sua empresa",
    destino: DEMO_PATH,
    imagem: "/screens/obra.png",
    grupos: PUBLICOS_NAV.map((g) => ({ titulo: g.grupo, to: undefined, links: g.links })),
  },
  {
    nome: "Recursos",
    destaque: "Calcule seus honorários",
    destino: "/ferramentas/calculadora-de-honorarios",
    imagem: undefined,
    grupos: [
      {
        titulo: "Aprender",
        to: undefined,
        links: [{ rotulo: "Blog e guias", to: "/blog", resumo: "Gestão de projetos e obras." }],
      },
      {
        titulo: "Ferramentas",
        to: "/ferramentas",
        links: [
          {
            rotulo: "Modelo de proposta",
            to: "/ferramentas/modelo-de-proposta",
            resumo: "Estruture a próxima proposta.",
          },
          {
            rotulo: "Modelo de diário de obra",
            to: "/ferramentas/modelo-de-diario-de-obra",
            resumo: "RDO em Word, Excel ou PDF.",
          },
          {
            rotulo: "Modelo de cronograma de obra",
            to: "/ferramentas/modelo-de-cronograma-de-obra",
            resumo: "Etapas em semanas, no Excel.",
          },
        ],
      },
      {
        titulo: "Avaliar",
        to: undefined,
        links: [
          { rotulo: "Perguntas frequentes", to: "/faq", resumo: "Implantação, acesso e cobrança." },
          { rotulo: "Segurança", to: "/seguranca", resumo: "Entenda como seus dados são tratados." },
          { rotulo: "Pilar ou planilha", to: "/vs/planilha", resumo: "Compare as rotinas de gestão." },
        ],
      },
    ],
  },
];

export function LandingHeader() {
  const [painel, setPainel] = useState<number | null>(null);
  const [mobile, setMobile] = useState(false);
  const { pathname } = useLocation();
  const acesso = useAcesso();
  const header = useRef<HTMLElement>(null);
  const acionador = useRef<HTMLButtonElement | null>(null);
  const menuMobile = useRef<HTMLButtonElement>(null);

  const fechar = () => {
    setPainel(null);
    setMobile(false);
  };

  useEffect(fechar, [pathname]);
  useEffect(() => {
    function tecla(event: KeyboardEvent) {
      if (event.key !== "Escape" || (!mobile && painel === null)) return;
      fechar();
      (mobile ? menuMobile : acionador).current?.focus();
    }
    function fora(event: PointerEvent) {
      if (event.target instanceof Node && !header.current?.contains(event.target)) fechar();
    }
    document.addEventListener("keydown", tecla);
    document.addEventListener("pointerdown", fora);
    return () => {
      document.removeEventListener("keydown", tecla);
      document.removeEventListener("pointerdown", fora);
    };
  }, [mobile, painel]);

  const link = "block rounded-xl px-3 py-2 text-sm text-ink hover:bg-card-brand-soft focus-visible:outline-2";
  const demo = "rounded-full bg-card-brand px-4 py-2.5 text-sm font-medium text-ink hover:bg-card-brand-soft";

  return (
    <header
      ref={header}
      className="fixed inset-x-0 z-50 px-3 md:px-6"
      style={{ top: "var(--frame-w)", paddingTop: "env(safe-area-inset-top, 0px)" }}
    >
      <div className="relative mx-auto max-w-[1216px] rounded-b-[22px] bg-frame shadow-md">
        <div className="flex h-16 items-center justify-between gap-4 px-5 lg:grid lg:h-20 lg:grid-cols-[1fr_auto_1fr] lg:px-7">
          <Link to="/" aria-label="Pilar, página inicial" onClick={fechar} className="lg:justify-self-start">
            <Logo size="sm" className="text-ink" />
          </Link>
          <button
            ref={menuMobile}
            type="button"
            className="rounded-xl p-2 lg:hidden"
            aria-label={mobile ? "Fechar menu" : "Abrir menu"}
            aria-controls="navegacao-pilar"
            aria-expanded={mobile}
            onClick={() => {
              setPainel(null);
              setMobile(!mobile);
            }}
          >
            {mobile ? <X /> : <Menu />}
          </button>
          <nav
            id="navegacao-pilar"
            aria-label="Principal"
            className={`${mobile ? "flex" : "hidden"} absolute inset-x-0 top-full max-h-[calc(100dvh-6rem)] flex-col overflow-y-auto rounded-b-2xl bg-frame p-3 shadow-lg lg:contents`}
          >
            <div className="flex flex-col lg:flex-row lg:items-center">
              {PAINEIS.map((item, index) => (
                <div key={item.nome}>
                  <button
                    type="button"
                    aria-expanded={painel === index}
                    aria-controls={`painel-pilar-${index}`}
                    className={`${link} flex w-full items-center justify-between gap-2`}
                    onClick={(event) => {
                      acionador.current = event.currentTarget;
                      setPainel(painel === index ? null : index);
                    }}
                  >
                    {item.nome}
                    <ChevronDown size={15} aria-hidden="true" />
                  </button>
                  <div
                    id={`painel-pilar-${index}`}
                    hidden={painel !== index}
                    className="lg:absolute lg:inset-x-0 lg:top-full lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto lg:rounded-b-3xl lg:border lg:border-paper-border lg:bg-frame lg:p-5 lg:shadow-xl"
                  >
                    <div className="grid gap-3 lg:grid-cols-[210px_1fr]">
                      <Link
                        to={item.destino}
                        onClick={fechar}
                        className="rounded-2xl bg-card-brand-soft p-4 font-medium text-ink"
                      >
                        {item.imagem && (
                          <img src={item.imagem} alt="" loading="lazy" className="mb-3 hidden rounded-lg lg:block" />
                        )}
                        {item.destaque} <span aria-hidden="true">→</span>
                      </Link>
                      <div className="grid gap-4 lg:grid-cols-3">
                        {item.grupos.map((grupo) => (
                          <div key={grupo.titulo}>
                            {grupo.to ? (
                              <Link to={grupo.to} onClick={fechar} className={`${link} font-semibold`}>
                                {grupo.titulo}
                              </Link>
                            ) : (
                              <p className="px-3 py-2 text-sm font-semibold text-ink">{grupo.titulo}</p>
                            )}
                            {grupo.links.map((l) => (
                              <Link key={l.to} to={l.to} onClick={fechar} className={link}>
                                {l.rotulo}
                                {l.resumo && <span className="block text-xs text-ink-muted">{l.resumo}</span>}
                              </Link>
                            ))}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
              <Link to="/planos" onClick={fechar} className={link}>
                Planos
              </Link>
            </div>
            <div className="flex flex-col lg:flex-row lg:items-center lg:gap-2 lg:justify-self-end">
              <a href={acesso.href} onClick={() => trackCta(acesso.evento, "header")} className={link}>
                {acesso.rotulo}
              </a>
              <Link
                to={DEMO_PATH}
                onClick={() => {
                  trackCta("agende_demo", "header");
                  fechar();
                }}
                className={demo}
              >
                Agendar demonstração
              </Link>
            </div>
          </nav>
        </div>
      </div>
    </header>
  );
}
