import logoAutodesk from "@/assets/marcas/autodesk.png";
import { useState } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Box } from "lucide-react";
import { Linha } from "./integracoes/Linha";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { supabase } from "@/lib/supabase";
import { invocar } from "@/lib/googleDrive";

const call = <T,>(acao: string, params: Record<string, unknown> = {}) =>
  invocar<T>("autodesk", { acao, ...params }, "Falha na conexão com a Autodesk.");
const mensagem = (error: Error) => toast.error(error.message || "Tente novamente.");
const useEstadoAutodesk = () =>
  useQuery({
    queryKey: ["autodesk", "status"],
    queryFn: () => call<{ configurado: boolean; conectado: boolean }>("status"),
  });

async function conectarAutodesk(disciplina?: string) {
  const retorno = new URL(window.location.href);
  if (disciplina) {
    retorno.searchParams.set("disciplina", disciplina);
    retorno.hash = "disciplinas";
  }
  const { url } = await call<{ url: string }>("iniciar", {
    retorno: retorno.pathname + retorno.search + retorno.hash,
  });
  window.location.assign(url);
}

export function LinhaAutodesk() {
  const cache = useQueryClient();
  const status = useEstadoAutodesk();
  const [confirmar, setConfirmar] = useState(false);
  const action = useMutation({
    mutationFn: async () => {
      if (status.data?.conectado) {
        await call("desconectar");
        await cache.invalidateQueries({ queryKey: ["autodesk"] });
        setConfirmar(false);
      } else {
        await conectarAutodesk();
      }
    },
    onError: mensagem,
  });
  const conectado = !!status.data?.conectado;
  const [tom, estado] = status.isLoading
    ? (["neutral", "Verificando"] as const)
    : status.isError
      ? (["danger", "Sem resposta agora"] as const)
      : conectado
        ? (["done", "Conectado"] as const)
        : status.data?.configurado
          ? (["neutral", "Não conectado"] as const)
          : (["neutral", "Ainda não disponível"] as const);
  return (
    <>
      <Linha
        icone={Box}
        logo={logoAutodesk}
        nome="Autodesk"
        tom={tom}
        estado={estado}
        menu={conectado ? [{ rotulo: "Desconectar", onSelecionar: () => setConfirmar(true) }] : undefined}
        acao={
          status.isError ? (
            <Button variant="outline" size="sm" onClick={() => status.refetch()}>
              Tentar novamente
            </Button>
          ) : !conectado && status.data?.configurado ? (
            <Button
              variant="outline"
              size="sm"
              aria-label="Conectar Autodesk"
              loading={action.isPending}
              onClick={() => action.mutate()}
            >
              Conectar
            </Button>
          ) : null
        }
      />
      <ConfirmDialog
        open={confirmar}
        onOpenChange={setConfirmar}
        onConfirm={() => action.mutate()}
        loading={action.isPending}
        keepOpen
        variant="destructive"
        title="Desconectar a Autodesk?"
        description="A Pilar para de acompanhar as versões dos arquivos vinculados. Nada muda na sua conta Autodesk."
        confirmText="Desconectar"
      />
    </>
  );
}

type Item = { id: string; nome: string; tipo: string; url: string };
type Nivel = { hub?: string; project?: string; folder?: string; page?: string };
type AutodeskVinculosProps =
  | { disciplina: string; projetoId?: never; canEdit?: boolean }
  | { disciplina?: never; projetoId: string; canEdit: boolean };

