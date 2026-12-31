import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, LayoutDashboard, SlidersHorizontal, Sparkles, Sun } from "lucide-react";
import { analytics } from "@/lib/analytics";
import { usePermissions } from "@/hooks/usePermissions";
import { usePainelGestao } from "@/pages/inicio/hooks/usePainelGestao";
import { usePainelLayout } from "@/pages/inicio/hooks/usePainelLayout";
import { useResumoSemanal } from "@/pages/inicio/hooks/useResumoSemanal";
import { useTemaInicio } from "@/pages/inicio/hooks/useTemaInicio";
import { useAuth } from "@/contexts/AuthContext";
import { usePageTitle } from "@/hooks/usePageTitle";
import { PageLayout } from "@/components/PageLayout";
import { SectionTabs, type SectionTab } from "@/components/SectionTabs";
import { PageHeader } from "@/components/PageHeader";
import { DataFrescor } from "@/components/DataFrescor";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useSidebar } from "@/components/ui/sidebar";
import { CartaoBoasVindas } from "./CartaoBoasVindas";
import { ConviteInstalarApp } from "@/components/instalar/ConviteInstalarApp";
import { PainelGrid } from "./painel/PainelGrid";
import { HeroInicio } from "./hero/HeroInicio";
import { LAYOUT_PADRAO } from "./painel/catalogo";
import { FaixaIndicadores } from "./hoje/FaixaIndicadores";
import { Hoje } from "./hoje/Hoje";

const ABAS: SectionTab[] = [
  { id: "hoje", label: "Hoje", icon: Sun },
  { id: "empresa", label: "Empresa", icon: LayoutDashboard },
];

/**
 * /inicio: painel do escritório, montado pelo usuário (SPEC 092, ADR 0037 e 0038).
 *
 * A tela nasce enxuta, com os números que o design partner pediu (total de
 * projetos, concluídos, atrasados), e cresce só onde a pessoa escolhe. Quem
 * decide o conteúdo é o layout salvo em `profiles.painel_layout`; quem decide o
 * que existe no catálogo é a permissão de quem abre.
 *
 * Widget financeiro existe no catálogo, mas nunca no padrão: dinheiro no
 * /inicio é opt-in de quem já pode ver dinheiro em qualquer outra tela.
 *
 * Duas abas (SPEC 179): Hoje abre com o que pede a pessoa; Empresa é o painel personalizável.
 *
 * O cabeçalho (SPEC 121) abre Empresa com a saudação e o resumo da semana escrito por IA:
 * da empresa inteira para quem vê dinheiro, só do que é seu para os demais.
 */

