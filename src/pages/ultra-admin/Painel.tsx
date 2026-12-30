import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, MessageCircle } from "lucide-react";
import { PilarPage } from "@/components/PilarPage";
import { EmptyState } from "@/components/EmptyState";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { useFeedbackNovosCount } from "@/hooks/useFeedbackNovosCount";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { usePageTitle } from "@/hooks/usePageTitle";
import { cn } from "@/lib/utils";
import { FiltroChips } from "./components/FiltroChips";
import { ReceitaMensal } from "./components/ReceitaMensal";
import { useCustosIa } from "./custos";
import { useIncidentes } from "./hooks";
import { clientesEmRisco, outrosAvisos, receitaPorMes, testesTerminando, type LinhaContato } from "./painelLib";
import type { Receita } from "./time/api";
import { useReceita, useSaudeEmpresas } from "./time/hooks";
import { taxa } from "./time/lib";

type Janela = "30" | "90";

const JANELAS = [
  { value: "30" as const, label: "30 dias" },
  { value: "90" as const, label: "90 dias" },
];

/**
 * Painel do Ultra (SPEC 223): receita, clientes em risco de sair e vendas numa tela só.
 * Só o ultra admin chega aqui (UltraAdminRoute) e as RPCs conferem de novo no banco.
 */
export default function Painel() {
  usePageTitle("Painel · Ultra admin");
  const [janela, setJanela] = useState<Janela>("30");
  const receitaQ = useReceita(Number(janela), { manterAnterior: true });
  const saudeQ = useSaudeEmpresas();

  return (
    <PilarPage title="Painel">
      <FiltroChips ariaLabel="Período" opcoes={JANELAS} value={janela} onChange={setJanela} />
      {receitaQ.error || saudeQ.error ? (
        <EmptyState
          title="Não deu para carregar o painel"
          description="Tente de novo. Se continuar, saia e entre outra vez com o segundo fator."
          action={{
            label: "Tentar de novo",
            onClick: () => {
              void receitaQ.refetch();
              void saudeQ.refetch();
            },
          }}
        />
      ) : !receitaQ.data || !saudeQ.data ? (
        <Esqueleto forma="painel" />
      ) : (
        <Conteudo receita={receitaQ.data} saude={saudeQ.data} dias={receitaQ.data.dias} />
      )}
    </PilarPage>
  );
}

