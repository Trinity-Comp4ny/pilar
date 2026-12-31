import { useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { useQuery } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { MapPin } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Switch } from "@/components/ui/switch";
import { FormDialog } from "@/components/FormDialog";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-picker";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EscolhaChips } from "@/components/forms/EscolhaChips";
import { usePermissions } from "@/hooks/usePermissions";
import { useProjetosLite, usePessoasEmpresa } from "@/hooks/tarefas/useTarefas";
import { useCreateObra, useObras, useUpdateObra, type ObraResumo } from "@/pages/obras/hooks/useObras";
import { STATUS_OBRA_OPCOES } from "@/lib/obras";
import { lookupCEP } from "@/lib/brasilApi";
import { geocodarCidade } from "@/pages/obras/lib/clima";
import { formatCEP, onlyDigits } from "@/lib/maskUtils";
import { parseCapacidadeError, type CapacidadeErro } from "@/lib/capacidade";
import { DesbloqueioNivel } from "@/components/trial/DesbloqueioNivel";
import { useNivelConfianca } from "@/hooks/useNivelConfianca";
import { analytics } from "@/lib/analytics";
import { useFluxosObra } from "@/pages/obras/hooks/useFluxosObra";
import { gravarPlanoDoCronograma } from "@/pages/obras/hooks/useImportarCronograma";
import { vincularObraAoFluxo } from "@/pages/obras/hooks/useSincronizarFluxoObra";
import { planoDoFluxo } from "@/pages/obras/lib/fluxoObra";
import { useQueryClient } from "@tanstack/react-query";
import { PlacaSelect } from "@/components/placa/PlacaSelect";
import { dataDaPlaca, placaStatusDe } from "@/lib/placa";

import { BusyMark } from "@/components/motion/BusyMark";
import { conquista, noPrazo } from "@/components/motion/conquista";

const SEM_RESPONSAVEL = "__none__";
const SEM_FLUXO = "__sem_fluxo__";
const SEM_PROJETO = "__none__";
const SEM_CLIENTE = "__none__";

const schema = z
  .object({
    nome: z.string().trim().min(1, "Dê um nome à obra"),
    status: z.enum(["planejada", "em_andamento", "paralisada", "concluida"]),
    modelo_cobranca: z.enum(["administracao", "preco_fechado"]),
    taxa_administracao_pct: z.string(),
    projeto_id: z.string(),
    responsavel_id: z.string(),
    cliente_id: z.string(),
    visivel_portal: z.boolean(),
    cep: z.string(),
    data_inicio_prevista: z.string(),
    data_fim_prevista: z.string(),
    observacoes: z.string(),
    placa_status: z.enum(["sem_placa", "nao_instalada", "instalada", "retirada"]),
  })
  .superRefine((d, ctx) => {
    if (d.data_inicio_prevista && d.data_fim_prevista && d.data_fim_prevista < d.data_inicio_prevista) {
      ctx.addIssue({ code: "custom", path: ["data_fim_prevista"], message: "O fim não pode ser antes do início" });
    }
  });
type FormData = z.infer<typeof schema>;

const VAZIO: FormData = {
  nome: "",
  status: "planejada",
  modelo_cobranca: "administracao",
  taxa_administracao_pct: "",
  projeto_id: SEM_PROJETO,
  responsavel_id: SEM_RESPONSAVEL,
  cliente_id: SEM_CLIENTE,
  visivel_portal: false,
  cep: "",
  data_inicio_prevista: "",
  data_fim_prevista: "",
  observacoes: "",
  placa_status: "sem_placa",
};

type Local = { cidade: string; localizacao: string; latitude: number | null; longitude: number | null };

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  obra?: ObraResumo | null;
  /** Status com que a obra nova nasce (botão no pé da coluna do quadro). */
  statusInicial?: string;
  onSaved?: () => void;
}