export function AutodeskDisciplina({ disciplina, projetoId, canEdit = true }: AutodeskVinculosProps) {
  const cache = useQueryClient();
  const status = useEstadoAutodesk();
  const conectar = useMutation({ mutationFn: () => conectarAutodesk(disciplina), onError: mensagem });
  const [historico, setHistorico] = useState<Nivel[]>([]);
  const nivel = historico[historico.length - 1];
  const chave = ["autodesk", "vinculos", projetoId ? "projeto" : "disciplina", projetoId ?? disciplina];
  const links = useQuery({
    queryKey: chave,
    queryFn: async () => {
      const { data, error } = projetoId
        ? await supabase
            .from("autodesk_recursos")
            .select("id,nome,url")
            .eq("projeto_id", projetoId)
            .eq("vinculado_ao_projeto", true)
            .order("nome")
            .order("id")
        : await supabase.rpc("autodesk_listar", { p_disciplina: disciplina! });
      if (error) throw error;
      return data;
    },
  });
  const lista = useQuery({
    queryKey: ["autodesk", "itens", nivel],
    enabled: !!nivel && !!status.data?.conectado,
    staleTime: 0,
    gcTime: 0,
    queryFn: () => call<{ itens: Item[]; proxima: string | null }>("listar", nivel),
  });
  const editar = useMutation({
    mutationFn: async (item: Item | string) => {
      const recurso =
        typeof item === "string"
          ? null
          : {
              p_projeto_externo: nivel?.project || item.id,
              p_recurso: item.id,
              p_tipo: item.tipo,
              p_nome: item.nome,
              p_url: item.url,
            };
      const result = recurso
        ? projetoId
          ? await supabase.rpc("autodesk_vincular_projeto", { p_projeto: projetoId, ...recurso })
          : await supabase.rpc("autodesk_vincular", { p_disciplina: disciplina!, ...recurso })
        : projetoId
          ? await supabase
              .from("autodesk_recursos")
              .update({ vinculado_ao_projeto: false })
              .eq("projeto_id", projetoId)
              .eq("id", item as string)
          : await supabase.rpc("autodesk_desvincular", { p_disciplina: disciplina!, p_recurso: item as string });
      if (result.error) throw result.error;
    },
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: chave });
      toast.success("Vínculos atualizados");
    },
    onError: mensagem,
  });
  function entrar(item: Item) {
    const proximo =
      item.tipo === "hubs"
        ? { hub: item.id }
        : item.tipo === "projects"
          ? { hub: nivel.hub, project: item.id }
          : { hub: nivel.hub, project: nivel.project, folder: item.id };
    setHistorico([...historico, proximo]);
  }
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold">
        {projetoId ? "Autodesk · projeto inteiro" : "Arquivos e projetos Autodesk"}
      </h3>
      {links.isError && (
        <Button type="button" variant="ghost" onClick={() => links.refetch()}>
          Recarregar vínculos
        </Button>
      )}
      {links.data?.map((link) => (
        <div className="flex items-center justify-between gap-2" key={link.id}>
          <a className="underline" href={link.url} target="_blank" rel="noreferrer">
            {link.nome}
          </a>
          {canEdit && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={editar.isPending}
              onClick={() => editar.mutate(link.id)}
            >
              Desvincular
            </Button>
          )}
        </div>
      ))}
      {canEdit &&
        (status.isError ? (
          <Button type="button" variant="outline" onClick={() => status.refetch()}>
            Tentar consultar a conexão novamente
          </Button>
        ) : status.data?.conectado ? (
          <Button type="button" variant="outline" onClick={() => setHistorico(nivel ? [] : [{}])}>
            {nivel ? "Fechar seleção" : projetoId ? "Vincular ao projeto inteiro" : "Vincular da Autodesk"}
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            disabled={!status.data?.configurado || conectar.isPending}
            onClick={() => conectar.mutate()}
          >
            {status.data && !status.data.configurado ? "Aguardando configuração" : "Conectar Autodesk"}
          </Button>
        ))}
      {canEdit && nivel && status.data?.conectado && (
        <div className="space-y-2">
          {historico.length > 1 && (
            <Button type="button" variant="ghost" onClick={() => setHistorico(historico.slice(0, -1))}>
              Voltar
            </Button>
          )}
          {lista.isLoading && <p>Carregando…</p>}
          {lista.isError && <p>{lista.error.message} Consulte Configurações → Integrações.</p>}
          {lista.data?.itens.length === 0 && <p>Nenhum item disponível nesta conta ou pasta.</p>}
          {lista.data?.itens.map((item) => (
            <div key={item.id} className="flex items-center justify-between gap-2 text-sm">
              {["hubs", "projects", "folders"].includes(item.tipo) ? (
                <button type="button" className="text-left underline" onClick={() => entrar(item)}>
                  {item.nome}
                </button>
              ) : (
                <span>{item.nome}</span>
              )}
              {item.url && ["projects", "folders", "items"].includes(item.tipo) && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={editar.isPending}
                  onClick={() => editar.mutate(item)}
                >
                  Vincular
                </Button>
              )}
            </div>
          ))}
          {lista.data?.proxima && (
            <Button type="button" onClick={() => setHistorico([...historico, { ...nivel, page: lista.data.proxima! }])}>
              Próxima página
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
