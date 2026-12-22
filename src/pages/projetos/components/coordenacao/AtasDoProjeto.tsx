import { useId, useState } from "react";
import { ArrowLeft, ChevronRight, NotebookText, Plus } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState } from "@/components/EmptyState";
import { FormDialog } from "@/components/FormDialog";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { PontoStatus } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatDate, formatDateShort } from "@/lib/format";
import { getRpcErrorMessage } from "@/lib/safeError";
import { useAtaMutations, useAtas, type Ata, type ItemDaAta } from "@/pages/projetos/hooks/useAtas";
import { codigo, prioridadeDef, type Apontamento } from "@/pages/projetos/lib/apontamentos";
import { ApontamentoDialog } from "./ApontamentoDialog";

interface Props {
  projetoId: string;
  hoje: string;
  apontamentos: Apontamento[];
  disciplinas: { id: string; nome: string }[];
  pessoas: { id: string; nome: string }[];
  canEdit: boolean;
  coordena: boolean;
  onAbrirApontamento: (id: string) => void;
}

const FEITO = {
  criada: { label: "Virou apontamento", tom: "positive" },
  vinculada: { label: "Vinculada", tom: "positive" },
  rejeitada: { label: "Rejeitada", tom: "neutral" },
} as const;
const pendentes = (a: Ata) => a.projeto_ata_itens.filter((i) => i.tipo === "pendencia" && i.situacao === "pendente");