export default function Inicio() {
  usePageTitle("Início");
  const navigate = useNavigate();
  const { can } = usePermissions();
  // Com o menu aberto no computador, Hoje e Empresa moram nele; as abas ficam para o resto.
  const { state: menu, isMobile } = useSidebar();
  const abasNoMenu = !isMobile && menu === "expanded";

  const { profile } = useAuth();
  const painel = usePainelGestao();
  const resumo = useResumoSemanal(true);
  const cabecalho = useTemaInicio();
  const { layout, salvar, restaurarPadrao, salvando } = usePainelLayout(LAYOUT_PADRAO);
  const [params, setParams] = useSearchParams();
  const aba = params.get("aba") === "empresa" ? "empresa" : "hoje";
  const [editandoPainel, setEditando] = useState(false);
  const editando = editandoPainel && aba === "empresa";
  const [pergunta, setPergunta] = useState("");

  const podeAgentes = can("ai_chat");

  const perguntar = () => {
    const prompt = pergunta.trim();
    // Instrumenta a porta de entrada do agente (não envia o texto: PII).
    analytics.track("inicio_agentes_abrir", { origem: "barra_inicio", com_texto: prompt.length > 0 });
    navigate("/agentes", prompt ? { state: { prompt } } : undefined);
  };

  // Porta dos agentes: logo abaixo do resumo (2º item da tela). Não é indicador, é ação.
  // S8 decidido 10/12/2026 (Matheus): MANTER aqui e o item fixo "Agentes" na
  // navegação desktop, assumindo a IA como recurso central. Não remover.
  const barraAgentes = podeAgentes && !editando && (
    <section aria-label="Agentes">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          perguntar();
        }}
        className="flex items-center gap-3 rounded-lg border border-border/60 bg-white py-2 pl-3 pr-2 shadow-card focus-within:ring-2 focus-within:ring-brand/60"
      >
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand text-ink">
          <Sparkles size={18} />
        </span>
        <input
          value={pergunta}
          onChange={(event) => setPergunta(event.target.value)}
          placeholder="Pergunte aos agentes"
          className="flex-1 bg-transparent py-1.5 text-base text-ink outline-hidden placeholder:text-ink-muted"
          aria-label="Perguntar aos agentes"
        />
        <button
          type="submit"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-control bg-brand text-ink transition-opacity hover:opacity-90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand/60"
          aria-label="Abrir conversa com os agentes"
        >
          <ArrowRight size={18} />
        </button>
      </form>
    </section>
  );

  // Saudação com o resumo da semana: fala do escritório, por isso mora em Empresa.
  const renderHero = (acoes: React.ReactNode) => (
    <HeroInicio
      nome={profile?.first_name?.trim() || null}
      tema={cabecalho.tema}
      mostrarResumo={cabecalho.mostrarResumo}
      editando={editando}
      acoes={acoes}
      onTema={cabecalho.setTema}
      onMostrarResumo={cabecalho.setMostrarResumo}
      resumo={{
        estado: resumo.estado,
        resumo: resumo.resumo,
        erro: resumo.erro,
        onTentarDeNovo: resumo.tentarDeNovo,
      }}
    />
  );

  return (
    <PageLayout
      // O cabeçalho da tela já abre com a saudação: o respiro do topo cai de 40 para 20 px.
      className="pt-5 md:pt-5 xl:pt-5 2xl:pt-5"
      containerClassName="space-y-0"
      header={
        <PageHeader title="Início">
          <DataFrescor
            updatedAt={painel.dataUpdatedAt}
            isFetching={painel.isFetching}
            onRefresh={() => void painel.refetch()}
            compactOnMobile
          />
          {/* Gatilho discreto: texto e ícone, sem caixa. Em edição, os botões vão no cabeçalho da tela. */}
          {aba === "empresa" && !editando && (
            <Button
              variant="ghost"
              size="xs"
              className="w-8 p-0 text-muted-foreground hover:text-ink"
              onClick={() => setEditando(true)}
              aria-label="Personalizar"
              title="Personalizar"
            >
              <SlidersHorizontal size={16} aria-hidden="true" />
            </Button>
          )}
        </PageHeader>
      }
      tabs={
        abasNoMenu ? undefined : (
          <SectionTabs
            tabs={ABAS}
            value={aba}
            onValueChange={(v) => setParams(v === "empresa" ? { aba: v } : {}, { replace: true })}
            ariaLabel="Seções do início"
          />
        )
      }
    >
      <div className="flex flex-col gap-5">
        {/* Primeiro acesso (SPEC 149): os três pilares e o primeiro passo de cada um. */}
        {!editando && <CartaoBoasVindas />}

        {/* Celular aberto pelo navegador: convite para pôr o Pilar na tela inicial. */}
        {!editando && <ConviteInstalarApp publico="escritorio" />}

        {painel.isLoading ? (
          <>
            {aba === "empresa" && renderHero(null)}
            <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-12">
              {["inteira", "meia", "meia"].map((tamanho, i) => (
                <div key={i} className={tamanho === "inteira" ? "lg:col-span-12" : "lg:col-span-6"}>
                  <Skeleton className="h-[132px] w-full rounded-lg" />
                </div>
              ))}
            </div>
          </>
        ) : painel.isError ? (
          <>
            {aba === "empresa" && renderHero(null)}
            <div className="rounded-lg border border-danger-soft-border bg-danger-soft px-4 py-3 text-sm text-danger-strong">
              Não foi possível carregar o painel.{" "}
              <button type="button" onClick={() => void painel.refetch()} className="underline">
                Tentar de novo
              </button>
            </div>
          </>
        ) : painel.data && aba === "hoje" ? (
          <Hoje data={painel.data} nome={profile?.first_name?.trim() || null} barra={barraAgentes} />
        ) : painel.data ? (
          <>
            {/* Os números do mês e o resumo da semana moram em Empresa; os agentes, só em Hoje. */}
            {!editando && renderHero(null)}
            {!editando && <FaixaIndicadores data={painel.data} />}
            <PainelGrid
              key={editando ? "edicao" : "leitura"}
              data={painel.data}
              layout={layout}
              editando={editando}
              salvando={salvando}
              onEditar={setEditando}
              onSalvar={salvar}
              onRestaurar={restaurarPadrao}
              hero={editando ? renderHero : undefined}
            />
          </>
        ) : null}
      </div>
    </PageLayout>
  );
}
