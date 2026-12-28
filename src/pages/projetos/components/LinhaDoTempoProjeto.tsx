import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { History } from "lucide-react";
import { NovoAditivoProjeto, type DisciplinaAditivo } from "@/components/AditivoProjetoDialogs";
import { AtividadeComposer } from "@/components/atividades/AtividadeComposerComMencoes";
import { ComentariosLista } from "@/components/atividades/ComentariosLista";
import { EmptyState } from "@/components/EmptyState";
import { FilterPopover, FilterSelect } from "@/components/filters/FilterBar";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { EntregaFormDialog } from "@/components/portal/EntregaFormDialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { Label } from "@/components/ui/label";
import { useOrigensAditivos } from "@/hooks/useAditivosProjeto";
import { useComentarioAutoria } from "@/hooks/useComentarioAutoria";
import { usePermissions } from "@/hooks/usePermissions";
import { notificarMencao } from "@/lib/notificarMencao";
import { cn } from "@/lib/utils";
import { useProjetoAtividades } from "../hooks/useProjetoAtividades";
import { useProjetoTimeline, type ProjetoTimelineEvento } from "../hooks/useProjetoTimeline";
import {
  comentariosDoPeriodo,
  grupoDoTipo,
  montarLinhaDoTempo,
  RECORTES,
  tiposDoRecorte,
  type Recorte,
} from "../lib/linhaDoTempo";
import { EventoDoProjeto } from "./EventoDoProjeto";
import { RegistroAtividadeDialog } from "./RegistroAtividadeDialog";

interface Props {
  projetoId: string;
  pessoas: { id: string; nome: string }[];
  disciplinas: DisciplinaAditivo[];
  autorNome: string;
  /** Comentário de destino de um link de notificação (spec 103). */
  comentarioDestacado?: string | null;
  canEdit: boolean;
  podeCriarAditivo: boolean;
  abrirAditivos: (id?: string) => void;
}

const TODAS = "todas";

