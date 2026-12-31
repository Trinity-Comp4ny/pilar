import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { msgErroChat, extrairMensagemErroIa, extrairMotivoBloqueioTokens } from "./erros";
import { env } from "@/lib/env";
import { convidarPortal } from "./acoesDiretas";
import { aplicarAtualizacao } from "./atualizacoes";
import { type ChatResponse, extras } from "./chatResponse";
import { reportInvokeError } from "@/lib/monitoring";
import { softDelete, softDeleteGrupo } from "@/lib/softDelete";
import { STORAGE_KEYS } from "@/constants";
import { apagarUltimoTurno, carregarConversa } from "./conversas";
import { CONVERSAS_KEY } from "./useConversas";
import { analytics } from "@/lib/analytics";
import {
  RPC_BY_ENTIDADE,
  TABELA_BY_ENTIDADE,
  type Etapa,
  type OpcoesDeEnvio,
  type Entidade,
  type Acao,
  type DraftCampos,
  type Draft,
  type ChatMessage,
  type Saldo,
} from "./chatTipos";

export type * from "./chatTipos";

const STORAGE_KEY = STORAGE_KEYS.CHAT_SNAPSHOT;
/** Corta o loading se a edge function travar (evita spinner infinito). */
const SEND_TIMEOUT_MS = 45_000;

const SUPABASE_URL = env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = env.VITE_SUPABASE_PUBLISHABLE_KEY;
const AI_CHAT_URL = `${SUPABASE_URL}/functions/v1/ai-chat`;

// Sinaliza que o SSE não pôde ser usado (não deu para abrir o stream ou veio vazio):
// quem chama cai no fluxo buffered (functions.invoke).
class StreamIndisponivel extends Error {}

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

type SetMessages = (updater: (prev: ChatMessage[]) => ChatMessage[]) => void;

/**
 * Envia a mensagem via SSE (fetch direto na URL da function — functions.invoke não faz
 * streaming) e renderiza o texto token-a-token. Eventos: "etapa" (o que o agente está
 * fazendo), "token" (pedaço de texto),
 * "final" (payload completo com saldo) e "error". Consulta chega em texto incremental;
 * rascunho/ação chegam só no "final". Lança StreamIndisponivel quando o SSE não pôde
 * ser usado, para o chamador cair no fluxo buffered.
 */
