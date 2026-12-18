import { limitarOuResponder } from "../_shared/db-rate-limit.ts";
import { fetchComTempo } from "../_shared/http.ts";
import { evidenciaAutodesk } from "../_shared/projeto-monitoramento.ts";
import { segment } from "./segment.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  authenticateUser,
  jsonResponse,
  optionsResponse,
  recusarAppExterno,
  safeErrorResponse,
} from "../_shared/cors.ts";
import { cifrar, decifrar, hashDoEstado, novoEstado } from "../_shared/google-drive.ts";
import { retornoSeguro } from "../_shared/google-drive-conexao.ts";
import { withSentry } from "../_shared/sentry.ts";

const api = "https://developer.api.autodesk.com";
const base = Deno.env.get("SUPABASE_URL")!;
const callback = base + "/functions/v1/autodesk";
const client = Deno.env.get("AUTODESK_CLIENT_ID");
const secret = Deno.env.get("AUTODESK_CLIENT_SECRET");
const key = Deno.env.get("AUTODESK_TOKEN_KEY");
const site = Deno.env.get("APP_URL") ?? "https://app.pilarsoft.com.br";
type Tokens = { access_token: string; refresh_token: string; expires_in: number };

async function exchange(params: Record<string, string>): Promise<Tokens> {
  const res = await fetchComTempo(api + "/authentication/v2/token", {
    method: "POST",
    headers: { Authorization: "Basic " + btoa(client + ":" + secret) },
    body: new URLSearchParams(params),
  });
  if (!res.ok) throw new Error("oauth");
  const t = await res.json();
  if (!t.access_token || !t.refresh_token || !(t.expires_in > 0)) throw new Error("token");
  return t;
}