/** Tudo o que aconteceu no projeto numa lista só: comentários da equipe, visitas, revisões e respostas do cliente. */
export function LinhaDoTempoProjeto({
  projetoId,
  pessoas,
  disciplinas,
  autorNome,
  comentarioDestacado,
  canEdit,
  podeCriarAditivo,
  abrirAditivos,
}: Props) {
  const qc = useQueryClient();
  const { can } = usePermissions();
  // O comentário do link pode ser antigo: no recorte dos comentários ele está sempre na tela.
  const [recorte, setRecorte] = useState<Recorte>(comentarioDestacado ? "comentarios" : "tudo");
  const [disciplina, setDisciplina] = useState(TODAS);
  const [inicio, setInicio] = useState("");
  const [fim, setFim] = useState("");
  const [registrando, setRegistrando] = useState<"visita" | "suporte" | null>(null);
  const [solicitando, setSolicitando] = useState(false);
  const [aditivoDe, setAditivoDe] = useState<ProjetoTimelineEvento | null>(null);

  const { comentarios, salvar } = useProjetoAtividades(projetoId);
  const { autorId } = useComentarioAutoria(autorNome);
  const soComentarios = recorte === "comentarios";
  const historico = useProjetoTimeline(
    projetoId,
    {
      disciplina: disciplina === TODAS ? undefined : disciplina,
      tipos: tiposDoRecorte(recorte),
      inicio: inicio || undefined,
      fim: fim || undefined,
    },
    !soComentarios
  );
  const eventos = historico.data;
  const temVisita = eventos?.some((e) => grupoDoTipo(e.tipo) === "visitas") ?? false;
  const { data: origens = [] } = useOrigensAditivos(projetoId, temVisita);

  const itens = useMemo(() => {
    // Comentário é do projeto inteiro: não entra quando a lista é de uma disciplina ou de um tipo de registro.
    const comComentarios = soComentarios || (recorte === "tudo" && disciplina === TODAS);
    return montarLinhaDoTempo(
      soComentarios ? [] : (eventos ?? []),
      comComentarios ? comentariosDoPeriodo(comentarios, inicio, fim) : [],
      !soComentarios && !!historico.hasNextPage
    );
  }, [soComentarios, recorte, disciplina, eventos, comentarios, inicio, fim, historico.hasNextPage]);

  const filtros = (disciplina === TODAS ? 0 : 1) + (inicio ? 1 : 0) + (fim ? 1 : 0);
  const limpar = () => {
    setDisciplina(TODAS);
    setInicio("");
    setFim("");
  };

  const comentar = (texto: string, mencionados: string[]) => {
    const id = crypto.randomUUID();
    const novo = {
      id,
      texto,
      autor: autorNome,
      autorId,
      data: new Date().toISOString(),
      mencionados: mencionados.length ? mencionados : undefined,
    };
    salvar.mutate(
      { comentarios: [...comentarios, novo] },
      { onSuccess: () => notificarMencao("projeto", projetoId, mencionados, texto, id) }
    );
  };
  const apagar = (id: string) => salvar.mutateAsync({ comentarios: comentarios.filter((c) => c.id !== id) });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="O que mostrar" className="flex max-w-full gap-1 overflow-x-auto scrollbar-none">
          {RECORTES.map((r) => (
            <button
              key={r.value}
              type="button"
              aria-pressed={recorte === r.value}
              onClick={() => setRecorte(r.value)}
              className={cn(
                "min-h-9 shrink-0 rounded-md px-3 text-sm text-muted-foreground transition-colors hover:bg-muted focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
                recorte === r.value && "bg-muted font-medium text-ink"
              )}
            >
              {r.label}
            </button>
          ))}
        </div>
        <div className="flex max-w-full items-center gap-2 overflow-x-auto scrollbar-none *:shrink-0">
          <FilterPopover count={filtros} onClear={limpar}>
            <div className="space-y-4 p-4">
              {disciplinas.length > 0 && !soComentarios && (
                <FilterSelect
                  label="Disciplina"
                  value={disciplina}
                  onChange={setDisciplina}
                  emptyValue={TODAS}
                  options={[
                    { value: TODAS, label: "Todas as disciplinas" },
                    ...disciplinas.map((d) => ({ value: d.id, label: d.nome })),
                  ]}
                  className="w-full justify-between"
                />
              )}
              <div className="space-y-1.5">
                <Label htmlFor="atividade-inicio">De</Label>
                <DatePicker id="atividade-inicio" maxDate={fim || undefined} value={inicio} onChange={setInicio} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="atividade-fim">Até</Label>
                <DatePicker id="atividade-fim" minDate={inicio || undefined} value={fim} onChange={setFim} />
              </div>
            </div>
          </FilterPopover>
          {canEdit && (
            <>
              <Button variant="outline" size="sm" onClick={() => setRegistrando("visita")}>
                Registrar visita
              </Button>
              <Button variant="outline" size="sm" onClick={() => setRegistrando("suporte")}>
                Registrar suporte
              </Button>
            </>
          )}
          {can("portal_cliente", "edit") && (
            <Button variant="outline" size="sm" onClick={() => setSolicitando(true)}>
              Solicitar ao cliente
            </Button>
          )}
        </div>
      </div>

      <Card>
        <CardContent className="p-4">
          <AtividadeComposer pessoas={pessoas} onSubmit={comentar} />
          {!soComentarios && historico.isLoading ? (
            <Esqueleto linhas={5} label="Carregando a atividade" className="mt-4" />
          ) : (
            <>
              {!soComentarios && historico.isError && (
                <p role="alert" className="pt-4 text-sm text-muted-foreground">
                  Não foi possível carregar os registros do projeto.
                </p>
              )}
              {itens.length > 0 ? (
                <ul aria-label="Atividade do projeto" className="mt-2 divide-y divide-border">
                  {itens.map((item) =>
                    "comentario" in item ? (
                      <li key={item.comentario.id}>
                        <ComentariosLista
                          plano
                          comentarios={[item.comentario]}
                          pessoas={pessoas}
                          autorNome={autorNome}
                          destacadoId={comentarioDestacado}
                          onExcluir={apagar}
                          entidade={{ tipo: "projeto", id: projetoId }}
                        />
                      </li>
                    ) : (
                      <li key={item.evento.chave}>
                        <EventoDoProjeto
                          evento={item.evento}
                          abrirAditivos={abrirAditivos}
                          {...(grupoDoTipo(item.evento.tipo) === "visitas" && {
                            aditivos: origens.filter((o) => o.origem.atividade_id === item.evento.chave),
                            onCriarAditivo: podeCriarAditivo ? () => setAditivoDe(item.evento) : undefined,
                          })}
                        />
                      </li>
                    )
                  )}
                </ul>
              ) : (
                !historico.isError && (
                  <EmptyState
                    icon={History}
                    title={recorte === "tudo" && filtros === 0 ? "Nada aconteceu por aqui ainda" : "Nada neste recorte"}
                    description={
                      recorte === "tudo" && filtros === 0
                        ? "Comentários, visitas, revisões e respostas do cliente aparecem aqui, do mais novo para o mais antigo."
                        : "Troque o filtro para ver o resto da atividade do projeto."
                    }
                  />
                )
              )}
              {!soComentarios && historico.hasNextPage && (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  loading={historico.isFetchingNextPage}
                  onClick={() => void historico.fetchNextPage()}
                >
                  Carregar anteriores
                </Button>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {registrando && (
        <RegistroAtividadeDialog
          projetoId={projetoId}
          tipo={registrando}
          pessoas={pessoas}
          disciplinas={disciplinas}
          fechar={() => setRegistrando(null)}
        />
      )}
      {solicitando && (
        <EntregaFormDialog
          open
          onOpenChange={setSolicitando}
          projetoId={projetoId}
          onCreated={() => void qc.invalidateQueries({ queryKey: ["projeto-timeline", projetoId] })}
        />
      )}
      {aditivoDe && (
        <NovoAditivoProjeto
          projetoId={projetoId}
          disciplinas={disciplinas}
          origem={{
            registroId: aditivoDe.chave,
            descricao: aditivoDe.detalhe ?? undefined,
            disciplinaId: aditivoDe.disciplinaId ?? undefined,
          }}
          fechar={() => setAditivoDe(null)}
        />
      )}
    </div>
  );
}
