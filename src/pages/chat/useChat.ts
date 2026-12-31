import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { msgErroChat, extrairMensagemErroIa, extrairMotivoBloqueioTokens } from "./erros";
import { convidarPortal } from "./acoesDiretas";
import { aplicarAtualizacao } from "./atualizacoes";
import { type ChatResponse, extras } from "./chatResponse";
import { reportInvokeError } from "@/lib/monitoring";
import { softDelete, softDeleteGrupo } from "@/lib/softDelete";
import { getSafeErrorMessage } from "@/lib/safeError";
import { STORAGE_KEYS } from "@/constants";
import { apagarUltimoTurno, carregarConversa, gravarTurno } from "./conversas";
import { ArquivoIlegivel, conteudosDaConversa } from "./conteudo";
import { type ArquivosDoEnvio, enviarStream, novoId, type SetMessages, StreamIndisponivel } from "./stream";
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
  type ArquivoDaMensagem,
  type PedidoLocal,
  type RespostaLocal,
  type Saldo,
  ehLocal,
} from "./chatTipos";

export type * from "./chatTipos";

const STORAGE_KEY = STORAGE_KEYS.CHAT_SNAPSHOT;
/** Corta o loading se a edge function travar (evita spinner infinito). */
const SEND_TIMEOUT_MS = 45_000;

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
    async (raw: string, opcoes: OpcoesDeEnvio, repetindo: boolean, anexo?: ArquivoDaMensagem) => {
      const message = raw.trim();
      if (!message || loading) return;

      const conversa = conversaRef.current;
      const vivo = () => conversaRef.current === conversa;
      // Daqui em diante só escreve na tela enquanto a conversa for a mesma.
      const mudar: SetMessages = (f) => vivo() && setMessages(f);
      const vincular = (id: string) => vivo() && setSessionId(id);

      if (!repetindo)
        setMessages((prev) => [
          ...prev,
          { id: novoId(), role: "user", content: message, ...(anexo && { arquivo: anexo }) },
        ]);
      // Sem o texto: só o fato e o contexto (o conteúdo pode ter dado de cliente).
      analytics.track("ia_mensagem_enviada", { com_projeto: Boolean(opcoes.projetoId) });
      setLoading(true);
      setEtapa(null);

      const controller = new AbortController();
      abortRef.current = controller;
      canceladoRef.current = false;
      let porTimeout = false;
      let timeoutId: number | undefined;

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

      let envio: OpcoesDeEnvio & ArquivosDoEnvio = opcoes;
      try {
        const daConversa = messages.flatMap((m) => m.arquivo ?? []);
        if (anexo && !repetindo) daConversa.push(anexo);
        if (daConversa.length > 0) {
          const arquivos = await conteudosDaConversa(daConversa, anexo, controller.signal, (texto) => {
            if (vivo()) setEtapa({ texto });
          });
          envio = { ...opcoes, arquivos, ...(anexo && { anexo }) };
        }
        // O relógio é da resposta: a leitura do arquivo tem o tempo dela.
        timeoutId = window.setTimeout(() => {
          porTimeout = true;
          controller.abort();
        }, SEND_TIMEOUT_MS);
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
          envio
        );
      } catch (e) {
        if (e instanceof ArquivoIlegivel) {
          mudar((prev) => [...prev, { id: novoId(), role: "assistant", content: e.message, erro: true }]);
          return;
        }
        // SSE indisponível → cai no fluxo buffered atual (functions.invoke, sem streaming).
        if (e instanceof StreamIndisponivel && !canceladoRef.current) {
          try {
            const { data, error } = await supabase.functions.invoke("ai-chat", {
              body: { message, sessionId, ...envio },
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
    [loading, messages, sessionId, queryClient]
  );

  /**
   * Turno resolvido na própria tela (arquivo lido): mostra o pedido, conta as etapas e grava a troca
   * para o histórico e para o agente, que lê a conversa na próxima pergunta.
   */
  const turnoLocal = useCallback(
    async (pedido: PedidoLocal, resolver: (contar: (e: Etapa) => void) => Promise<RespostaLocal>) => {
      if (loading) return;
      const conversa = conversaRef.current;
      const vivo = () => conversaRef.current === conversa;
      const controller = new AbortController();
      abortRef.current = controller;
      setMessages((prev) => [...prev, { ...pedido, id: novoId(), role: "user" }]);
      setLoading(true);
      setEtapa(null);
      const parou = new Promise<RespostaLocal>((ok) =>
        controller.signal.addEventListener("abort", () => ok({ content: "Leitura interrompida." }))
      );
      const lida = resolver((e) => vivo() && !controller.signal.aborted && setEtapa(e));
      const resposta = await Promise.race([lida, parou]).catch((e): RespostaLocal => ({
        content: getSafeErrorMessage(e, "Não deu para ler esse arquivo."),
        erro: true,
      }));
      if (!vivo()) return;
      const id = novoId();
      setMessages((prev) => [...prev, { ...resposta, id, role: "assistant" }]);
      abortRef.current = null;
      setLoading(false);
      setEtapa(null);
      try {
        const gravado = await gravarTurno(sessionId, pedido, resposta);
        if (vivo()) {
          setSessionId(gravado.sessionId);
          patchMensagem(id, () => ({ mensagemId: gravado.mensagemId }));
        }
        void queryClient.invalidateQueries({ queryKey: CONVERSAS_KEY });
      } catch (e) {
        // Sem histórico, a troca continua na tela.
        reportInvokeError(e, "chat-gravar-turno");
      }
    },
    [loading, patchMensagem, queryClient, sessionId]
  );

  /** Resposta que nasce na tela, sem pergunta nova (a ficha preenchida com o arquivo). */
  const responderLocal = useCallback((resposta: RespostaLocal) => {
    setMessages((prev) => [...prev, { ...resposta, id: novoId(), role: "assistant" }]);
  }, []);

  /** `anexo` é o arquivo mandado junto: o agente recebe o conteúdo dele com a pergunta. */
  const send = useCallback(
    (raw: string, opcoes: OpcoesDeEnvio = {}, anexo?: ArquivoDaMensagem) => enviar(raw, opcoes, false, anexo),
    [enviar]
  );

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
      await enviar(messages[ultima].content, opcoes, true, messages[ultima].arquivo);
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

  /**
   * O registro nasceu pelo formulário do app (já está salvo). Aqui só se anota isso no pedido do
   * agente, para o histórico não reabrir o rascunho. Falhou a anotação: o registro continua valendo.
   */
  const registrarCriado = useCallback(
    async (runId: string, entidade: Entidade, campos: DraftCampos, entityId: string, grupo?: string) => {
      const salvo = { ...campos, pelo_formulario: true, em_grupo: !!grupo };
      const alvo = grupo ?? entityId;
      patchDraft(runId, { status: "criado", campos: salvo, entityId: alvo });
      if (ehLocal(runId)) return;
      const { data: auth } = await supabase.auth.getUser();
      const { error } = await supabase
        .from("agent_runs")
        .update({
          status: "executed",
          result: salvo,
          entity_type: grupo ? `grupo_${entidade}` : entidade,
          entity_id: alvo,
          reviewed_by: auth.user?.id ?? null,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", runId);
      if (error) reportInvokeError(error, "chat-registrar-criado");
    },
    [patchDraft]
  );

  const cancelarDraft = useCallback(
    async (runId: string) => {
      if (!ehLocal(runId)) await supabase.from("agent_runs").update({ status: "rejected" }).eq("id", runId);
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
      if (!ehLocal(runId)) await supabase.from("agent_runs").update({ status: "rejected" }).eq("id", runId);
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
    turnoLocal,
    responderLocal,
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
    registrarCriado,
    cancelarDraft,
    desfazer,
    desfazerFolha,
    executarAcao,
    cancelarAcao,
  };
}
