import { useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Check, FileSpreadsheet, FileText, Pencil, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/EmptyState";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { PilarPage } from "@/components/PilarPage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { usePageTitle } from "@/hooks/usePageTitle";
import { usePermissions } from "@/hooks/usePermissions";
import { calcularEscopo, type LinhaCalculada, type ResultadoDoEscopo } from "@/pages/obras/estimativa/escopo/motor";
import { errorMessage } from "@/lib/errors";
import { formatCurrency, formatNumber } from "@/lib/format";
import type { FichaEscopo, LinhaSalva } from "@/schemas/estimativaEscopo";
import { UFS, type Regime, type Uf } from "@/schemas/estimativaObra";
import { useLeadParaEstimar, usePropostaParaEstimar } from "../hooks";
import { DocumentoDialog } from "./DocumentoDialog";
import { recotar, salvarVersaoDeEscopo, useEstimativaDeEscopo, useGravarEscopo, type GravacaoDeEscopo } from "./hooks";
import { ROTULO_DA_ORIGEM, ROTULO_DO_MOTIVO } from "./rotulos";
import { ServicoDialog } from "./ServicoDialog";

const BREADCRUMB = [{ label: "Estimativas", to: "/obras/estimativas" }];

const FICHA_NOVA: FichaEscopo = {
  modo: "escopo",
  uf: "SP",
  regime: "onerado",
  descricao: "",
  exclusoes: [],
  bdiPct: null,
  linhas: [],
};

interface Inicial {
  id?: string;
  nome: string;
  clienteNome: string;
  ficha: FichaEscopo;
  vinculo?: GravacaoDeEscopo["vinculo"];
}

/** Etapa sem nenhuma linha somada não vale zero: ainda não foi orçada. */
function totalDaEtapa(r: ResultadoDoEscopo, etapa: string): string {
  const somada = r.etapas.find((e) => e.etapa === etapa);
  if (!somada) return "Não orçada";
  return `${formatCurrency(somada.total)}${r.bdiPct === null ? "" : " com BDI"}`;
}

function Numero({ rotulo, valor, detalhe }: { rotulo: string; valor: string; detalhe?: string }) {
  return (
    <Card className="p-4">
      <p className="text-xs text-ink-soft">{rotulo}</p>
      <p className="text-xl font-semibold tabular-nums text-ink">{valor}</p>
      {detalhe && <p className="text-xs text-ink-soft">{detalhe}</p>}
    </Card>
  );
}

function Linha({
  linha,
  podeEditar,
  onConfirmar,
  onEditar,
  onRemover,
}: {
  linha: LinhaCalculada;
  podeEditar: boolean;
  onConfirmar: () => void;
  onEditar: () => void;
  onRemover: () => void;
}) {
  const pendente = linha.origem === "premissa" && !linha.confirmada && !linha.motivo;
  return (
    <li className="flex flex-col gap-2 border-t p-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 space-y-1">
        <p className="text-sm text-ink">{linha.descricao}</p>
        <p className="text-xs text-ink-soft tabular-nums">
          {linha.codigo ? `SINAPI ${linha.codigo}` : "Item próprio"}
          {linha.quantidade !== null && ` · ${formatNumber(linha.quantidade)} ${linha.unidade}`}
          {linha.precoUsado !== null && ` × ${formatCurrency(linha.precoUsado)}`}
          {linha.precoInformado ? " (preço próprio)" : ""}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={pendente ? "warning" : linha.origem === "a_definir" ? "neutral" : "info"}>
            {ROTULO_DA_ORIGEM[linha.origem]}
            {pendente && " a confirmar"}
          </Badge>
          {linha.base && <span className="text-xs text-ink-soft">{linha.base}</span>}
        </div>
      </div>
      <div className="flex shrink-0 items-center justify-between gap-1 sm:justify-end">
        <span className="mr-2 text-sm font-semibold tabular-nums">
          {linha.custo !== null ? (
            formatCurrency(linha.custo)
          ) : (
            <span className="font-normal text-ink-soft">Fora da soma: {ROTULO_DO_MOTIVO[linha.motivo!]}</span>
          )}
        </span>
        {podeEditar && (
          <span className="flex items-center gap-1">
            {pendente && (
              <Button variant="outline" size="sm" onClick={onConfirmar}>
                <Check className="mr-1 h-4 w-4" aria-hidden="true" /> Confirmar
              </Button>
            )}
            <Button variant="ghost" size="icon" onClick={onEditar} aria-label={`Editar ${linha.descricao}`}>
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button variant="ghost" size="icon" onClick={onRemover} aria-label={`Remover ${linha.descricao}`}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </Button>
          </span>
        )}
      </div>
    </li>
  );
}

function Editor({ inicial }: { inicial: Inicial }) {
  const navigate = useNavigate();
  const { can } = usePermissions();
  const podeEditar = can("estimativa_obra", inicial.id ? "edit" : "create");
  const gravar = useGravarEscopo();
  const [nome, setNome] = useState(inicial.nome);
  const [clienteNome, setClienteNome] = useState(inicial.clienteNome);
  const [ficha, setFicha] = useState(inicial.ficha);
  const [bdi, setBdi] = useState(inicial.ficha.bdiPct?.toLocaleString("pt-BR") ?? "");
  const [dialogo, setDialogo] = useState<{ linha: LinhaSalva | null } | null>(null);
  const [recotando, setRecotando] = useState(false);
  const [exclusoes, setExclusoes] = useState(inicial.ficha.exclusoes.join("\n"));
  const [documento, setDocumento] = useState(false);
  const [idSalvo, setIdSalvo] = useState(inicial.id);

  const bdiPct = bdi.trim() === "" ? null : Number(bdi.replace(",", "."));
  const r = calcularEscopo(ficha.linhas, bdiPct);
  const etapas = [...new Set(ficha.linhas.map((l) => l.etapa))];

  const mudar = (mudanca: Partial<FichaEscopo>) => setFicha((f) => ({ ...f, ...mudanca }));
  const mudarLinhas = (fn: (linhas: LinhaSalva[]) => LinhaSalva[]) => setFicha((f) => ({ ...f, linhas: fn(f.linhas) }));

  const trocarBase = async (uf: Uf, regime: Regime) => {
    setRecotando(true);
    try {
      const linhas = await recotar(ficha.linhas, uf, regime);
      mudar({ uf, regime, linhas });
    } catch (erro) {
      toast.error(errorMessage(erro, "Não foi possível atualizar os preços"));
    } finally {
      setRecotando(false);
    }
  };

  const fichaAtual = (): FichaEscopo => ({
    ...ficha,
    bdiPct: r.bdiPct,
    exclusoes: exclusoes
      .split("\n")
      .map((l) => l.trim().slice(0, 300))
      .filter(Boolean)
      .slice(0, 40),
  });
  const gravacao = (): GravacaoDeEscopo => ({
    id: idSalvo,
    nome: nome.trim(),
    clienteNome: clienteNome.trim() || null,
    ficha: fichaAtual(),
    vinculo: inicial.vinculo,
  });
  const motivos = [
    !nome.trim() && "dê um nome à estimativa",
    r.bloqueios.includes("sem_linhas") && "adicione ao menos um serviço com quantidade e preço",
    r.bloqueios.includes("premissa_pendente") && `confirme ${r.premissasPendentes.length} premissa(s)`,
    r.bloqueios.includes("sem_bdi") && "informe o BDI",
  ].filter(Boolean);

  /** Grava a estimativa e a versão antes de baixar: o que o cliente recebe fica registrado. */
  const registrar = async () => {
    const id = await gravar.mutateAsync(gravacao());
    setIdSalvo(id);
    await salvarVersaoDeEscopo(id, fichaAtual());
  };

  const fecharDocumento = () => {
    setDocumento(false);
    if (!inicial.id && idSalvo) navigate(`/obras/estimativas/escopo/${idSalvo}`, { replace: true });
  };

  const salvar = () => {
    if (!nome.trim()) {
      toast.error("Dê um nome à estimativa");
      return;
    }
    gravar.mutate(gravacao(), {
      onSuccess: (id) => {
        setIdSalvo(id);
        toast.success("Estimativa salva");
        if (!inicial.id) navigate(`/obras/estimativas/escopo/${id}`, { replace: true });
      },
      onError: (erro) => toast.error(errorMessage(erro, "Não foi possível salvar a estimativa")),
    });
  };

  return (
    <PilarPage
      title={inicial.id ? inicial.nome : "Nova estimativa por escopo"}
      breadcrumbs={BREADCRUMB}
      actions={
        podeEditar && (
          <Button variant="brand" size="sm" onClick={salvar} loading={gravar.isPending} disabled={recotando}>
            <Save className="mr-1.5 h-4 w-4" aria-hidden="true" /> Salvar
          </Button>
        )
      }
    >
      <div className="space-y-4">
        <Card className="grid gap-4 p-4 sm:grid-cols-[2fr_2fr_1fr]">
          <div className="space-y-1.5">
            <Label htmlFor="nome-escopo">Nome da estimativa</Label>
            <Input id="nome-escopo" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={200} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cliente-escopo">Cliente</Label>
            <Input
              id="cliente-escopo"
              value={clienteNome}
              onChange={(e) => setClienteNome(e.target.value)}
              maxLength={200}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="uf-escopo">UF</Label>
            <Select value={ficha.uf} onValueChange={(v) => void trocarBase(v as Uf, ficha.regime)}>
              <SelectTrigger id="uf-escopo">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {UFS.map((uf) => (
                  <SelectItem key={uf} value={uf}>
                    {uf}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5 sm:col-span-3">
            <Label htmlFor="descricao-escopo">O que será feito</Label>
            <Textarea
              id="descricao-escopo"
              value={ficha.descricao}
              onChange={(e) => mudar({ descricao: e.target.value })}
              placeholder="Ex.: muro de arrimo de 40 m por 3 m, com drenagem, em terreno de esquina"
              maxLength={8000}
              rows={3}
            />
          </div>
        </Card>

        <Card className="flex flex-wrap items-end gap-x-8 gap-y-3 p-4">
          <div className="w-32 space-y-1.5">
            <Label htmlFor="bdi-escopo">BDI (%)</Label>
            <Input id="bdi-escopo" inputMode="decimal" value={bdi} onChange={(e) => setBdi(e.target.value)} />
          </div>
          <label className="flex items-center gap-2 pb-2 text-sm">
            <Switch
              checked={ficha.regime === "desonerado"}
              onCheckedChange={(v) => void trocarBase(ficha.uf, v ? "desonerado" : "onerado")}
              disabled={recotando}
            />
            Folha desonerada
          </label>
        </Card>

        <div className="grid gap-3 sm:grid-cols-3">
          <Numero rotulo="Total estimado" valor={formatCurrency(r.total)} />
          <Numero
            rotulo="Custo direto"
            valor={formatCurrency(r.custoDireto)}
            detalhe={r.bdiPct === null ? "Informe o BDI" : `+ BDI ${formatCurrency(r.valorBdi)}`}
          />
          <Numero
            rotulo="Apoiado em premissa"
            valor={`${Math.round(r.fracaoPremissa * 100)}%`}
            detalhe={r.foraDaSoma.length ? `${r.foraDaSoma.length} item(ns) fora da soma` : "Nada fora da soma"}
          />
        </div>

        {ficha.linhas.length === 0 ? (
          <EmptyState
            icon={FileSpreadsheet}
            iconTone="brand"
            title="Monte os serviços da obra"
            description="Busque cada serviço no SINAPI, informe a quantidade e diga de onde ela veio."
            action={
              podeEditar
                ? { label: "Adicionar serviço", onClick: () => setDialogo({ linha: null }), variant: "brand" }
                : undefined
            }
          />
        ) : (
          <>
            {etapas.map((etapa) => (
              <Card key={etapa}>
                <div className="flex items-center justify-between gap-3 p-4">
                  <h2 className="font-semibold text-ink">{etapa}</h2>
                  <span className="text-sm tabular-nums text-ink-soft">{totalDaEtapa(r, etapa)}</span>
                </div>
                <ul>
                  {r.linhas
                    .filter((l) => l.etapa === etapa)
                    .map((l) => {
                      const salva = ficha.linhas.find((s) => s.id === l.id)!;
                      return (
                        <Linha
                          key={l.id}
                          linha={l}
                          podeEditar={podeEditar && !recotando}
                          onConfirmar={() =>
                            mudarLinhas((ls) => ls.map((s) => (s.id === l.id ? { ...s, confirmada: true } : s)))
                          }
                          onEditar={() => setDialogo({ linha: salva })}
                          onRemover={() => mudarLinhas((ls) => ls.filter((s) => s.id !== l.id))}
                        />
                      );
                    })}
                </ul>
              </Card>
            ))}
            {podeEditar && (
              <Button variant="outline" onClick={() => setDialogo({ linha: null })}>
                <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" /> Adicionar serviço
              </Button>
            )}
          </>
        )}
        <Card className="space-y-3 p-4">
          <div className="space-y-1.5">
            <Label htmlFor="exclusoes-escopo">Não está incluído (um item por linha)</Label>
            <Textarea
              id="exclusoes-escopo"
              value={exclusoes}
              onChange={(e) => setExclusoes(e.target.value)}
              placeholder={"Ex.: projeto estrutural e sondagem\nacabamento da face aparente\nlicenças e taxas"}
              rows={3}
            />
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-ink-soft">
              {motivos.length ? `Para gerar o documento: ${motivos.join(", ")}.` : "Pronto para enviar ao cliente."}
            </p>
            {podeEditar && (
              <Button variant="brand" onClick={() => setDocumento(true)} disabled={motivos.length > 0 || recotando}>
                <FileText className="mr-1.5 h-4 w-4" aria-hidden="true" /> Documento do cliente
              </Button>
            )}
          </div>
        </Card>
      </div>

      {documento && (
        <DocumentoDialog
          dados={{ nome: nome.trim(), clienteNome: clienteNome.trim(), ficha: fichaAtual() }}
          onRegistrar={registrar}
          onFechar={fecharDocumento}
        />
      )}

      {dialogo && (
        <ServicoDialog
          linha={dialogo.linha}
          etapas={etapas}
          uf={ficha.uf}
          regime={ficha.regime}
          onFechar={() => setDialogo(null)}
          onSalvar={(nova) => {
            mudarLinhas((ls) =>
              ls.some((l) => l.id === nova.id) ? ls.map((l) => (l.id === nova.id ? nova : l)) : [...ls, nova]
            );
            setDialogo(null);
          }}
        />
      )}
    </PilarPage>
  );
}

function Aviso({ titulo, descricao }: { titulo: string; descricao: string }) {
  return (
    <PilarPage title="Estimativa por escopo" breadcrumbs={BREADCRUMB}>
      <EmptyState icon={FileSpreadsheet} title={titulo} description={descricao} />
    </PilarPage>
  );
}

/** Estimativa por escopo (SPEC 176), montada à mão: serviços do SINAPI, quantidades com origem e BDI. */
export default function EstimativaEscopo() {
  usePageTitle("Estimativa por escopo");
  const { id } = useParams<{ id: string }>();
  const [params] = useSearchParams();
  const salva = useEstimativaDeEscopo(id);
  const lead = useLeadParaEstimar(id ? null : params.get("lead"));
  const proposta = usePropostaParaEstimar(id ? null : params.get("proposta"));

  if (salva.isLoading || lead.isLoading || proposta.isLoading) {
    return (
      <PilarPage title="Estimativa por escopo" breadcrumbs={BREADCRUMB}>
        <Esqueleto forma="formulario" label="Carregando a estimativa" />
      </PilarPage>
    );
  }
  if (id) {
    if (salva.error) return <Aviso titulo="Não foi possível abrir" descricao="Tente de novo em instantes." />;
    const e = salva.data;
    if (!e?.ficha) {
      return (
        <Aviso titulo="Estimativa não encontrada" descricao="Ela foi excluída ou não é uma estimativa por escopo." />
      );
    }
    return <Editor key={e.id} inicial={{ id: e.id, nome: e.nome, clienteNome: e.clienteNome ?? "", ficha: e.ficha }} />;
  }
  const p = proposta.data;
  const l = lead.data;
  return (
    <Editor
      inicial={{
        nome: p?.titulo ?? "",
        clienteNome: p?.nomeCliente ?? l?.nomeCompleto ?? "",
        ficha: FICHA_NOVA,
        vinculo: {
          leadId: p?.leadId ?? l?.id ?? null,
          propostaId: p?.id ?? null,
          clienteId: p?.clienteId ?? l?.clienteId ?? null,
        },
      }}
    />
  );
}