async function enviarStream(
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
  opcoes: OpcoesDeEnvio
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

function novoId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `m_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

type ChatSnapshot = { sessionId?: string; messages: ChatMessage[] };

/** Lê a conversa persistida. Tolera localStorage indisponível/corrompido começando vazio. */
function carregarSnapshot(): ChatSnapshot {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const s = JSON.parse(raw) as ChatSnapshot;
      if (Array.isArray(s.messages)) return { sessionId: s.sessionId, messages: s.messages };
    }
  } catch {
    // modo privado / quota estourada / JSON inválido: começa do zero
  }
  return { messages: [] };
}

/**
 * Estado e envio do chat conversacional (edge function ai-chat).
 * Consulta (read-only) responde em texto; ação (criar lead) devolve um rascunho
 * que vira um card de confirmação editável — nada é gravado sem o humano aprovar.
 */
export function useChat() {
  const queryClient = useQueryClient();
  const [messages, setMessages] = useState<ChatMessage[]>(() => carregarSnapshot().messages);
  const [sessionId, setSessionId] = useState<string | undefined>(() => carregarSnapshot().sessionId);
  const [loading, setLoading] = useState(false);
  // Saldo real de créditos de IA do mês (teto - usado), atualizado a cada resposta da edge.
  const [saldo, setSaldo] = useState<Saldo | null>(null);
  const [etapa, setEtapa] = useState<Etapa | null>(null);
  const [abrindo, setAbrindo] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  // Muda ao trocar de conversa: o que chegar de uma geração antiga é ignorado.
  const conversaRef = useRef(0);
  const canceladoRef = useRef(false);

  // Persiste a conversa por sessão para sobreviver a refresh (inclui os atalhos de "Desfazer").
  useEffect(() => {
    try {
      if (messages.length === 0) localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, JSON.stringify({ sessionId, messages }));
    } catch {
      // sem persistência disponível: segue só em memória
    }
  }, [messages, sessionId]);

  const patchDraft = useCallback((runId: string, patch: Partial<Draft>) => {
    setMessages((prev) => prev.map((m) => (m.draft?.runId === runId ? { ...m, draft: { ...m.draft, ...patch } } : m)));
  }, []);

  const patchAcao = useCallback((runId: string, patch: Partial<Acao>) => {
    setMessages((prev) => prev.map((m) => (m.acao?.runId === runId ? { ...m, acao: { ...m.acao, ...patch } } : m)));
  }, []);

  const patchMensagem = useCallback((id: string, patch: (m: ChatMessage) => Partial<ChatMessage>) => {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch(m) } : m)));
  }, []);

  const enviar = useCallback(
    async (raw: string, opcoes: OpcoesDeEnvio, repetindo: boolean) => {
      const message = raw.trim();
      if (!message || loading) return;

      const conversa = conversaRef.current;
      const vivo = () => conversaRef.current === conversa;
      // Daqui em diante só escreve na tela enquanto a conversa for a mesma.
      const mudar: SetMessages = (f) => vivo() && setMessages(f);
      const vincular = (id: string) => vivo() && setSessionId(id);

      if (!repetindo) setMessages((prev) => [...prev, { id: novoId(), role: "user", content: message }]);
      // Sem o texto: só o fato e o contexto (o conteúdo pode ter dado de cliente).
      analytics.track("ia_mensagem_enviada", { com_projeto: Boolean(opcoes.projetoId) });
      setLoading(true);
      setEtapa(null);

      const controller = new AbortController();
      abortRef.current = controller;
      canceladoRef.current = false;
      let porTimeout = false;
      const timeoutId = window.setTimeout(() => {
        porTimeout = true;
        controller.abort();
      }, SEND_TIMEOUT_MS);

      // Cria a mensagem-resposta a partir de um payload final (draft/ação/consulta buffered).
      const aplicarResposta = (res: ChatResponse) => {
        vincular(res.sessionId);
        if (res.saldo) setSaldo(res.saldo);
        if (res.tipo === "draft") {
          mudar((prev) => [
            ...prev,
            {
              id: novoId(),
              role: "assistant",
              content: "",
              agentes: res.agentes,
              draft: {
                runId: res.runId,
                entidade: res.entidade,
                campos: res.campos,
                custoCreditos: res.custoCreditos,
                status: "pendente",
              },
            },
          ]);
        } else if (res.tipo === "cadastro") {
          mudar((prev) => [
            ...prev,
            { id: novoId(), role: "assistant", content: "", agentes: res.agentes, cadastroRunId: res.runId },
          ]);
        } else if (res.tipo === "acao") {
          mudar((prev) => [
            ...prev,
            {
              id: novoId(),
              role: "assistant",
              content: "",
              agentes: res.agentes,
              acao: { operacao: res.operacao, runId: res.runId, custoCreditos: res.custoCreditos, status: "pendente" },
            },
          ]);
        } else {
          mudar((prev) => [...prev, { id: novoId(), role: "assistant", content: res.resposta, ...extras(res) }]);
        }
      };

      const tratarErro = async (err: unknown) => {
        if (!vivo()) return;
        // Parada manual (botão "Parar"): encerra sem card de erro alarmante.
        if (canceladoRef.current && !porTimeout) {
          mudar((prev) => [...prev, { id: novoId(), role: "assistant", content: "Geração interrompida." }]);
          return;
        }
        reportInvokeError(err, "ai-chat", { porTimeout });
        const motivoBloqueio = await extrairMotivoBloqueioTokens(err);
        const mensagemIa = await extrairMensagemErroIa(err);
        mudar((prev) => [
          ...prev,
          {
            id: novoId(),
            role: "assistant",
            content: msgErroChat(err, porTimeout, motivoBloqueio, mensagemIa),
            erro: true,
          },
        ]);
      };

      try {
        await enviarStream(
          message,
          sessionId,
          controller.signal,
          {
            setMessages: mudar,
            setSessionId: vincular,
            setSaldo,
            setEtapa: (e) => vivo() && setEtapa(e),
            aplicarResposta,
          },
          opcoes
        );
      } catch (e) {
        // SSE indisponível → cai no fluxo buffered atual (functions.invoke, sem streaming).
        if (e instanceof StreamIndisponivel && !canceladoRef.current) {
          try {
            const { data, error } = await supabase.functions.invoke("ai-chat", {
              body: { message, sessionId, ...opcoes },
              signal: controller.signal,
            });
            if (error) throw error;
            aplicarResposta(data as ChatResponse);
          } catch (e2) {
            await tratarErro(e2);
          }
        } else {
          await tratarErro(e);
        }
      } finally {
        clearTimeout(timeoutId);
        if (vivo()) {
          abortRef.current = null;
          setLoading(false);
          setEtapa(null);
        }
        // Conversa nova entra na lista; a antiga sobe para o topo.
        void queryClient.invalidateQueries({ queryKey: CONVERSAS_KEY });
      }
    },
    [loading, sessionId, queryClient]
  );

  const send = useCallback((raw: string, opcoes: OpcoesDeEnvio = {}) => enviar(raw, opcoes, false), [enviar]);

  /** Troca a última resposta por outra, sem repetir a pergunta na conversa. */
  const responderDeNovo = useCallback(
    async (opcoes: OpcoesDeEnvio = {}) => {
      const ultima = messages.map((m) => m.role).lastIndexOf("user");
      if (ultima < 0 || loading) return;
      setMessages((prev) => prev.slice(0, ultima + 1));
      if (sessionId) {
        // Falhou: a conversa só fica com a resposta antiga a mais no histórico.
        await apagarUltimoTurno(sessionId).catch((e) => reportInvokeError(e, "chat-responder-de-novo"));
      }
      await enviar(messages[ultima].content, opcoes, true);
    },
    [enviar, loading, messages, sessionId]
  );

  /** Aborta a geração em curso (liga no botão "Parar"). */
  const stop = useCallback(() => {
    if (abortRef.current) {
      canceladoRef.current = true;
      abortRef.current.abort();
    }
  }, []);

  /**
   * Persiste as edições no run e materializa a entidade via RPC (gate server-side).
   * `onAfterCreate` roda depois do RPC (ex.: gravar disciplinas do projeto) e ANTES de
   * marcar o rascunho como criado — se lançar, o rascunho não vira "criado".
   */
  const confirmarDraft = useCallback(
    async (
      runId: string,
      entidade: Entidade,
      campos: DraftCampos,
      onAfterCreate?: (entityId: string) => Promise<void>
    ) => {
      const { error: upErr } = await supabase.from("agent_runs").update({ result: campos }).eq("id", runId);
      if (upErr) throw upErr;

      const rpcName = RPC_BY_ENTIDADE[entidade] as Parameters<typeof supabase.rpc>[0];
      const { data, error } = await supabase.rpc(rpcName, { p_run_id: runId });
      if (error) throw error;

      // Cada RPC devolve `<entidade>_id`; lançamento parcelado devolve `grupo_id`.
      const res = data as Record<string, string | undefined> | null;
      const entityId = res?.grupo_id ?? res?.[`${entidade}_id`];
      if (entityId && onAfterCreate) await onAfterCreate(entityId);
      patchDraft(runId, { status: "criado", campos, entityId });
      return entityId;
    },
    [patchDraft]
  );

  const cancelarDraft = useCallback(
    async (runId: string) => {
      await supabase.from("agent_runs").update({ status: "rejected" }).eq("id", runId);
      patchDraft(runId, { status: "cancelado" });
    },
    [patchDraft]
  );

  /**
   * Desfaz uma entidade recém-criada: soft-delete + marca o run como rejeitado.
   * `porGrupo` (parcelado): apaga todas as parcelas do grupo (entityId = grupo_parcela).
   */
  const desfazer = useCallback(
    async (runId: string, entidade: Entidade, entityId: string, porGrupo = false) => {
      // O helper decide entre RPC e UPDATE direto: as tabelas cuja policy de
      // SELECT esconde deletado precisam da RPC, o resto não (ver softDelete.ts).
      const table = TABELA_BY_ENTIDADE[entidade];
      // projeto_disciplinas não tem deleted_at: exclui a linha, como a tela do projeto.
      const error =
        entidade === "disciplina"
          ? (await supabase.from("projeto_disciplinas").delete().eq("id", entityId)).error
          : porGrupo
            ? await softDeleteGrupo(table, entityId)
            : await softDelete(table, entityId);
      if (error) throw error;
      await supabase.from("agent_runs").update({ status: "rejected" }).eq("id", runId);
      patchDraft(runId, { status: "cancelado", desfeito: true });
    },
    [patchDraft]
  );

  /**
   * Desfaz um fechamento de folha apagando EXATAMENTE as linhas criadas por esta run
   * (ids gravados pelo RPC em result.linhas_ids) — sem tocar em linhas pré-existentes do mês.
   * Fallback (runs antigas sem linhas_ids): remove as pendentes do mês.
   */
  const desfazerFolha = useCallback(
    async (runId: string, mes: number, ano: number) => {
      const { data: run } = await supabase.from("agent_runs").select("result").eq("id", runId).single();
      const ids = (run?.result as { linhas_ids?: string[] } | null)?.linhas_ids;
      if (ids && ids.length > 0) {
        const { error } = await supabase.from("folha_pagamento").delete().in("id", ids);
        if (error) throw error;
      } else {
        const { data: empresaId } = await supabase.rpc("get_user_empresa_id");
        const { error } = await supabase
          .from("folha_pagamento")
          .delete()
          .eq("empresa_id", empresaId ?? "")
          .eq("mes", mes)
          .eq("ano", ano)
          .eq("status", "pendente");
        if (error) throw error;
      }
      await supabase.from("agent_runs").update({ status: "rejected" }).eq("id", runId);
      patchDraft(runId, { status: "cancelado", desfeito: true });
    },
    [patchDraft]
  );

  /**
   * Executa uma ação sobre entidade existente. `payload` traz o alvo escolhido no card.
   * Convite e conclusão de disciplina vão direto (acoesDiretas); o resto, pelo dispatcher gated.
   */
  const executarAcao = useCallback(
    async (runId: string, operacao: string, payload: Record<string, unknown>) => {
      if (operacao === "convidar_portal") {
        await convidarPortal(runId, payload);
      } else if (operacao === "atualizar") {
        await aplicarAtualizacao(runId, payload, queryClient);
      } else {
        const { error: upErr } = await supabase
          .from("agent_runs")
          .update({ result: { acao: operacao, ...payload } })
          .eq("id", runId);
        if (upErr) throw upErr;
        const { error } = await supabase.rpc("executar_acao_agente", { p_run_id: runId });
        if (error) throw error;
      }
      patchAcao(runId, { status: "feito" });
    },
    [patchAcao, queryClient]
  );

  const cancelarAcao = useCallback(
    async (runId: string) => {
      await supabase.from("agent_runs").update({ status: "rejected" }).eq("id", runId);
      patchAcao(runId, { status: "cancelado" });
    },
    [patchAcao]
  );

  /** Larga a geração em curso (se houver) e deixa a tela pronta para outra conversa. */
  const largar = useCallback(() => {
    conversaRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(false);
    setEtapa(null);
    setAbrindo(false);
  }, []);

  const reset = useCallback(() => {
    largar();
    setMessages([]);
    setSessionId(undefined);
  }, [largar]);

  /** Abre uma conversa do histórico. Lança quando não consegue ler, e a atual fica como estava. */
  const abrirConversa = useCallback(
    async (id: string) => {
      if (id === sessionId) return;
      largar();
      const conversa = conversaRef.current;
      setAbrindo(true);
      try {
        const lidas = await carregarConversa(id);
        if (conversaRef.current !== conversa) return;
        setSessionId(id);
        setMessages(lidas);
      } finally {
        if (conversaRef.current === conversa) setAbrindo(false);
      }
    },
    [largar, sessionId]
  );

  return {
    messages,
    sessionId,
    send,
    responderDeNovo,
    stop,
    loading,
    etapa,
    abrindo,
    abrirConversa,
    reset,
    saldo,
    patchMensagem,
    confirmarDraft,
    cancelarDraft,
    desfazer,
    desfazerFolha,
    executarAcao,
    cancelarAcao,
  };
}
