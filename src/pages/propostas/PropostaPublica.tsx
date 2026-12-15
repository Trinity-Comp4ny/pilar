import { analytics } from "@/lib/analytics";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "react-router-dom";
import { Check, Download, MessageSquare } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { FormDialog } from "@/components/FormDialog";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { usePageTitle } from "@/hooks/usePageTitle";

interface DisciplinaPublica {
  disciplina: string;
  entregaveis: string | null;
  prazo_dias: number | null;
  revisoes: number | null;
  valor: number | null;
  parcela_pct: number | null;
}

interface PropostaPublicaDados {
  empresa: string;
  numero: number;
  pdf: string | null;
  aceita_em: string | null;
  estado: "disponivel" | "aceita" | "substituida" | "expirada" | "encerrada";
  titulo?: string;
  codigo?: string | null;
  cliente?: string | null;
  valor?: number | null;
  validade?: string | null;
  prazo_dias?: number | null;
  condicoes_pagamento?: string | null;
  disciplinas?: DisciplinaPublica[];
  ajuste_pedido_em?: string | null;
}

const estados: Record<PropostaPublicaDados["estado"], string> = {
  disponivel: "Disponível para aceite",
  aceita: "Proposta aceita",
  substituida: "Existe uma versão mais recente. Peça o novo link ao escritório.",
  expirada: "Esta versão expirou. Fale com o escritório para solicitar uma nova proposta.",
  encerrada: "Esta versão está encerrada. Fale com o escritório se precisar de ajuda.",
};

type Acao = { acao: "abrir" | "aceitar" } | { acao: "ajuste"; mensagem: string };

async function acessar(token: string, entrada: Acao) {
  const { data, error } = await supabase.functions.invoke<PropostaPublicaDados>("proposta-link", {
    body: { token, ...entrada },
  });
  if (error || !data) throw new Error("Não foi possível abrir a proposta");
  return data;
}

export default function PropostaPublica() {
  usePageTitle("Proposta comercial");
  const token = useLocation().hash.slice(1);
  return <VersaoCompartilhada key={token} token={token} />;
}

function pagamento(versao: PropostaPublicaDados) {
  const parcelas = (versao.disciplinas ?? []).filter((d) => (d.parcela_pct ?? 0) > 0).length;
  if (parcelas > 0) return `${parcelas} ${parcelas === 1 ? "parcela" : "parcelas"}`;
  return versao.condicoes_pagamento?.trim().split("\n")[0] || "A combinar";
}

function Indicador({ rotulo, valor, className }: { rotulo: string; valor: string; className?: string }) {
  return (
    <div className={cn("rounded-xl border bg-card p-4", className)}>
      <p className="text-xs text-muted-foreground">{rotulo}</p>
      <p className="mt-1 text-xl font-semibold tracking-tight">{valor}</p>
    </div>
  );
}

