// Envio da pergunta em tempo real (SSE): etapas, texto aos poucos e a resposta final.
import { supabase } from "@/integrations/supabase/client";
import { env } from "@/lib/env";
import { type ChatResponse, extras } from "./chatResponse";
import type { ArquivoDaMensagem, ChatMessage, ConteudoDoArquivo, Etapa, OpcoesDeEnvio, Saldo } from "./chatTipos";

const SUPABASE_URL = env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = env.VITE_SUPABASE_PUBLISHABLE_KEY;
const AI_CHAT_URL = `${SUPABASE_URL}/functions/v1/ai-chat`;

// Sinaliza que o SSE não pôde ser usado (não deu para abrir o stream ou veio vazio):
// quem chama cai no fluxo buffered (functions.invoke).
export class StreamIndisponivel extends Error {}

/** Erro com status HTTP, para reaproveitar o mapeamento de msgErroChat (429/402/401...). */
function erroComStatus(status: number, motivo?: string, erroIa?: { error: string; tipo: string }): Error {
  return Object.assign(new Error(`HTTP ${status}`), { context: { status, motivo, ...erroIa } });
}

type SseEvento = { event: string; data: unknown };

/** Parseia um bloco de evento SSE ("event: x\ndata: {json}"). */
function parseSse(bloco: string): SseEvento | null {
  let event = "";
  const dataLinhas: string[] = [];
  for (const linha of bloco.split("\n")) {
    if (linha.startsWith("event:")) event = linha.slice(6).trim();
    else if (linha.startsWith("data:")) dataLinhas.push(linha.slice(5).trim());
  }
  if (!event) return null;
  const raw = dataLinhas.join("\n");
  try {
    return { event, data: raw ? JSON.parse(raw) : null };
  } catch {
    return null;
  }
}

/** Conteúdo dos arquivos da conversa e o que foi mandado junto desta pergunta. */
export type ArquivosDoEnvio = { arquivos?: ConteudoDoArquivo[]; anexo?: ArquivoDaMensagem };

export type SetMessages = (updater: (prev: ChatMessage[]) => ChatMessage[]) => void;

/**
 * Envia a mensagem via SSE (fetch direto na URL da function — functions.invoke não faz
 * streaming) e renderiza o texto token-a-token. Eventos: "etapa" (o que o agente está
 * fazendo), "token" (pedaço de texto),
 * "final" (payload completo com saldo) e "error". Consulta chega em texto incremental;
 * rascunho/ação chegam só no "final". Lança StreamIndisponivel quando o SSE não pôde
 * ser usado, para o chamador cair no fluxo buffered.
 */
export async function enviarStream(
  message: string,
  sessionId: string | undefined,
  signal: AbortSignal,
  cb: {
    setMessages: SetMessages;
    setSessionId: (id: string) => void;
    setSaldo: (s: Saldo) => void;
    setEtapa: (e: Etapa) => void;
    aplicarResposta: (res: ChatResponse) => void;
  },
  opcoes: OpcoesDeEnvio & ArquivosDoEnvio
): Promise<void> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const token = session?.access_token;
  if (!token) throw new StreamIndisponivel("sem sessão");

  let res: Response;
  try {
    res = await fetch(AI_CHAT_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        apikey: SUPABASE_ANON_KEY,
        Accept: "text/event-stream",
      },
      body: JSON.stringify({ message, sessionId, ...opcoes }),
      signal,
    });
  } catch (e) {
    if (signal.aborted) throw e; // cancelamento/timeout: não faz fallback buffered
    throw new StreamIndisponivel("falha ao abrir o stream");
  }

  if (!res.ok) {
    // Auth/limite: definitivo — mostra o erro (buffered daria o mesmo).
    const body = await res.json().catch(() => null);
    if ([401, 402, 403, 429].includes(res.status)) {
      throw erroComStatus(res.status, typeof body?.motivo === "string" ? body.motivo : undefined);
    }
    // Falha de IA com tipo (SPEC 110): o buffered chamaria o modelo de novo e cairia no mesmo.
    if (typeof body?.tipo === "string" && typeof body?.error === "string") {
      throw erroComStatus(res.status, undefined, { error: body.error, tipo: body.tipo });
    }
    throw new StreamIndisponivel(`status ${res.status}`);
  }
  if (!res.body) throw new StreamIndisponivel("sem corpo no stream");

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let assistantId: string | null = null;
  let recebeuToken = false;
  let finalRecebido = false;
  let erroRecebido = false;

  const appendToken = (texto: string) => {
    recebeuToken = true;
    if (!assistantId) {
      const id = novoId();
      assistantId = id;
      cb.setMessages((prev) => [...prev, { id, role: "assistant", content: texto }]);
      return;
    }
    const id = assistantId;
    cb.setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, content: m.content + texto } : m)));
  };

  const processar = (ev: SseEvento) => {
    if (ev.event === "token") {
      appendToken((ev.data as { text?: string })?.text ?? "");
      return;
    }
    if (ev.event === "etapa") {
      const { texto, agente, sessionId: daEtapa } = (ev.data ?? {}) as Partial<Etapa> & { sessionId?: string };
      // A conversa já existe no servidor: parar no meio não pode perder o vínculo com ela.
      if (daEtapa) cb.setSessionId(daEtapa);
      if (texto) cb.setEtapa({ texto, agente });
      return;
    }
    if (ev.event === "final") {
      finalRecebido = true;
      const payload = ev.data as ChatResponse;
      cb.setSessionId(payload.sessionId);
      if (payload.saldo) cb.setSaldo(payload.saldo);
      if (payload.tipo === "resposta") {
        // Texto já veio via tokens: finaliza o placeholder (conteúdo + agentes).
        if (!assistantId) {
          const id = novoId();
          assistantId = id;
          cb.setMessages((prev) => [...prev, { id, role: "assistant", content: payload.resposta, ...extras(payload) }]);
        } else {
          const id = assistantId;
          cb.setMessages((prev) =>
            prev.map((m) => (m.id === id ? { ...m, content: m.content || payload.resposta, ...extras(payload) } : m))
          );
        }
      } else {
        // Rascunho/ação: sem tokens — cria a mensagem-card.
        cb.aplicarResposta(payload);
      }
      return;
    }
    if (ev.event === "error") {
      erroRecebido = true;
      const texto = (ev.data as { error?: string })?.error || "Não consegui gerar a resposta.";
      if (assistantId) {
        const id = assistantId;
        cb.setMessages((prev) =>
          prev.map((m) => (m.id === id ? { ...m, erro: true, content: m.content || texto } : m))
        );
      } else {
        cb.setMessages((prev) => [...prev, { id: novoId(), role: "assistant", content: texto, erro: true }]);
      }
    }
  };

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let sep: number;
      while ((sep = buffer.indexOf("\n\n")) >= 0) {
        const bloco = buffer.slice(0, sep);
        buffer = buffer.slice(sep + 2);
        const ev = parseSse(bloco);
        if (ev) processar(ev);
      }
    }
  } catch (e) {
    // Erro de leitura sem nada recebido (e não foi cancelamento) → tenta buffered.
    if (!recebeuToken && !finalRecebido && !erroRecebido && !signal.aborted) {
      throw new StreamIndisponivel("stream interrompido sem dados");
    }
    throw e;
  }

  // Stream terminou sem entregar nada útil → cai no buffered.
  if (!finalRecebido && !erroRecebido && !recebeuToken) {
    throw new StreamIndisponivel("stream vazio");
  }
}

export function novoId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `m_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}
