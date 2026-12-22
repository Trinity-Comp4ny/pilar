import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { withSentry } from "../_shared/sentry.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

import { jsonResponse, optionsResponse, safeErrorResponse } from "../_shared/cors.ts";
import { createLogger } from "../_shared/logger.ts";
import { getClientKey, limitarOuResponder } from "../_shared/db-rate-limit.ts";
import { conferirComprovante, lerEntrada } from "./entrada.ts";

const log = createLogger("portal-informar-pagamento");
const BUCKET = "comprovantes-pagamento";

/**
 * O cliente do portal informa que pagou uma parcela e manda o comprovante (SPEC 203).
 *
 * Entrada (multipart): session_token, receita_id, data_pagamento, observacao?, file. O cliente do
 * portal não é usuário do Supabase: a autorização é o token da sessão. Não dá baixa: quem confirma
 * o recebimento é o escritório. Path: {empresa_id}/{receita_id}/{uuid}.{ext}
 */
serve(
  withSentry("portal-informar-pagamento", async (req) => {
    if (req.method === "OPTIONS") return optionsResponse(req);
    if (req.method !== "POST") return safeErrorResponse(405, "Method not allowed", req);

    const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");

    try {
      // Antes de ler o corpo: o arquivo só entra na memória de quem está dentro do limite.
      const limite = await limitarOuResponder(admin, req, {
        bucket: "portal_informar_pagamento",
        key: getClientKey(req),
        max: 20,
        windowSeconds: 3600,
      });
      if (limite) return limite;

      const form = await req.formData().catch(() => null);
      const entrada = lerEntrada(form);
      if (!entrada.ok) return safeErrorResponse(400, entrada.error, req);
      const { session_token, receita_id, data_pagamento, observacao } = entrada.data;

      const arquivo = form?.get("file");
      if (!(arquivo instanceof File)) return safeErrorResponse(400, "Anexe o comprovante", req);

      // Não rotaciona o token: rotacionar aqui derrubaria a sessão do cliente.
      const { data: sessao, error: erroSessao } = await admin.rpc("portal_verify_session_readonly", {
        p_token: session_token,
      });
      const empresaId = (sessao as { empresa_id?: string } | null)?.empresa_id;
      if (erroSessao || !empresaId) return safeErrorResponse(401, "Sessão expirada. Entre de novo no portal.", req);

      const bytes = new Uint8Array(await arquivo.arrayBuffer());
      const comprovante = conferirComprovante(arquivo, bytes);
      if (!comprovante.ok) return safeErrorResponse(comprovante.status, comprovante.error, req);

      const path = `${empresaId}/${receita_id}/${crypto.randomUUID()}.${comprovante.extensao}`;
      const { error: erroUpload } = await admin.storage
        .from(BUCKET)
        .upload(path, bytes, { contentType: arquivo.type, upsert: false });
      if (erroUpload) {
        log.error("upload falhou", erroUpload, { receita_id });
        return safeErrorResponse(500, "Não foi possível guardar o comprovante", req);
      }

      // A RPC confere de novo a sessão e se a parcela é deste cliente e está em aberto.
      const { error } = await admin.rpc("portal_registrar_pagamento_informado", {
        p_token: session_token,
        p_receita: receita_id,
        p_data_pagamento: data_pagamento,
        p_observacao: observacao ?? null,
        p_comprovante_path: path,
        p_comprovante_nome: comprovante.nome,
      });
      if (error) {
        // Sem registro, o arquivo ficaria órfão no storage.
        await admin.storage.from(BUCKET).remove([path]);
        // P0001 é RAISE EXCEPTION nosso, escrito para o cliente ler.
        if (error.code === "P0001") return safeErrorResponse(409, error.message, req);
        log.error("registro falhou", error, { receita_id });
        return safeErrorResponse(500, "Não foi possível enviar o comprovante", req);
      }

      return jsonResponse({ success: true }, 200, req);
    } catch (error: unknown) {
      log.error("erro inesperado", error);
      return safeErrorResponse(500, "Não foi possível enviar o comprovante", req);
    }
  })
);