function VersaoCompartilhada({ token }: { token: string }) {
  const [confirmando, setConfirmando] = useState(false);
  const [pedindoAjuste, setPedindoAjuste] = useState(false);
  const [mensagem, setMensagem] = useState("");
  const consulta = useQuery({
    queryKey: ["proposta-compartilhada", token],
    queryFn: () => acessar(token, { acao: "abrir" }),
    enabled: !!token,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const abriu = useRef(false);
  const temVersao = Boolean(consulta.data);
  useEffect(() => {
    if (!temVersao || abriu.current) return;
    abriu.current = true;
    analytics.track("proposta_link_aberto");
  }, [temVersao]);

  const queryClient = useQueryClient();
  const aceite = useMutation({
    mutationFn: () => acessar(token, { acao: "aceitar" }),
    onSuccess: (versao) => {
      if (versao.estado === "aceita") analytics.track("proposta_link_aceito");
      queryClient.setQueryData(["proposta-compartilhada", token], versao);
      setConfirmando(false);
    },
  });
  const ajuste = useMutation({
    mutationFn: () => acessar(token, { acao: "ajuste", mensagem: mensagem.trim() }),
    onSuccess: (versao) => {
      analytics.track("proposta_link_ajuste_pedido");
      queryClient.setQueryData(["proposta-compartilhada", token], versao);
      setPedindoAjuste(false);
      setMensagem("");
    },
  });
  const versao = consulta.data;

  if (!versao) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16">
        <p role="status">
          {token && consulta.isPending ? "Abrindo proposta…" : "Proposta indisponível. Peça o link ao escritório."}
        </p>
      </main>
    );
  }

  const disciplinas = versao.disciplinas ?? [];
  const aberta = versao.estado === "disponivel" && Boolean(versao.pdf);
  const legenda = [
    versao.codigo ? `Proposta ${versao.codigo}` : "Proposta comercial",
    `V${versao.numero}`,
    versao.validade ? `válida até ${formatDate(versao.validade)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="min-h-screen bg-background">
      <header className="flex flex-wrap items-center gap-3 border-b px-4 py-4 sm:px-10">
        <b>{versao.empresa}</b>
        <span className="text-sm text-muted-foreground">proposta enviada pela Pilar</span>
        <span className="flex-1" />
        {versao.pdf ? (
          <Button asChild variant="outline" size="sm">
            <a href={versao.pdf} rel="noreferrer" referrerPolicy="no-referrer">
              <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Baixar PDF da V{versao.numero}
            </a>
          </Button>
        ) : (
          <Button variant="outline" size="sm" loading={consulta.isFetching} onClick={() => void consulta.refetch()}>
            Tentar carregar o PDF
          </Button>
        )}
      </header>

      <main className="mx-auto flex max-w-4xl flex-col gap-5 px-4 py-8 sm:py-10">
        <div>
          <p className="font-mono text-xs text-muted-foreground">{legenda}</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">{versao.titulo ?? "Proposta comercial"}</h1>
          {versao.cliente && <p className="mt-1 text-muted-foreground">Para {versao.cliente}</p>}
        </div>

        {versao.valor != null && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Indicador className="col-span-2 sm:col-span-1" rotulo="Valor" valor={formatCurrency(versao.valor)} />
            <Indicador rotulo="Prazo" valor={versao.prazo_dias ? `${versao.prazo_dias} dias úteis` : "A combinar"} />
            <Indicador rotulo="Pagamento" valor={pagamento(versao)} />
          </div>
        )}

        <p role="status" className="text-sm">
          {estados[versao.estado]}
          {versao.aceita_em ? ` em ${formatDateTime(versao.aceita_em)}` : ""}
          {!versao.pdf && " · PDF temporariamente indisponível."}
        </p>

        {disciplinas.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>O que está incluído</CardTitle>
            </CardHeader>
            <CardContent className="divide-y p-0">
              {disciplinas.map((d, i) => {
                const detalhe = [
                  d.entregaveis,
                  d.prazo_dias ? `${d.prazo_dias} dias` : null,
                  d.revisoes != null ? `${d.revisoes} ${d.revisoes === 1 ? "revisão" : "revisões"}` : null,
                ]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <div key={`${d.disciplina}-${i}`} className="flex items-start justify-between gap-4 px-6 py-3">
                    <div className="min-w-0">
                      <p className="font-medium">{d.disciplina}</p>
                      {detalhe && <p className="text-sm text-muted-foreground">{detalhe}</p>}
                    </div>
                    {d.valor != null && <span className="shrink-0 tabular-nums">{formatCurrency(d.valor)}</span>}
                  </div>
                );
              })}
            </CardContent>
          </Card>
        )}

        {versao.ajuste_pedido_em && versao.estado === "disponivel" && (
          <p role="status" className="text-sm text-muted-foreground">
            Pedido de ajuste enviado em {formatDateTime(versao.ajuste_pedido_em)}. O escritório vai responder.
          </p>
        )}

        {aberta && (
          <div className="space-y-2">
            {confirmando && (
              <p className="text-right text-sm">Confirmar o aceite da versão {versao.numero} da proposta?</p>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              {confirmando ? (
                <Button variant="ghost" disabled={aceite.isPending} onClick={() => setConfirmando(false)}>
                  Voltar
                </Button>
              ) : (
                <Button variant="outline" onClick={() => setPedindoAjuste(true)}>
                  <MessageSquare className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  Pedir ajuste
                </Button>
              )}
              <Button
                variant="brand"
                disabled={aceite.isPending}
                onClick={() => {
                  if (confirmando) aceite.mutate();
                  else setConfirmando(true);
                }}
              >
                <Check className="mr-1.5 h-4 w-4" aria-hidden="true" />
                {confirmando ? "Confirmar aceite" : "Aceitar proposta"}
              </Button>
            </div>
          </div>
        )}
        {aceite.isError && <p role="alert">Não foi possível confirmar o aceite. Tente novamente.</p>}

        <p className="text-xs text-muted-foreground">
          Ao aceitar, o escopo vira a linha de base do projeto. Revisão além do incluído vira aditivo com causa.
        </p>
      </main>

      <FormDialog
        open={pedindoAjuste}
        onOpenChange={setPedindoAjuste}
        title="Pedir ajuste"
        description="Conte o que precisa mudar. O escritório recebe o pedido e responde com uma nova versão."
        submitLabel="Enviar pedido"
        isPending={ajuste.isPending}
        submitDisabled={!mensagem.trim()}
        onSubmit={() => ajuste.mutate()}
      >
        <Textarea
          aria-label="O que precisa mudar"
          value={mensagem}
          maxLength={2000}
          rows={5}
          onChange={(e) => setMensagem(e.target.value)}
        />
        {ajuste.isError && <p role="alert">Não foi possível enviar o pedido. Tente novamente.</p>}
      </FormDialog>
    </div>
  );
}
