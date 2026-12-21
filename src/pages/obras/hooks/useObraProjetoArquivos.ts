import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PENDENCIAS_PROJETO_KEY } from "@/hooks/usePendenciasObras";
import type { Tables } from "@/integrations/supabase/types";

export type ProjetoArquivo = Tables<"obra_projeto_arquivo">;
export type ProjetoEtapa = Tables<"obra_projeto_etapa">;

/** Enquanto houver arquivo nestes status, a tela fica perguntando como está. */
export const emLeitura = (a: ProjetoArquivo) => a.status === "na_fila" || a.status === "lendo";

export const BUCKET_PROJETO = "obra-projeto";
/** Mesmo teto do bucket (migration obra_projeto_arquivo). */
export const TAMANHO_MAXIMO = 200 * 1024 * 1024;

const chave = (obraId: string) => ["obra_projeto_arquivo", obraId] as const;

export function formatoDoArquivo(nome: string): "dwg" | "ifc" | null {
  const ext = nome.split(".").pop()?.toLowerCase();
  return ext === "dwg" || ext === "ifc" ? ext : null;
}

/** Por que o arquivo não pode ser enviado; null quando pode. */
export function recusaDoArquivo(arquivo: File): string | null {
  if (!formatoDoArquivo(arquivo.name)) return "Só DWG e IFC.";
  if (arquivo.size === 0) return "Arquivo vazio.";
  if (arquivo.size > TAMANHO_MAXIMO) return "Passa de 200 MB.";
  return null;
}

const ler = (parte: Blob) =>
  new Promise<string>((ok, falha) => {
    const leitor = new FileReader();
    leitor.onload = () => ok(String(leitor.result));
    leitor.onerror = () => falha(leitor.error);
    leitor.readAsText(parte, "latin1");
  });

/**
 * Pré-checagem do conteúdo, no aparelho: pega arquivo renomeado, vazio por dentro ou IFC cortado.
 * Não garante que a leitura vai dar certo (isso é do servidor de leitura).
 */
export async function conteudoRecusado(arquivo: File): Promise<string | null> {
  const inicio = await ler(arquivo.slice(0, 64));
  if (formatoDoArquivo(arquivo.name) === "dwg")
    return /^AC10\d\d/.test(inicio) ? null : "O conteúdo não é de um DWG. O arquivo pode estar corrompido.";
  if (!inicio.includes("ISO-10303-21")) return "O conteúdo não é de um IFC. O arquivo pode estar corrompido.";
  const fim = await ler(arquivo.slice(-256));
  return fim.includes("END-ISO-10303-21") ? null : "O IFC está incompleto. Exporte ou baixe de novo.";
}

export function useObraProjetoArquivos(obraId: string) {
  return useQuery({
    queryKey: chave(obraId),
    queryFn: async (): Promise<ProjetoArquivo[]> => {
      const { data, error } = await supabase
        .from("obra_projeto_arquivo")
        .select("*")
        .eq("obra_id", obraId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
    refetchInterval: (q) => (q.state.data?.some(emLeitura) ? 4000 : false),
  });
}

/** Log da leitura, escrito pelo servidor. Só consulta com o modal aberto. */
export function useObraProjetoEtapas(obraId: string, ativo: boolean) {
  return useQuery({
    queryKey: ["obra_projeto_etapa", obraId],
    enabled: ativo,
    refetchInterval: 3000,
    queryFn: async (): Promise<ProjetoEtapa[]> => {
      const { data, error } = await supabase
        .from("obra_projeto_etapa")
        .select("*")
        .eq("obra_id", obraId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** Leituras de cada obra por mês (migration obra_projeto_cota). */
export const LEITURAS_POR_OBRA = 5;

export function useLeiturasDoMes(obraId: string) {
  return useQuery({
    queryKey: ["obra_projeto_uso", obraId],
    queryFn: async () => {
      const hoje = new Date();
      const { count, error } = await supabase
        .from("obra_projeto_uso")
        .select("id", { count: "exact", head: true })
        .eq("obra_id", obraId)
        .gte("created_at", new Date(hoje.getFullYear(), hoje.getMonth(), 1).toISOString());
      if (error) throw error;
      return count ?? 0;
    },
  });
}

export function useEnviarArquivo(obraId: string, empresaId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ arquivo, disciplina }: { arquivo: File; disciplina: string }) => {
      const formato = formatoDoArquivo(arquivo.name);
      const recusa = recusaDoArquivo(arquivo);
      if (!formato || recusa) throw new Error(recusa ?? "Só DWG e IFC.");
      // O nome original fica só na linha: no caminho, acento e espaço quebram o Storage.
      const caminho = `${empresaId}/${obraId}/${crypto.randomUUID()}.${formato}`;
      const storage = supabase.storage.from(BUCKET_PROJETO);
      const { error: erroEnvio } = await storage.upload(caminho, arquivo, {
        contentType: "application/octet-stream",
      });
      if (erroEnvio) throw erroEnvio;
      const { error } = await supabase
        .from("obra_projeto_arquivo")
        .insert({ obra_id: obraId, nome: arquivo.name, caminho, tamanho_bytes: arquivo.size, formato, disciplina });
      if (error) {
        await storage.remove([caminho]);
        throw error;
      }
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: chave(obraId) });
      void qc.invalidateQueries({ queryKey: PENDENCIAS_PROJETO_KEY });
    },
  });
}

/** Acorda o servidor de leitura. Se falhar, o arquivo segue na fila e o próximo envio o leva junto. */
export async function dispararLeitura(obraId: string) {
  await supabase.functions.invoke("obra-projeto-ler", { body: { obra_id: obraId } }).catch(() => undefined);
}

export function useRemoverArquivo(obraId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, caminho }: ProjetoArquivo) => {
      const { error: erroArquivo } = await supabase.storage.from(BUCKET_PROJETO).remove([caminho]);
      if (erroArquivo) throw erroArquivo;
      const { error } = await supabase.from("obra_projeto_arquivo").delete().eq("id", id);
      if (error) throw error;
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: chave(obraId) });
      void qc.invalidateQueries({ queryKey: PENDENCIAS_PROJETO_KEY });
    },
  });
}
