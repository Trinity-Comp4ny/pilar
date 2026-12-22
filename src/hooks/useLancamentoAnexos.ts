import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getSafeErrorMessage } from "@/lib/safeError";
import { grupoDoAnexo, prepararArquivo, type AnexoPendente, type TipoAnexo } from "@/lib/anexosLancamento";

const BUCKET = "lancamento-anexos";
const VALIDADE_LINK_S = 60 * 60;

type Lancamento = { id: string; tipo: "receita" | "despesa" | "transferencia"; grupo_parcela: string | null };

/** Onde o anexo entra: a linha e, se parcelada, o grupo. */
export interface AlvoAnexo {
  tipo: "receita" | "despesa";
  id: string;
  grupoParcela: string | null;
}

export interface LancamentoAnexo {
  id: string;
  tipo: TipoAnexo;
  nome: string;
  caminho: string;
  mime: string;
  tamanho_bytes: number;
  grupo_parcela: string | null;
  /** Link temporário já pronto: abrir com um toque, sem o navegador bloquear a aba. */
  url: string | null;
}

function invalidarAnexos(qc: QueryClient) {
  return Promise.all(
    ["lancamento-anexos", "lancamentos-com-anexo", "lancamentos-pagina", "lancamentos-resumo"].map((k) =>
      qc.invalidateQueries({ queryKey: [k] })
    )
  );
}

/** Sobe os arquivos e devolve os que falharam, para a tela dizer quais e deixar tentar de novo. */
export async function enviarAnexos(alvo: AlvoAnexo, pendentes: AnexoPendente[]): Promise<AnexoPendente[]> {
  if (pendentes.length === 0) return [];
  const { data: empresaId, error } = await supabase.rpc("get_user_empresa_id");
  if (error || !empresaId) return pendentes;
  const falhas: AnexoPendente[] = [];
  // Um por vez: no 4G, três fotos em paralelo costumam cair juntas.
  for (const p of pendentes) {
    try {
      const { corpo, mime, extensao } = await prepararArquivo(p.arquivo);
      const caminho = `${empresaId}/${alvo.id}/${crypto.randomUUID()}.${extensao}`;
      const up = await supabase.storage.from(BUCKET).upload(caminho, corpo, { contentType: mime, upsert: false });
      if (up.error) throw up.error;
      const { error: erroLinha } = await supabase.from("lancamento_anexos").insert({
        tipo_lancamento: alvo.tipo,
        lancamento_id: alvo.id,
        grupo_parcela: grupoDoAnexo(p.tipo, alvo.grupoParcela),
        tipo: p.tipo,
        nome: p.arquivo.name.slice(0, 255) || "arquivo",
        caminho,
        tamanho_bytes: corpo.size,
        mime,
      });
      if (erroLinha) {
        await supabase.storage.from(BUCKET).remove([caminho]);
        throw erroLinha;
      }
    } catch {
      falhas.push(p);
    }
  }
  return falhas;
}

/** Aviso único de falha: o lançamento já está salvo, só o arquivo não subiu. */
export function avisarFalhaAnexos(falhas: AnexoPendente[]) {
  if (falhas.length === 0) return;
  toast.error(falhas.length === 1 ? "Um anexo não subiu" : `${falhas.length} anexos não subiram`, {
    description: `${falhas.map((f) => f.arquivo.name).join(", ")}. O lançamento foi salvo; abra e anexe de novo.`,
  });
}

