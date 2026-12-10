import { Link } from "react-router-dom";
import { Download } from "lucide-react";
import { trackCta } from "../analytics";
import { CTASection } from "../components/CTASection";
import { FERRAMENTAS_POR_SLUG } from "../lib/ferramentas";
import { usePageMeta } from "../lib/seo";
import { Faq, Hero, NoPilar } from "./Ferramentas";

/** Arquivos gerados por `scripts/modelo-diario-de-obra.py`. */
const ARQUIVO = "/modelos/modelo-diario-de-obra";
const FORMATOS = [
  { extensao: "docx", rotulo: "Baixar em Word" },
  { extensao: "xlsx", rotulo: "Baixar em Excel" },
  { extensao: "pdf", rotulo: "Baixar em PDF" },
];

export function ModeloDiarioDeObra() {
  const f = FERRAMENTAS_POR_SLUG["modelo-de-diario-de-obra"];
  usePageMeta({ titulo: `${f.tituloSeo} | Pilar`, descricao: f.descricao, caminho: `/ferramentas/${f.slug}` });

  return (
    <>
      <Hero
        h1={f.h1}
        lede="Uma página com o que precisa entrar no diário todo dia: clima, efetivo, atividades, ocorrências, impedimentos, pendências e fotos. Sem cadastro."
      />

      <section className="bg-paper px-5 pb-16 md:px-10 md:pb-20">
        <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0">
            <div className="mb-4 flex flex-wrap gap-3">
              {FORMATOS.map((formato, i) => (
                <a
                  key={formato.extensao}
                  href={`${ARQUIVO}.${formato.extensao}`}
                  download
                  onClick={() => trackCta(`baixar_modelo_diario_${formato.extensao}`, f.slug)}
                  className={
                    i === 0
                      ? "inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-[13.5px] font-medium text-paper hover:bg-ink/85"
                      : "inline-flex items-center gap-2 rounded-full border border-paper-border px-5 py-2.5 text-[13.5px] font-medium text-ink hover:border-ink/40"
                  }
                >
                  <Download className="h-4 w-4" /> {formato.rotulo}
                </a>
              ))}
            </div>
            <img
              src={`${ARQUIVO}.jpg`}
              alt="Prévia do modelo de diário de obra: tabelas de identificação, clima, efetivo, atividades, ocorrências, impedimentos, pendências, fotos e assinaturas."
              width={1588}
              height={2246}
              className="h-auto w-full rounded-[20px] border border-paper-border/80"
            />
          </div>
          <aside className="h-fit lg:sticky lg:top-28">
            <h2 className="mb-3 text-[18px] font-medium text-ink">Como preencher</h2>
            <ol className="flex list-decimal flex-col gap-2 pl-5 text-[14px] leading-relaxed text-ink-soft marker:text-ink-muted">
              <li>Preencha no mesmo dia, antes de liberar a equipe.</li>
              <li>Anote o efetivo por empresa e função, não só o total.</li>
              <li>Em cada atividade, escreva o local e a quantidade.</li>
              <li>Registre o que parou, desde quando e o que destrava.</li>
              <li>Numere as fotos e diga o que cada uma mostra.</li>
              <li>Peça a assinatura do responsável técnico.</li>
            </ol>
            <p className="mt-5 text-[13px] leading-relaxed text-ink-muted">
              O porquê de cada campo está em{" "}
              <Link to="/blog/diario-de-obra-rdo" className="text-ink underline underline-offset-[3px]">
                diário de obra: o que registrar
              </Link>
              .
            </p>
          </aside>
        </div>
      </section>

      <NoPilar
        titulo="O mesmo diário, preenchido no celular."
        texto="No Pilar Campo, o encarregado registra o dia no navegador do celular, mesmo sem sinal, e o escritório recebe o diário pronto, sem ninguém redigitar."
        local={f.slug}
        para="/funcionalidades/diario-de-obra"
        rotulo="Conhecer o diário de obra digital"
      />

      <Faq
        itens={[
          {
            pergunta: "O que não pode faltar no diário de obra?",
            resposta:
              "Obra, data e quem registrou, clima, efetivo, atividades executadas, ocorrências, impedimentos e fotos. O modelo já traz um bloco para cada um.",
          },
          {
            pergunta: "Posso mudar o modelo?",
            resposta:
              "Pode. Os arquivos em Word e Excel são editáveis: acrescente linhas, coloque o logo do escritório ou tire o que a obra não usa.",
          },
          {
            pergunta: "Serve para obra pública?",
            resposta:
              "Contratos públicos e alguns clientes trazem modelo próprio. Confira o que o contrato exige antes de adotar este.",
          },
          {
            pergunta: "O diário de obra precisa ser feito todos os dias?",
            resposta:
              "Sim, em todo dia de trabalho. Vale registrar também o dia sem serviço, com o motivo, porque é o que explica um atraso depois.",
          },
        ]}
      />
      <CTASection />
    </>
  );
}
