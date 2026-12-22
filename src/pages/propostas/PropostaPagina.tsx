import { useState } from "react";
import { ArrowRight, Send } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PilarPage } from "@/components/PilarPage";
import { useNomeDaLista, usePouso } from "@/components/motion/cardVoador";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { usePageTitle } from "@/hooks/usePageTitle";
import { usePermissions } from "@/hooks/usePermissions";
import { usePropostas } from "@/hooks/usePropostas";
import { fetchClientesLookup, fetchLeadsLookup } from "@/lib/supabaseQueries";
import { PassoCliente } from "./components/pagina/PassoCliente";
import { PassoEscopo } from "./components/pagina/PassoEscopo";
import { PassoRevisar } from "./components/pagina/PassoRevisar";
import { PassoValores } from "./components/pagina/PassoValores";
import { Resumo } from "./components/pagina/Resumo";
import { TrilhaPassos } from "./components/pagina/TrilhaPassos";
import { useExcluirProposta } from "./hooks/useExcluirProposta";
import { usePropostaFormulario } from "./hooks/usePropostaFormulario";
import { statusDaProposta } from "./lib/listaPropostas";
import { lerPasso, type Passo } from "./lib/passos";

const LISTA = "/gestao/propostas";

/** A proposta como página: nova ou existente, em quatro passos. */
export default function PropostaPagina() {
  const { id: idDaRota } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { can } = usePermissions();
  const canEdit = can("propostas", "edit");
  const { data: propostas = [], isLoading, isFetching } = usePropostas();
  // Ao excluir, ela sai da lista na hora; a página fica como está até o servidor confirmar.
  const [excluindo, setExcluindo] = useState<(typeof propostas)[number] | null>(null);
  const proposta =
    propostas.find((p) => p.id === idDaRota) ?? (excluindo && excluindo.id === idDaRota ? excluindo : null);
  const f = usePropostaFormulario(proposta, propostas);
  const excluir = useExcluirProposta();
  const [confirmarExclusao, setConfirmarExclusao] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const nomeDaLista = useNomeDaLista();
  usePouso(idDaRota);
  const titulo = idDaRota ? (proposta?.titulo ?? nomeDaLista ?? "Proposta") : "Nova proposta";
  usePageTitle(titulo);
  const { data: clientes = [] } = useQuery({ queryKey: ["clientes-select"], queryFn: fetchClientesLookup });
  const { data: leads = [] } = useQuery({ queryKey: ["leads-select"], queryFn: fetchLeadsLookup });

  const hoje = new Date().toISOString().slice(0, 10);
  const status = proposta ? statusDaProposta(proposta, hoje) : "rascunho";
  const congelada = proposta?.status === "aceita";
  // Proposta que já existe abre no resumo; nova começa pelo cliente.
  const passo: Passo = idDaRota ? lerPasso(params.get("passo"), 4) : 1;

  const ir = (destino: Passo, id = f.id) => {
    if (!id) return; // sem rascunho salvo ainda não há outro passo
    if (id === idDaRota) setParams({ passo: String(destino) });
    else navigate(`${LISTA}/${id}?passo=${destino}`, { replace: true });
  };
  const irPara = (destino: Passo) => {
    if (f.id) ir(destino);
    else f.salvar((id) => ir(destino, id));
  };

  const migalhas = [{ label: "Propostas", to: LISTA }];

  if (idDaRota && !proposta) {
    return (
      <PilarPage title={titulo} breadcrumbs={migalhas}>
        {isLoading || isFetching ? (
          <Esqueleto forma="formulario" label="Carregando a proposta" />
        ) : (
          <div className="rounded-xl border border-border bg-card p-6 text-center">
            <p className="text-sm font-medium">Proposta não encontrada.</p>
            <Button variant="outline" className="mt-3" onClick={() => navigate(LISTA)}>
              Voltar para a lista
            </Button>
          </div>
        )}
      </PilarPage>
    );
  }

  const editavel = canEdit && !congelada;
  const podeEnviar = !!proposta && canEdit && status === "rascunho";

  return (
    <PilarPage
      title={titulo}
      breadcrumbs={migalhas}
      density="compact"
      actions={<>{proposta && <StatusBadge domain="proposta" status={status} />}</>}
      primaryAction={
        passo === 4 && podeEnviar
          ? { label: "Enviar proposta", icon: Send, onClick: () => setEnviando(true) }
          : undefined
      }
    >
      <div className="grid items-start gap-4 pb-24 lg:pb-8 lg:grid-cols-[200px_minmax(0,1fr)] xl:grid-cols-[200px_minmax(0,1fr)_300px]">
        <div className="min-w-0 xl:row-span-2">
          <TrilhaPassos passo={passo} onIr={irPara} />
        </div>
        <div className="min-w-0">
          {passo === 4 && proposta ? (
            <PassoRevisar
              proposta={proposta}
              hoje={hoje}
              enviando={enviando}
              onEnviar={setEnviando}
              onEditar={() => ir(1)}
              onExcluir={() => setConfirmarExclusao(true)}
              abrirRetorno={params.get("retorno") === "1"}
            />
          ) : (
            <fieldset disabled={!editavel} className="min-w-0">
              {passo === 2 ? (
                <PassoEscopo f={f} />
              ) : passo === 3 ? (
                <PassoValores f={f} />
              ) : (
                <PassoCliente f={f} clientes={clientes} leads={leads} />
              )}
              {/* Continuar fica no fim do formulário: quem preenche de cima para baixo o encontra ao terminar. */}
              {editavel && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                  <Button variant="ghost" disabled={f.salvando} onClick={() => f.salvar((id) => ir(passo, id))}>
                    {status === "rascunho" ? "Salvar rascunho" : "Salvar"}
                  </Button>
                  <div className="flex items-center gap-2">
                    {passo > 1 && (
                      <Button variant="outline" onClick={() => irPara((passo - 1) as Passo)}>
                        Voltar
                      </Button>
                    )}
                    <Button
                      variant="brand"
                      disabled={f.salvando}
                      onClick={() => f.salvar((id) => ir((passo + 1) as Passo, id))}
                    >
                      Continuar <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              )}
            </fieldset>
          )}
        </div>
        <div className="min-w-0 lg:col-start-2 xl:col-start-3 xl:row-start-1">
          <Resumo f={f} congelada={!!congelada} />
        </div>
      </div>

      <ConfirmDialog
        open={confirmarExclusao}
        onOpenChange={setConfirmarExclusao}
        title="Excluir proposta"
        itemName={proposta?.titulo}
        description="A proposta sai da lista. Você poderá restaurá-la logo em seguida pelo aviso de desfazer."
        confirmText="Excluir"
        onConfirm={() => {
          if (!proposta) return;
          setExcluindo(proposta);
          excluir(proposta.id, proposta.titulo, () => navigate(LISTA));
        }}
      />
    </PilarPage>
  );
}