/** Anexos do lançamento, mais os que valem para a compra parcelada inteira. */
export function useLancamentoAnexos(l: Lancamento | null) {
  const qc = useQueryClient();
  const tipo = l && l.tipo !== "transferencia" ? l.tipo : null;
  const id = l?.id ?? "";
  const grupo = l?.grupo_parcela ?? null;

  const query = useQuery({
    queryKey: ["lancamento-anexos", id, grupo],
    enabled: !!tipo && !!id,
    // O link vale 1 hora: renova antes de vencer.
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<LancamentoAnexo[]> => {
      const base = supabase
        .from("lancamento_anexos")
        .select("id, tipo, nome, caminho, mime, tamanho_bytes, grupo_parcela");
      const { data, error } = await (
        grupo ? base.or(`lancamento_id.eq.${id},grupo_parcela.eq.${grupo}`) : base.eq("lancamento_id", id)
      ).order("created_at");
      if (error) throw error;
      if (!data?.length) return [];
      const { data: links } = await supabase.storage.from(BUCKET).createSignedUrls(
        data.map((a) => a.caminho),
        VALIDADE_LINK_S
      );
      return data.map((a) => ({
        ...a,
        tipo: a.tipo as TipoAnexo,
        url: links?.find((x) => x.path === a.caminho)?.signedUrl ?? null,
      }));
    },
  });

  const enviar = useMutation({
    mutationFn: (pendentes: AnexoPendente[]) => enviarAnexos({ tipo: tipo!, id, grupoParcela: grupo }, pendentes),
    onSuccess: async (falhas, enviados) => {
      const ok = enviados.length - falhas.length;
      if (ok > 0) toast.success(ok === 1 ? "Anexo salvo" : `${ok} anexos salvos`);
      if (falhas.length > 0) {
        toast.error(falhas.length === 1 ? "Um anexo não subiu" : `${falhas.length} anexos não subiram`, {
          description: `${falhas.map((f) => f.arquivo.name).join(", ")}. Tente de novo em instantes.`,
        });
      }
      await invalidarAnexos(qc);
    },
  });

  const trocarTipo = useMutation({
    mutationFn: async ({ anexo, tipo: novo }: { anexo: LancamentoAnexo; tipo: TipoAnexo }) => {
      const { error } = await supabase
        .from("lancamento_anexos")
        .update({ tipo: novo, grupo_parcela: grupoDoAnexo(novo, grupo) })
        .eq("id", anexo.id);
      if (error) throw error;
    },
    onSuccess: () => invalidarAnexos(qc),
    onError: (e) =>
      toast.error("Não foi possível trocar o tipo", {
        description: getSafeErrorMessage(e, "Tente de novo em instantes."),
      }),
  });

  const remover = useMutation({
    mutationFn: async (anexo: LancamentoAnexo) => {
      const { error } = await supabase.from("lancamento_anexos").delete().eq("id", anexo.id);
      if (error) throw error;
      // Depois da linha: o bucket só deixa apagar arquivo que nenhum lançamento usa.
      await supabase.storage.from(BUCKET).remove([anexo.caminho]);
    },
    onSuccess: async () => {
      toast.success("Anexo excluído");
      await invalidarAnexos(qc);
    },
    onError: (e) =>
      toast.error("Não foi possível excluir o anexo", {
        description: getSafeErrorMessage(e, "Tente de novo em instantes."),
      }),
  });

  return { ...query, enviar, trocarTipo, remover };
}

/** Clipe da lista: ids de lançamento e de grupo, entre os da tela, que têm anexo. */
export function useLancamentosComAnexo(items: Lancamento[]): Set<string> {
  const linhas = items.filter((l) => l.tipo !== "transferencia");
  const ids = linhas.map((l) => l.id);
  const grupos = [...new Set(linhas.flatMap((l) => (l.grupo_parcela ? [l.grupo_parcela] : [])))];
  const { data } = useQuery({
    queryKey: ["lancamentos-com-anexo", ids, grupos],
    enabled: ids.length > 0,
    staleTime: 60 * 1000,
    placeholderData: (anterior) => anterior,
    queryFn: async () => {
      const { data: achados, error } = await supabase.rpc("get_lancamentos_com_anexo", {
        p_lancamentos: ids,
        p_grupos: grupos,
      });
      if (error) throw error;
      return achados ?? [];
    },
  });
  return new Set(data ?? []);
}

export const temAnexo = (com: Set<string>, l: Lancamento) =>
  com.has(l.id) || (!!l.grupo_parcela && com.has(l.grupo_parcela));