function Conteudo({
  receita,
  saude,
  dias,
}: {
  receita: Receita;
  saude: NonNullable<ReturnType<typeof useSaudeEmpresas>["data"]>;
  dias: number;
}) {
  const dinheiro = useMoneyMask();
  const { profile } = useAuth();
  const remetente = profile?.first_name?.trim() || "a equipe";
  const custosQ = useCustosIa();
  const incidentesQ = useIncidentes();
  const { data: atendimentosNovos = 0 } = useFeedbackNovosCount(true);

  const risco = useMemo(() => clientesEmRisco(receita, saude, remetente), [receita, saude, remetente]);
  const testes = useMemo(() => testesTerminando(receita, remetente), [receita, remetente]);
  const avisos = outrosAvisos({
    saude,
    custos: custosQ.data,
    atendimentosNovos,
    incidentesAbertos: (incidentesQ.data ?? []).filter((i) => i.status !== "resolvido").length,
  });

  const reais = (v: number) => dinheiro(v, { decimals: 0 });
  const mudou = receita.entrou_valor - receita.saiu_valor;
  const valorEmRisco = risco.reduce((s, c) => s + c.valor, 0);
  const entraram = `${receita.novos_pagantes} ${receita.novos_pagantes === 1 ? "entrou" : "entraram"}`;
  const vencendo = testes.length;

  const numeros = [
    {
      rotulo: "Receita por mês",
      valor: reais(receita.mrr),
      detalhe:
        mudou === 0
          ? `Igual a ${dias} dias atrás`
          : `${reais(Math.abs(mudou))} a ${mudou > 0 ? "mais" : "menos"} que há ${dias} dias`,
    },
    {
      rotulo: "Clientes pagantes",
      valor: receita.pagantes,
      detalhe: `${entraram}, ${receita.saiu} ${receita.saiu === 1 ? "saiu" : "saíram"}`,
    },
    {
      rotulo: "Em risco de sair",
      valor: risco.length,
      detalhe: risco.length > 0 ? `${reais(valorEmRisco)} por mês` : "Ninguém por enquanto",
      alerta: risco.length > 0,
    },
    {
      rotulo: "Testando agora",
      valor: receita.em_teste,
      detalhe:
        vencendo > 0
          ? `${vencendo} ${vencendo === 1 ? "termina" : "terminam"} em 48 horas`
          : "Nenhum termina em 48 horas",
    },
  ];

  return (
    <>
      <Card className="overflow-hidden border-black/5 shadow-none">
        <dl className="grid grid-cols-2 gap-px bg-black/5 lg:grid-cols-4">
          {numeros.map((n) => (
            <div key={n.rotulo} className="min-w-0 bg-card p-4">
              <dt className="text-[13px] text-ink-soft">{n.rotulo}</dt>
              <dd
                key={String(n.valor)}
                className={cn(
                  "chega mt-1 truncate text-2xl font-medium tracking-tight tabular-nums",
                  n.alerta ? "text-danger-strong" : "text-ink"
                )}
              >
                {n.valor}
              </dd>
              <dd className="mt-1 text-xs tabular-nums text-ink-muted">{n.detalhe}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <div className="grid gap-4 lg:grid-cols-5">
        <Bloco titulo="Clientes em risco de sair" className="pb-2 lg:col-span-3">
          {risco.length === 0 ? (
            <Vazio>Nenhum cliente pagante em risco.</Vazio>
          ) : (
            <ul className="divide-y divide-black/5">
              {risco.map((c) => (
                <Contato key={c.id} linha={c} destaque>
                  <span className="text-ink md:block md:text-sm">
                    {reais(c.valor)}
                    <span className="md:hidden"> por mês · </span>
                  </span>
                  <span>{c.nota}</span>
                </Contato>
              ))}
            </ul>
          )}
        </Bloco>

        <Bloco titulo="Receita mês a mês" lado="em mil reais" className="flex flex-col lg:col-span-2">
          <ReceitaMensal meses={receitaPorMes(receita)} />
          <dl className="mt-3 grid grid-cols-3 border-t border-black/5 text-xs">
            {[
              ["Entrou", reais(receita.entrou_valor)],
              ["Saiu", reais(receita.saiu_valor)],
              ["IA neste mês", custosQ.data ? reais(custosQ.data.totais.custo) : "-"],
            ].map(([rotulo, valor], i) => (
              <div key={rotulo} className={cn("min-w-0 px-4 py-3", i > 0 && "border-l border-black/5")}>
                <dt className="text-ink-muted">{rotulo}</dt>
                <dd className="mt-0.5 truncate text-sm tabular-nums text-ink">{valor}</dd>
              </div>
            ))}
          </dl>
        </Bloco>
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <Bloco titulo="Vendas" lado={`últimos ${dias} dias`} className="pb-4 lg:col-span-3">
          <div className="grid gap-6 px-4 pt-1 md:grid-cols-2">
            <Funil
              titulo="Você procurando clientes"
              etapas={[
                ["Empresas chamadas", receita.prospeccao.empresas],
                ["Responderam", receita.prospeccao.respostas],
                ["Marcaram reunião", receita.prospeccao.reunioes],
              ]}
            />
            <Funil
              titulo="Quem chegou pelo site"
              etapas={[
                ["Criaram a conta", receita.site.contas],
                ["Cadastraram um projeto", receita.site.ativadas],
                ["Já pagam", receita.site.pagantes],
              ]}
            />
          </div>
        </Bloco>

        <Bloco titulo="Testes terminando" className="pb-2 lg:col-span-2">
          {testes.length === 0 ? (
            <Vazio>Nenhum teste termina nas próximas 48 horas.</Vazio>
          ) : (
            <ul className="divide-y divide-black/5">
              {testes.map((t) => (
                <Contato key={t.id} linha={t} />
              ))}
            </ul>
          )}
        </Bloco>
      </div>

      {avisos.length > 0 && (
        <Bloco titulo="Também pede atenção" className="pb-2">
          <ul className="divide-y divide-black/5">
            {avisos.map((a) => (
              <li key={a.id}>
                <Link
                  to={a.to}
                  className="flex min-h-11 items-center justify-between gap-3 px-4 py-2.5 text-sm text-ink transition-colors hover:bg-muted/60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  {a.texto}
                  <ChevronRight size={14} className="shrink-0 text-ink-muted" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </Bloco>
      )}
    </>
  );
}

function Bloco({
  titulo,
  lado,
  className,
  children,
}: {
  titulo: string;
  lado?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Card role="region" aria-label={titulo} className={cn("border-black/5 shadow-none", className)}>
      <div className="flex items-baseline justify-between gap-3 px-4 pb-2 pt-4">
        <h2 className="text-sm font-medium text-ink">{titulo}</h2>
        {lado && <span className="shrink-0 text-xs text-ink-muted">{lado}</span>}
      </div>
      {children}
    </Card>
  );
}

const Vazio = ({ children }: { children: string }) => <p className="px-4 py-6 text-sm text-ink-muted">{children}</p>;

/** Uma empresa, o motivo e o próximo passo. O WhatsApp abre com o texto pronto; quem envia é a pessoa. */
function Contato({
  linha,
  destaque = false,
  children,
}: {
  linha: LinhaContato;
  destaque?: boolean;
  children?: ReactNode;
}) {
  const empresa = `/ultra-admin/empresas/${linha.id}`;
  return (
    <li className="flex items-center gap-4 px-4 py-3">
      <div className="min-w-0 flex-1 md:flex md:items-center md:justify-between md:gap-4">
        <div className="min-w-0">
          <Link to={empresa} className="block truncate text-sm font-medium text-ink hover:underline">
            {linha.nome}
          </Link>
          <p className="text-[13px] text-ink-soft">{linha.motivo}</p>
        </div>
        {children && <p className="text-xs tabular-nums text-ink-muted shrink-0 md:text-right">{children}</p>}
      </div>
      {linha.whatsapp ? (
        <Button asChild size="sm" variant={destaque ? "brand" : "outline"} className="min-w-0 shrink-0">
          <a href={linha.whatsapp} target="_blank" rel="noreferrer" aria-label={`Chamar ${linha.nome} no WhatsApp`}>
            <MessageCircle size={14} />
            Chamar
          </a>
        </Button>
      ) : (
        <Button asChild size="sm" variant="outline" className="shrink-0">
          <Link to={empresa} aria-label={`Ver ${linha.nome}, sem telefone no cadastro`}>
            Ver empresa
          </Link>
        </Button>
      )}
    </li>
  );
}

function Funil({ titulo, etapas }: { titulo: string; etapas: Array<[string, number]> }) {
  const topo = etapas[0][1];
  return (
    <section aria-label={titulo}>
      <h3 className="text-[13px] text-ink-soft">{titulo}</h3>
      <ol className="mt-3 space-y-3">
        {etapas.map(([rotulo, valor], i) => (
          <li key={rotulo}>
            <div className="flex items-baseline justify-between gap-2 text-sm text-ink">
              <span>{rotulo}</span>
              <span className="tabular-nums">
                {i > 0 && topo > 0 && <span className="mr-2 text-xs text-ink-muted">{taxa(valor, topo)}</span>}
                {valor}
              </span>
            </div>
            <span className="mt-1.5 block h-1.5 overflow-hidden rounded-sm bg-muted" aria-hidden>
              <span
                className="block h-full rounded-sm bg-brand transition-[width] duration-300 ease-out-quint motion-reduce:transition-none"
                style={{ width: `${topo > 0 ? (valor / topo) * 100 : 0}%` }}
              />
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
