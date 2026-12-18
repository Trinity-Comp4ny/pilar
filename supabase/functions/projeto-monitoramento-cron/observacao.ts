import { fetchComTempo } from "../_shared/http.ts";
import { evidenciaAutodesk, evidenciaDrive, type EvidenciaArquivo } from "../_shared/projeto-monitoramento.ts";
import { segment } from "../autodesk/segment.ts";

type Fonte = "drive" | "autodesk";
type Hash = { id: string; fingerprint: string };
export type Resultado = { estado: "ok"; snapshot: Hash[] } | { estado: "erro" | "incompleto" | "limite" };
type Fetch = typeof fetch;
const MAX_PAGINAS = 5;
const MAX_ITENS = 1000;
const GOOGLE = "https://www.googleapis.com";
const AUTODESK = "https://developer.api.autodesk.com";

async function hash(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

// Somente filhos diretos do vínculo; sem arquivos binários, URLs de download ou atalhos.
// Toda página precisa pertencer ao endpoint inicial. Não guardar uma leitura parcial.
export async function observar(
  fonte: Fonte,
  token: string,
  pasta: string,
  projeto: string | null,
  salt: string,
  f: Fetch = fetch
): Promise<Resultado> {
  try {
    const url =
      fonte === "drive"
        ? new URL("/drive/v3/files", GOOGLE)
        : new URL("/data/v1/projects/" + segment(projeto) + "/folders/" + segment(pasta) + "/contents", AUTODESK);
    if (fonte === "drive") {
      if (!/^[a-zA-Z0-9_-]{1,1024}$/.test(pasta)) return { estado: "erro" };
      url.search = new URLSearchParams({
        q: "'" + pasta + "' in parents and trashed = false",
        fields: "nextPageToken,incompleteSearch,files(id,name,mimeType,version,modifiedTime)",
        pageSize: "200",
        supportsAllDrives: "true",
        includeItemsFromAllDrives: "true",
      }).toString();
    } else {
      url.searchParams.set("page[limit]", "200");
    }
    const original = new URL(url);
    const vistos = new Set<string>();
    const itens = new Map<string, EvidenciaArquivo>();
    let total = 0;
    for (let i = 0; i < MAX_PAGINAS; i++) {
      if (vistos.has(url.href)) return { estado: "incompleto" };
      vistos.add(url.href);
      const res = await fetchComTempo(
        url,
        { headers: { Authorization: "Bearer " + token }, redirect: "error" },
        8000,
        f
      );
      if (!res.ok) return { estado: "erro" };
      const json = await res.json();
      const lista = fonte === "drive" ? json?.files : json?.data;
      if (!Array.isArray(lista) || json?.incompleteSearch === true) return { estado: "incompleto" };
      total += lista.length;
      if (total > MAX_ITENS) return { estado: "limite" };
      for (const item of lista) {
        const a = fonte === "drive" ? evidenciaDrive(item) : evidenciaAutodesk(item);
        if (!a) {
          const ignoravel =
            fonte === "drive"
              ? ["application/vnd.google-apps.folder", "application/vnd.google-apps.shortcut"].includes(item?.mimeType)
              : item?.type === "folders";
          if (!ignoravel) return { estado: "incompleto" };
          continue;
        }
        if (itens.has(a.id) || (!a.versao && !a.modificado_em)) return { estado: "incompleto" };
        itens.set(a.id, a);
      }
      const next = fonte === "drive" ? json.nextPageToken : json.links?.next?.href;
      if (!next) {
        const snapshot = await Promise.all(
          [...itens.values()].map(async (a) => ({
            id: await hash(JSON.stringify([salt, a.id])),
            fingerprint: await hash(JSON.stringify([salt, a.nome, a.versao, a.modificado_em])),
          }))
        );
        return { estado: "ok", snapshot };
      }
      if (typeof next !== "string" || next.length > 4096) return { estado: "incompleto" };
      if (fonte === "drive") {
        url.search = original.search;
        url.searchParams.set("pageToken", next);
      } else {
        const parsed = new URL(next);
        if (
          parsed.origin !== original.origin ||
          parsed.pathname !== original.pathname ||
          parsed.username ||
          parsed.password
        )
          return { estado: "incompleto" };
        url.search = parsed.search;
      }
    }
    return { estado: "limite" };
  } catch {
    return { estado: "erro" };
  }
}