/** Atas do projeto (SPEC 187): a IA sugere pendências com o trecho da ata; a coordenação decide uma por uma. */
export function AtasDoProjeto(props: Props) {
  const { projetoId, hoje, canEdit } = props;
  const atas = useAtas(projetoId);
  const { salvar, analisar } = useAtaMutations(projetoId);
  const [abertaId, setAbertaId] = useState<string | null>(null);
  const [nova, setNova] = useState(false);
  const [falha, setFalha] = useState<string | null>(null);

  const rodar = async (id: string) => {
    setFalha(null);
    try {
      await analisar.mutateAsync(id);
    } catch (e) {
      setFalha((e as Error).message);
    }
  };
  const enviar = async (dados: { titulo: string; data: string; texto: string }) => {
    try {
      const id = await salvar.mutateAsync(dados);
      setNova(false);
      setAbertaId(id);
      void rodar(id);
    } catch (e) {
      toast.error("A ata não foi salva", { description: getRpcErrorMessage(e, "Tente de novo.") });
    }
  };

  if (atas.isPending) return <Esqueleto forma="lista" linhas={4} />;
  if (atas.isError) return <p className="p-4 text-sm text-muted-foreground">Não foi possível carregar as atas.</p>;

  const aberta = atas.data.find((a) => a.id === abertaId);
  if (aberta) {
    return (
      <AtaAberta
        {...props}
        ata={aberta}
        falha={falha}
        analisando={analisar.isPending}
        onAnalisar={() => void rodar(aberta.id)}
        onVoltar={() => {
          setAbertaId(null);
          setFalha(null);
        }}
      />
    );
  }

  return (
    <Card className="overflow-hidden">
      {atas.data.length === 0 ? (
        <EmptyState
          icon={NotebookText}
          title="Nenhuma ata ainda"
          description="Cole o texto da ata. A IA separa pendências, decisões e perguntas, cada uma com a frase que a sustenta."
          action={canEdit ? { label: "Nova ata", onClick: () => setNova(true) } : undefined}
        />
      ) : (
        <>
          <div className="flex items-center justify-between gap-3 border-b px-4 py-2">
            <h3 className="text-sm font-medium">Reuniões e atas</h3>
            {canEdit && (
              <Button variant="brand" size="sm" onClick={() => setNova(true)}>
                <Plus className="h-4 w-4" aria-hidden />
                Nova ata
              </Button>
            )}
          </div>
          <ul className="divide-y">
            {atas.data.map((a) => {
              const n = pendentes(a).length;
              return (
                <li key={a.id}>
                  <button
                    type="button"
                    onClick={() => setAbertaId(a.id)}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm transition-colors hover:bg-muted/50 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{a.titulo}</span>
                      <span className="block text-xs text-muted-foreground">{formatDate(a.data)}</span>
                    </span>
                    {!a.analisada_em ? (
                      <PontoStatus tom="neutral">Não analisada</PontoStatus>
                    ) : n ? (
                      <PontoStatus tom="warning">{`${n} para decidir`}</PontoStatus>
                    ) : (
                      <PontoStatus tom="positive">Revisada</PontoStatus>
                    )}
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {nova && <NovaAta hoje={hoje} enviando={salvar.isPending} onEnviar={enviar} onFechar={() => setNova(false)} />}
    </Card>
  );
}

function NovaAta({
  hoje,
  enviando,
  onEnviar,
  onFechar,
}: {
  hoje: string;
  enviando: boolean;
  onEnviar: (d: { titulo: string; data: string; texto: string }) => Promise<void>;
  onFechar: () => void;
}) {
  const id = useId();
  const [titulo, setTitulo] = useState("");
  const [data, setData] = useState(hoje);
  const [texto, setTexto] = useState("");
  return (
    <FormDialog
      open
      size="lg"
      onOpenChange={onFechar}
      title="Nova ata"
      description="A análise usa créditos de IA. Nenhum apontamento é criado antes de você decidir."
      onSubmit={() => void onEnviar({ titulo, data, texto })}
      submitLabel="Salvar e analisar"
      isPending={enviando}
      submitDisabled={!titulo.trim() || !texto.trim() || !data}
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
          <div className="space-y-1.5">
            <Label htmlFor={`${id}t`}>Reunião</Label>
            <Input
              id={`${id}t`}
              value={titulo}
              maxLength={200}
              placeholder="Compatibilização, semana 48"
              onChange={(e) => setTitulo(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${id}d`}>Data</Label>
            <DatePicker id={`${id}d`} value={data} clearable={false} onChange={(v) => setData(v ?? "")} />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${id}x`}>Texto da ata</Label>
          <Textarea
            id={`${id}x`}
            rows={14}
            maxLength={30000}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
          />
        </div>
      </div>
    </FormDialog>
  );
}

function AtaAberta({
  projetoId,
  apontamentos,
  disciplinas,
  pessoas,
  canEdit,
  coordena,
  onAbrirApontamento,
  ata,
  falha,
  analisando,
  onAnalisar,
  onVoltar,
}: Props & {
  ata: Ata;
  falha: string | null;
  analisando: boolean;
  onAnalisar: () => void;
  onVoltar: () => void;
}) {
  const { decidir, excluir } = useAtaMutations(projetoId);
  const [revisando, setRevisando] = useState<ItemDaAta | null>(null);
  const [apagando, setApagando] = useState(false);
  const itens = [...ata.projeto_ata_itens].sort((a, b) => a.ordem - b.ordem);
  const sugestoes = itens.filter((i) => i.tipo === "pendencia");
  const registros = itens.filter((i) => i.tipo !== "pendencia");
  const decide = canEdit && coordena;

  const resolver = async (d: Parameters<typeof decidir.mutateAsync>[0]) => {
    try {
      await decidir.mutateAsync(d);
      return true;
    } catch (e) {
      toast.error("Nada mudou", { description: getRpcErrorMessage(e, "Tente de novo.") });
      return false;
    }
  };
  const apagar = async () => {
    try {
      await excluir.mutateAsync(ata.id);
      toast.success("Ata apagada");
      onVoltar();
    } catch (e) {
      toast.error("A ata continua salva", { description: getRpcErrorMessage(e, "Tente de novo.") });
      setApagando(false);
    }
  };

  const sugestao = (i: ItemDaAta) => {
    const parecido = apontamentos.find((a) => a.id === i.parecido_id);
    const criado = apontamentos.find((a) => a.id === i.apontamento_id);
    const nomes = disciplinas.filter((d) => i.disciplinas.includes(d.id)).map((d) => d.nome);
    return (
      <li key={i.id} className="space-y-2 px-4 py-4 text-sm">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
          <p className="min-w-0 flex-1 font-medium">{i.titulo}</p>
          {i.situacao !== "pendente" && (
            <PontoStatus tom={FEITO[i.situacao].tom}>{FEITO[i.situacao].label}</PontoStatus>
          )}
        </div>
        <blockquote className="border-l-2 pl-3 text-ink-soft">{i.trecho}</blockquote>
        <p className="text-xs text-muted-foreground">
          {[
            nomes.join(", ") || "Disciplina a definir",
            `prioridade ${prioridadeDef(i.prioridade ?? "media").label.toLowerCase()}`,
            pessoas.find((p) => p.id === i.responsavel_id)?.nome ?? "responsável a definir",
            i.prazo ? `prazo ${formatDateShort(i.prazo)}` : "sem prazo",
          ].join(" · ")}
        </p>
        {i.situacao === "pendente" && parecido && (
          <p className="text-xs">
            Parece o {codigo(parecido.numero)}, que já está aberto: {parecido.titulo}.
          </p>
        )}
        {i.situacao === "pendente" && i.categoria === "pedido_cliente" && (
          <p className="text-xs">Pedido do cliente: confira se está no escopo antes de assumir o trabalho.</p>
        )}
        {i.situacao === "pendente" && decide && (
          <div className="flex flex-wrap gap-2 pt-1">
            {parecido && (
              <Button
                size="sm"
                variant="outline"
                disabled={decidir.isPending}
                onClick={() => void resolver({ id: i.id, decisao: "vincular", apontamento: parecido.id })}
              >
                Vincular ao {codigo(parecido.numero)}
              </Button>
            )}
            <Button size="sm" variant="outline" disabled={decidir.isPending} onClick={() => setRevisando(i)}>
              Revisar e criar
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={decidir.isPending}
              onClick={() => void resolver({ id: i.id, decisao: "rejeitar" })}
            >
              Rejeitar
            </Button>
          </div>
        )}
        {criado && (
          <Button size="sm" variant="ghost" className="-ml-3" onClick={() => onAbrirApontamento(criado.id)}>
            Abrir {codigo(criado.numero)}
          </Button>
        )}
      </li>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" onClick={onVoltar}>
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Atas
        </Button>
        <h3 className="min-w-0 flex-1 truncate text-sm font-medium max-md:order-first max-md:basis-full">
          {ata.titulo} <span className="font-normal text-muted-foreground">· {formatDate(ata.data)}</span>
        </h3>
        {canEdit && ata.analisada_em && (
          <Button variant="outline" size="sm" loading={analisando} onClick={onAnalisar}>
            Analisar de novo
          </Button>
        )}
        {decide && (
          <Button variant="ghost" size="sm" onClick={() => setApagando(true)}>
            Apagar ata
          </Button>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Card className="p-4 max-lg:order-last">
          <h4 className="mb-2 text-sm font-medium">Texto da ata</h4>
          <p className="max-h-[60vh] overflow-y-auto whitespace-pre-line text-sm text-ink-soft">{ata.texto}</p>
        </Card>
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <h4 className="border-b px-4 py-3 text-sm font-medium">Pendências sugeridas</h4>
            {analisando ? (
              <div className="p-4">
                <Esqueleto forma="lista" linhas={3} />
              </div>
            ) : falha || !ata.analisada_em ? (
              <div className="space-y-3 p-4 text-sm">
                <p role={falha ? "alert" : undefined}>
                  {falha ? `${falha} Nada foi criado.` : "Esta ata ainda não foi analisada."}
                </p>
                {canEdit && (
                  <Button variant="outline" size="sm" onClick={onAnalisar}>
                    {falha ? "Tentar de novo" : "Analisar"}
                  </Button>
                )}
              </div>
            ) : sugestoes.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">Nenhum trecho sustenta uma pendência.</p>
            ) : (
              <>
                <ul className="divide-y">{sugestoes.map(sugestao)}</ul>
                {!coordena && pendentes(ata).length > 0 && (
                  <p className="border-t px-4 py-3 text-xs text-muted-foreground">
                    Só a coordenação cria, vincula ou rejeita.
                  </p>
                )}
              </>
            )}
          </Card>
          {!analisando && registros.length > 0 && (
            <Card className="overflow-hidden">
              <h4 className="border-b px-4 py-3 text-sm font-medium">Registrado, sem virar pendência</h4>
              <ul className="divide-y">
                {registros.map((r) => (
                  <li key={r.id} className="px-4 py-3 text-sm">
                    <p className="text-xs text-muted-foreground">{r.tipo === "decisao" ? "Decisão" : "Pergunta"}</p>
                    <p>{r.titulo}</p>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>

      {revisando && (
        <ApontamentoDialog
          projetoId={projetoId}
          disciplinas={disciplinas}
          pessoas={pessoas}
          inicial={{
            titulo: revisando.titulo,
            descricao: revisando.trecho,
            categoria: revisando.categoria ?? undefined,
            prioridade: revisando.prioridade ?? undefined,
            disciplinas: revisando.disciplinas,
            responsavel_id: revisando.responsavel_id ?? "",
            prazo: revisando.prazo ?? "",
            evidencia: `Ata: ${ata.titulo}`,
          }}
          enviarPara={(dados) => decidir.mutateAsync({ id: revisando.id, decisao: "criar", dados })}
          onFechar={() => setRevisando(null)}
        />
      )}
      <ConfirmDialog
        open={apagando}
        onOpenChange={setApagando}
        onConfirm={() => void apagar()}
        title="Apagar esta ata?"
        itemName={ata.titulo}
        description="O texto e as sugestões saem da Pilar. Os apontamentos já criados continuam."
        confirmText="Apagar"
        variant="destructive"
        loading={excluir.isPending}
      />
    </div>
  );
}