export function ObraFormDialog({ open, onOpenChange, obra, onSaved, statusInicial }: Props) {
  const isEdit = !!obra;
  const { can } = usePermissions();
  const mostrarProjeto = can("projetos", "view");

  const { data: projetos = [] } = useProjetosLite();
  const { data: pessoas = [] } = usePessoasEmpresa();
  const { data: clientes = [] } = useClientesLite();
  const { data: obrasExistentes = [] } = useObrasParaFiltro(isEdit);
  const criar = useCreateObra();
  const qc = useQueryClient();
  const { data: fluxos = [] } = useFluxosObra();
  const [fluxoId, setFluxoId] = useState(SEM_FLUXO);
  const atualizar = useUpdateObra();

  const [local, setLocal] = useState<Local | null>(null);
  const [buscandoCep, setBuscandoCep] = useState(false);
  const ultimoCep = useRef("");
  const [capacidadeErro, setCapacidadeErro] = useState<CapacidadeErro | null>(null);
  const { isAdmin } = useNivelConfianca();

  const form = useForm<FormData>({ resolver: zodResolver(schema), defaultValues: VAZIO });
  const { register, handleSubmit, reset, watch, setValue, formState } = form;

  // Projetos que já têm obra ligada não aparecem (evita dois vínculos no mesmo).
  const projetosDisponiveis = useMemo(() => {
    const ocupados = new Set(obrasExistentes.map((o) => o.projeto_id).filter(Boolean));
    // mantém o projeto atual da obra em edição na lista
    return projetos.filter((p) => !ocupados.has(p.id) || p.id === obra?.projeto_id);
  }, [projetos, obrasExistentes, obra?.projeto_id]);

  useEffect(() => {
    if (!open) return;
    ultimoCep.current = "";
    if (obra) {
      reset({
        nome: obra.nome,
        status: obra.status as FormData["status"],
        modelo_cobranca: (obra.modelo_cobranca as FormData["modelo_cobranca"]) ?? "administracao",
        taxa_administracao_pct: obra.taxa_administracao_pct ? String(obra.taxa_administracao_pct) : "",
        projeto_id: obra.projeto_id ?? SEM_PROJETO,
        responsavel_id: obra.responsavel_id ?? SEM_RESPONSAVEL,
        cliente_id: obra.cliente_id ?? SEM_CLIENTE,
        visivel_portal: obra.visivel_portal ?? false,
        cep: formatCEP(obra.cep ?? ""),
        data_inicio_prevista: obra.data_inicio_prevista ?? "",
        data_fim_prevista: obra.data_fim_prevista ?? "",
        observacoes: obra.observacoes ?? "",
        placa_status: placaStatusDe(obra.placa_status),
      });
      setLocal(
        obra.localizacao || obra.latitude != null
          ? {
              cidade: obra.cidade ?? "",
              localizacao: obra.localizacao ?? "",
              latitude: obra.latitude,
              longitude: obra.longitude,
            }
          : null
      );
    } else {
      reset(statusInicial ? { ...VAZIO, status: statusInicial as FormData["status"] } : VAZIO);
      setLocal(null);
    }
  }, [open, obra, reset, statusInicial]);

  // CEP → endereço (BrasilAPI) → coordenadas (Open-Meteo). Mesmo gesto do projeto.
  const buscarCep = async (cepRaw: string) => {
    const d = onlyDigits(cepRaw);
    if (d.length !== 8 || d === ultimoCep.current) return;
    ultimoCep.current = d;
    setBuscandoCep(true);
    try {
      const end = await lookupCEP(d);
      if (!end) {
        toast.error("CEP não encontrado");
        return;
      }
      const partes = [end.street, end.neighborhood, end.city, end.state].filter(Boolean);
      const localizacao = partes.join(", ");
      let latitude: number | null = null;
      let longitude: number | null = null;
      try {
        const geo = await geocodarCidade(end.city, end.state);
        if (geo[0]) {
          latitude = geo[0].latitude;
          longitude = geo[0].longitude;
        }
      } catch {
        // geocode falhou: mantém endereço, sem coordenadas (clima fica indisponível)
      }
      setLocal({ cidade: end.city, localizacao, latitude, longitude });
    } catch {
      toast.error("Erro ao buscar CEP");
    } finally {
      setBuscandoCep(false);
    }
  };

  const onSubmit = handleSubmit(async (data) => {
    const payload = {
      nome: data.nome.trim(),
      status: data.status,
      modelo_cobranca: data.modelo_cobranca,
      taxa_administracao_pct: data.modelo_cobranca === "administracao" ? Number(data.taxa_administracao_pct) || 0 : 0,
      projeto_id: mostrarProjeto && data.projeto_id !== SEM_PROJETO ? data.projeto_id : null,
      responsavel_id: data.responsavel_id === SEM_RESPONSAVEL ? null : data.responsavel_id,
      cliente_id: data.cliente_id === SEM_CLIENTE ? null : data.cliente_id,
      visivel_portal: data.visivel_portal,
      cep: onlyDigits(data.cep) || null,
      cidade: local?.cidade || null,
      localizacao: local?.localizacao || null,
      latitude: local?.latitude ?? null,
      longitude: local?.longitude ?? null,
      data_inicio_prevista: data.data_inicio_prevista || null,
      data_fim_prevista: data.data_fim_prevista || null,
      observacoes: data.observacoes.trim() || null,
      placa_status: data.placa_status,
      // Só regrava a data quando a situação muda; senão mantém a que já estava.
      placa_data:
        obra && placaStatusDe(obra.placa_status) === data.placa_status
          ? (obra.placa_data ?? null)
          : dataDaPlaca(data.placa_status),
    };
    try {
      if (isEdit && obra) {
        await atualizar.mutateAsync({ id: obra.id, ...payload });
        if (payload.status === "concluida" && obra.status !== "concluida")
          conquista("Obra concluída", [payload.nome, noPrazo(payload.data_fim_prevista)]);
        else toast.success("Obra atualizada");
      } else {
        const nova = await criar.mutateAsync(payload);
        analytics.track("obra_criada", { com_projeto: Boolean(payload.projeto_id) });
        const fluxo = fluxos.find((f) => f.id === fluxoId);
        if (fluxo) {
          // O cronograma nasce do fluxo, a partir do início previsto (ou de hoje). Se falhar, a obra já existe:
          // avisa e deixa aplicar de novo pelo cronograma.
          try {
            const inicio = payload.data_inicio_prevista ?? new Date().toISOString().slice(0, 10);
            await gravarPlanoDoCronograma(nova.id, payload.projeto_id, 0, planoDoFluxo(fluxo.estrutura, inicio));
            await vincularObraAoFluxo(nova.id, fluxo.id).catch(() => undefined);
            qc.invalidateQueries({ queryKey: ["obra_frente"] });
            qc.invalidateQueries({ queryKey: ["obra_tarefas"] });
            toast.success("Obra criada com o cronograma do fluxo", { description: fluxo.nome });
          } catch {
            toast.warning("Obra criada, mas o fluxo não entrou", {
              description: "Aplique de novo pelo cronograma da obra.",
            });
          }
        } else {
          toast.success("Obra criada");
        }
      }
      onOpenChange(false);
      onSaved?.();
    } catch (e) {
      const capacidade = parseCapacidadeError(e);
      if (capacidade) {
        analytics.track("trial_limite_atingido", { recurso: capacidade.recurso, limite: capacidade.limite });
        setCapacidadeErro(capacidade);
      } else {
        toast.error("Não foi possível salvar", {
          description: e instanceof Error ? e.message : "Tente novamente",
        });
      }
    }
  });

  const saving = criar.isPending || atualizar.isPending;

  return (
    <>
      <FormDialog
        open={open}
        onOpenChange={onOpenChange}
        title={isEdit ? "Editar obra" : "Nova obra"}
        description="Registre a obra e a localização. O CEP alimenta a previsão do tempo na aba Clima."
        size="md"
        onSubmit={onSubmit}
        isPending={saving}
        submitLabel={isEdit ? "Salvar" : "Criar obra"}
      >
        <div className="space-y-1.5">
          <Label htmlFor="nome">Nome da obra *</Label>
          <Input id="nome" {...register("nome")} placeholder="Ex.: Residência Alphaville" />
          {formState.errors.nome && <p className="text-xs text-danger-strong">{formState.errors.nome.message}</p>}
        </div>

        {/* Bloco de decisão — Situação (S3/R14): poucas opções à vista. */}
        <p className="text-sm font-semibold text-ink">Situação</p>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Em que fase está a obra?</Label>
            <EscolhaChips
              ariaLabel="Status da obra"
              opcoes={STATUS_OBRA_OPCOES}
              value={watch("status")}
              onChange={(v) => setValue("status", v as FormData["status"])}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="responsavel">Responsável</Label>
            <Select value={watch("responsavel_id")} onValueChange={(v) => setValue("responsavel_id", v)}>
              <SelectTrigger id="responsavel">
                <SelectValue placeholder="Ninguém" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={SEM_RESPONSAVEL}>Ninguém</SelectItem>
                {pessoas.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Bloco de decisão — Cobrança (S3/R14): 2 opções, rádio visível. */}
        <p className="text-sm font-semibold text-ink">Cobrança</p>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Como é a cobrança?</Label>
            <EscolhaChips
              ariaLabel="Modelo de cobrança"
              opcoes={[
                { value: "administracao", label: "Administração" },
                { value: "preco_fechado", label: "Preço fechado" },
              ]}
              value={watch("modelo_cobranca")}
              onChange={(v) => setValue("modelo_cobranca", v as FormData["modelo_cobranca"])}
            />
          </div>
          {watch("modelo_cobranca") === "administracao" && (
            <div className="space-y-1.5">
              <Label htmlFor="taxa">Taxa de administração (%)</Label>
              <Input
                id="taxa"
                type="number"
                step="0.01"
                min="0"
                max="100"
                placeholder="Ex.: 10"
                {...register("taxa_administracao_pct")}
              />
            </div>
          )}
        </div>
        {watch("modelo_cobranca") === "administracao" && (
          <p className="-mt-2 text-xs text-muted-foreground">
            A taxa vira receita do escritório automaticamente a cada despesa lançada na conta da obra.
          </p>
        )}

        {/* Bloco de decisão — Localização (S3/R15). */}
        <p className="text-sm font-semibold text-ink">Localização</p>
        <div className="grid grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="cep">CEP da obra</Label>
            <div className="relative">
              <Input
                id="cep"
                inputMode="numeric"
                placeholder="00000-000"
                maxLength={9}
                {...register("cep", {
                  onChange: (e) => {
                    const formatado = formatCEP(e.target.value);
                    e.target.value = formatado;
                    setValue("cep", formatado, { shouldDirty: true });
                    buscarCep(formatado);
                  },
                })}
              />
              {buscandoCep && (
                <BusyMark className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              )}
            </div>
          </div>
          <div className="col-span-2 space-y-1.5">
            <Label htmlFor="endereco" className="inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-muted-foreground" />
              Endereço
            </Label>
            <Input
              id="endereco"
              placeholder={buscandoCep ? "Buscando endereço..." : "Preenche pelo CEP, edite se precisar"}
              value={local?.localizacao ?? ""}
              onChange={(e) =>
                setLocal((prev) => ({
                  cidade: prev?.cidade ?? "",
                  localizacao: e.target.value,
                  latitude: prev?.latitude ?? null,
                  longitude: prev?.longitude ?? null,
                }))
              }
            />
            {local && local.localizacao && local.latitude == null && (
              <p className="text-xs text-muted-foreground">
                Sem coordenadas pra este endereço — a previsão de tempo na aba Clima fica indisponível.
              </p>
            )}
          </div>
        </div>

        {/* Bloco de decisão — Vínculos (S3/R15). Projeto e cliente seguem de
            dropdown: são listas longas, não poucas opções (R14). */}
        <p className="text-sm font-semibold text-ink">Vínculos</p>
        {mostrarProjeto && (
          <div className="space-y-1.5">
            <Label htmlFor="projeto">Projeto (opcional)</Label>
            <Select value={watch("projeto_id")} onValueChange={(v) => setValue("projeto_id", v)}>
              <SelectTrigger id="projeto">
                <SelectValue placeholder="Sem projeto" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={SEM_PROJETO}>Sem projeto</SelectItem>
                {projetosDisponiveis.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Vincule para conectar a execução ao faturamento e à margem do projeto.
            </p>
          </div>
        )}

        {/* Portal do cliente: quem vê e se está publicada */}
        <div className="space-y-1.5">
          <Label htmlFor="cliente">Cliente</Label>
          <Select value={watch("cliente_id")} onValueChange={(v) => setValue("cliente_id", v)}>
            <SelectTrigger id="cliente">
              <SelectValue placeholder="Sem cliente" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={SEM_CLIENTE}>Sem cliente</SelectItem>
              {clientes.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-start justify-between gap-3 rounded-lg border p-3">
          <div className="space-y-0.5">
            <Label htmlFor="visivel_portal">Visível no portal do cliente</Label>
            <p className="text-xs text-muted-foreground">
              O dono acompanha o andamento e a prestação de contas. Só vale para obra em administração com cliente
              vinculado.
            </p>
          </div>
          <Switch
            id="visivel_portal"
            checked={watch("visivel_portal")}
            onCheckedChange={(v) => setValue("visivel_portal", v)}
          />
        </div>

        {/* Bloco de decisão — Prazos (S3/R15). */}
        <p className="text-sm font-semibold text-ink">Prazos</p>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="inicio">Início previsto</Label>
            <DatePicker
              id="inicio"
              value={watch("data_inicio_prevista") ?? ""}
              onChange={(v) =>
                setValue("data_inicio_prevista", v, { shouldDirty: true, shouldValidate: formState.isSubmitted })
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fim">Fim previsto</Label>
            <DatePicker
              id="fim"
              value={watch("data_fim_prevista") ?? ""}
              onChange={(v) =>
                setValue("data_fim_prevista", v, { shouldDirty: true, shouldValidate: formState.isSubmitted })
              }
            />
            {formState.errors.data_fim_prevista && (
              <p className="text-xs text-danger-strong">{formState.errors.data_fim_prevista.message}</p>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="placa">Placa da obra</Label>
          <PlacaSelect id="placa" value={watch("placa_status")} onChange={(v) => setValue("placa_status", v)} />
        </div>

        {!isEdit && fluxos.length > 0 && (
          <div className="space-y-1.5">
            <Label htmlFor="fluxo">Fluxo do cronograma (opcional)</Label>
            <Select value={fluxoId} onValueChange={setFluxoId}>
              <SelectTrigger id="fluxo">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={SEM_FLUXO}>Começar sem cronograma</SelectItem>
                {fluxos.map((f) => (
                  <SelectItem key={f.id} value={f.id}>
                    {f.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Cria fases, etapas, serviços e tarefas com o prestador padrão, a partir do início previsto.
            </p>
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="obs">Observações</Label>
          <Textarea id="obs" rows={2} {...register("observacoes")} />
        </div>
      </FormDialog>

      {capacidadeErro && (
        <DesbloqueioNivel
          open
          onOpenChange={(o) => !o && setCapacidadeErro(null)}
          recurso={capacidadeErro.recurso}
          limite={capacidadeErro.limite}
          isAdmin={isAdmin}
        />
      )}
    </>
  );
}

// Lista leve de obras só para filtrar projetos já ocupados no modo criação.
function useObrasParaFiltro(isEdit: boolean) {
  const q = useObras();
  return { data: isEdit ? [] : (q.data ?? []) };
}

// Lista leve de clientes para vincular a obra ao portal do cliente.
function useClientesLite() {
  return useQuery({
    queryKey: ["clientes-lite"],
    queryFn: async (): Promise<{ id: string; nome: string }[]> => {
      const { data, error } = await supabase.from("clientes").select("id, nome").is("deleted_at", null).order("nome");
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 1000 * 60 * 5,
  });
}
