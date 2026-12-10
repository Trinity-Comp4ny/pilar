import { Link } from "react-router-dom";
import { CTASection } from "../components/CTASection";
import { ModeloParaBaixar } from "../components/ModeloParaBaixar";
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

      <ModeloParaBaixar
        arquivo={ARQUIVO}
        formatos={FORMATOS}
        evento="modelo_diario"
        local={f.slug}
        previa={{
          alt: "Prévia do modelo de diário de obra: tabelas de identificação, clima, efetivo, atividades, ocorrências, impedimentos, pendências, fotos e assinaturas.",
          largura: 1588,
          altura: 2246,
        }}
      >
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
      </ModeloParaBaixar>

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
