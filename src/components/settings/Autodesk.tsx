import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { useState } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { supabase } from "@/lib/supabase";
import { invocar } from "@/lib/googleDrive";

type AutodeskFunctions = {
  autodesk_vincular: {
    Args: {
      p_disciplina: string;
      p_projeto_externo: string;
      p_recurso: string;
      p_tipo: string;
      p_nome: string;
      p_url: string;
    };
    Returns: undefined;
  };
  autodesk_listar: {
    Args: { p_disciplina: string };
    Returns: { id: string; nome: string; url: string }[];
  };
  autodesk_desvincular: {
    Args: { p_disciplina: string; p_recurso: string };
    Returns: undefined;
  };
};
type AutodeskDatabase = Database & { public: { Functions: AutodeskFunctions } };
const autodeskClient = supabase as unknown as SupabaseClient<AutodeskDatabase>;

const call = <T,>(acao: string, params: Record<string, unknown> = {}) =>
  invocar<T>("autodesk", { acao, ...params }, "Falha na conexão com a Autodesk.");
const mensagem = (error: Error) => toast.error(error.message || "Tente novamente.");
export function AutodeskCard() {
  const cache = useQueryClient();
  const status = useQuery({
    queryKey: ["autodesk", "status"],
    queryFn: () => call<{ configurado: boolean; conectado: boolean }>("status"),
  });
  const action = useMutation({
    mutationFn: async () => {
      if (status.data?.conectado) {
        await call("desconectar");
        await cache.invalidateQueries({ queryKey: ["autodesk"] });
      } else {
        const { url } = await call<{ url: string }>("iniciar", {
          retorno: location.pathname + location.search + location.hash,
        });
        location.assign(url);
      }
    },
    onError: mensagem,
  });
  return (
    <Card>
      <CardContent className="space-y-2 pt-6">
        <h3 className="font-semibold">Autodesk</h3>
        <p className="text-sm text-muted-foreground">
          {status.data?.conectado
            ? "Conta conectada. Vincule projetos, pastas e arquivos nas disciplinas."
            : "Conecte sua conta para escolher projetos, pastas e arquivos da Autodesk."}
        </p>
        {status.isError ? (
          <Button onClick={() => status.refetch()}>Tentar novamente</Button>
        ) : (
          <Button
            disabled={action.isPending || !status.data || (!status.data.configurado && !status.data.conectado)}
            onClick={() => action.mutate()}
          >
            {status.data?.conectado
              ? "Desconectar"
              : status.data && !status.data.configurado
                ? "Aguardando configuração"
                : "Conectar Autodesk"}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

type Item = { id: string; nome: string; tipo: string; url: string };
type Nivel = { hub?: string; project?: string; folder?: string; page?: string };
export function AutodeskDisciplina({ disciplina }: { disciplina: string }) {
  const cache = useQueryClient();
  const [historico, setHistorico] = useState<Nivel[]>([]);
  const nivel = historico[historico.length - 1];
  const chave = ["autodesk", "vinculos", disciplina];
  const links = useQuery({
    queryKey: chave,
    queryFn: async () => {
      const { data, error } = await autodeskClient.rpc("autodesk_listar", { p_disciplina: disciplina });
      if (error) throw error;
      return data;
    },
  });
  const lista = useQuery({
    queryKey: ["autodesk", "itens", nivel],
    enabled: !!nivel,
    staleTime: 0,
    gcTime: 0,
    queryFn: () => call<{ itens: Item[]; proxima: string | null }>("listar", nivel),
  });
  const editar = useMutation({
    mutationFn: async (item: Item | string) => {
      const result =
        typeof item === "string"
          ? await autodeskClient.rpc("autodesk_desvincular", { p_disciplina: disciplina, p_recurso: item })
          : await autodeskClient.rpc("autodesk_vincular", {
              p_disciplina: disciplina,
              p_projeto_externo: nivel?.project || item.id,
              p_recurso: item.id,
              p_tipo: item.tipo,
              p_nome: item.nome,
              p_url: item.url,
            });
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
      <h3 className="text-sm font-semibold">Arquivos e projetos Autodesk</h3>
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
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={editar.isPending}
            onClick={() => editar.mutate(link.id)}
          >
            Desvincular
          </Button>
        </div>
      ))}
      <Button type="button" variant="outline" onClick={() => setHistorico(nivel ? [] : [{}])}>
        {nivel ? "Fechar seleção" : "Vincular da Autodesk"}
      </Button>
      {nivel && (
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