Deno.serve(
  withSentry("autodesk", async (req) => {
    if (req.method === "OPTIONS") return optionsResponse(req);
    const svc = createClient(base, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const ready = !!(client && secret && key);
    if (req.method === "GET") {
      const params = new URL(req.url).searchParams;
      let target = new URL("/", site);
      try {
        const { data: s, error } = await svc
          .from("autodesk_estados")
          .delete()
          .eq("hash", await hashDoEstado(params.get("state") ?? ""))
          .gt("expira_em", new Date().toISOString())
          .select()
          .single();
        if (error || !s || !ready) throw new Error("estado");
        target = new URL(retornoSeguro(s.retorno), site);
        const { data: profile } = await svc.from("profiles").select("empresa_id").eq("id", s.usuario_id).single();
        if (profile?.empresa_id !== s.empresa_id || !params.get("code")) throw new Error("consentimento");
        const t = await exchange({
          grant_type: "authorization_code",
          code: params.get("code")!,
          redirect_uri: callback,
        });
        const saved = await svc.from("autodesk_conexoes").upsert({
          usuario_id: s.usuario_id,
          empresa_id: s.empresa_id,
          tokens: await cifrar(JSON.stringify(t), key!),
          monitoramento_geracao: crypto.randomUUID(),
          expira_em: new Date(Date.now() + t.expires_in * 1000).toISOString(),
        });
        if (saved.error) throw saved.error;
        target.searchParams.set("autodesk", "conectado");
      } catch {
        target.searchParams.set("autodesk", "erro");
      }
      return Response.redirect(target, 303);
    }
    if (req.method !== "POST") return safeErrorResponse(405, "Método inválido", req);
    const auth = await authenticateUser(req);
    if (auth.error) return auth.error;
    const limite = await limitarOuResponder(svc, req, {
      bucket: "autodesk",
      key: auth.user.id,
      max: 120,
      windowSeconds: 60,
    });
    if (limite) return limite;
    const denied = recusarAppExterno(req);
    if (denied) return denied;
    const { data: profile } = await auth.supabase.from("profiles").select("empresa_id").eq("id", auth.user.id).single();
    if (!profile?.empresa_id) return safeErrorResponse(403, "Escritório indisponível", req);
    const user = auth.user.id,
      empresa = profile.empresa_id;
    const own = () =>
      svc.from("autodesk_conexoes").select().eq("usuario_id", user).eq("empresa_id", empresa).maybeSingle();
    const ok = (data: unknown) => jsonResponse(data, 200, req);
    try {
      const b = await req.json();
      const { data: c, error } = await own();
      if (error) throw error;
      if (b.acao === "status") return ok({ configurado: ready, conectado: !!c });
      if (b.acao === "desconectar") {
        const pending = await svc.from("autodesk_estados").delete().eq("usuario_id", user);
        if (pending.error) throw pending.error;
        const del = await svc.from("autodesk_conexoes").delete().eq("usuario_id", user).eq("empresa_id", empresa);
        if (del.error) throw del.error;
        return ok({});
      }
      if (!ready) return safeErrorResponse(503, "Autodesk ainda não configurada neste ambiente.", req);
      if (b.acao === "iniciar") {
        const { estado, hash } = await novoEstado();
        const state = await svc.from("autodesk_estados").upsert({
          usuario_id: user,
          empresa_id: empresa,
          hash,
          retorno: retornoSeguro(b.retorno),
          expira_em: new Date(Date.now() + 600000).toISOString(),
        });
        if (state.error) throw state.error;
        const query = new URLSearchParams({
          client_id: client!,
          response_type: "code",
          redirect_uri: callback,
          scope: "data:read",
          state: estado,
        });
        return ok({ url: api + "/authentication/v2/authorize?" + query });
      }
      if (b.acao !== "listar") return safeErrorResponse(400, "Ação inválida", req);
      if (!c) return safeErrorResponse(409, "Conecte sua conta Autodesk.", req);
      let t: Tokens = JSON.parse(await decifrar(c.tokens, key!));
      if (Date.parse(c.expira_em) <= Date.now() + 30000) {
        t = await exchange({ grant_type: "refresh_token", refresh_token: t.refresh_token });
        const saved = await svc
          .from("autodesk_conexoes")
          .update({
            tokens: await cifrar(JSON.stringify(t), key!),
            expira_em: new Date(Date.now() + t.expires_in * 1000).toISOString(),
          })
          .eq("usuario_id", user)
          .eq("tokens", c.tokens)
          .select("usuario_id")
          .maybeSingle();
        if (saved.error || !saved.data) return safeErrorResponse(409, "A conexão mudou. Atualize a lista.", req);
      }
      let path = "/project/v1/hubs";
      if (b.folder) path = "/data/v1/projects/" + segment(b.project) + "/folders/" + segment(b.folder) + "/contents";
      else if (b.project) path += "/" + segment(b.hub) + "/projects/" + segment(b.project) + "/topFolders";
      else if (b.hub) path += "/" + segment(b.hub) + "/projects";
      const url = new URL(path, api);
      if (b.page) {
        const next = new URL(b.page);
        if (next.origin !== api || next.pathname !== path) return safeErrorResponse(400, "Página inválida", req);
        url.search = next.search;
      }
      const res = await fetchComTempo(url, {
        headers: { Authorization: "Bearer " + t.access_token },
        redirect: "error",
      });
      if (!res.ok)
        return safeErrorResponse(400, "Confira o acesso ao projeto na Autodesk ou reconecte sua conta.", req);
      const result = await res.json();
      const itens = result.data.map(
        (item: {
          id: string;
          type: string;
          attributes: { displayName?: string; name?: string };
          links?: { webView?: { href: string } };
        }) => {
          const link =
            item.links?.webView?.href ??
            (item.type === "projects" && /^b\.[\da-f-]+$/i.test(item.id)
              ? "https://acc.autodesk.com/docs/files/projects/" + item.id.slice(2)
              : "");
          return {
            id: item.id,
            tipo: item.type,
            nome: item.attributes.displayName || item.attributes.name || item.id,
            evidencia: evidenciaAutodesk(item),
            url: /^https:\/\/([a-z0-9-]+\.)*autodesk\.com\//i.test(link) ? link : "",
          };
        }
      );
      return ok({ itens, proxima: result.links?.next?.href ?? null });
    } catch {
      return safeErrorResponse(400, "Não foi possível concluir. Tente novamente ou reconecte sua conta Autodesk.", req);
    }
  })
);
