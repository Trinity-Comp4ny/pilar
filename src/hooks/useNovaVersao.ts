import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { monitoring } from "@/lib/monitoring";
import { supabase } from "@/integrations/supabase/client";
import { contagemNovidades, lerNovidades, releaseDoSha } from "@/lib/novidades";

/**
 * Avisa quem está com a aba aberta que saiu deploy novo.
 *
 * Existe por causa de um incidente real: depois do hardening de escrita
 * financeira, uma conta ficou dias batendo 403 porque o navegador seguia
 * rodando o bundle de duas semanas antes, que lia colunas cujo acesso a
 * migration revogou. O erro era invisível para quem não abre o Sentry, e a
 * pessoa não tinha como saber que bastava recarregar.
 *
 * O build escreve o SHA do deploy em /version.json (ver vite.config.ts) e o
 * bundle carrega o seu próprio em __SENTRY_RELEASE__. Divergência entre os dois
 * significa que o servidor já está servindo outra versão.
 *
 * Nunca recarrega sozinho: quem está no meio de um formulário perderia o que
 * digitou. Só oferece o botão.
 *
 * Quando a release do SHA novo já foi publicada (SPEC 152), o aviso diz quantas
 * novidades vieram; o que mudou aparece depois do recarregar (modal "O que mudou"
 * ou ponto em Novidades). Sem sessão ou sem release publicada, fica o texto genérico.
 */

const INTERVALO_MS = 15 * 60 * 1000;

// O SPA reescreve tudo que não é arquivo para o index.html, então um
// /version.json ausente ou capturado pelo rewrite responde HTML com 200. Sem
// esta checagem o aviso de versão nova morre calado, e ninguém descobre: por
// isso o caso é reportado (uma vez por sessão, pra não virar ruído).
let avisouQueNaoEhJson = false;

async function releaseDoServidor(): Promise<string | null> {
  try {
    // no-store: sem isto o próprio arquivo de versão vem do cache e o aviso
    // nunca aparece.
    const res = await fetch(`/version.json?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) return null;

    if (!res.headers.get("content-type")?.includes("json")) {
      if (!avisouQueNaoEhJson) {
        avisouQueNaoEhJson = true;
        monitoring.captureMessage("version.json não está sendo servido como JSON", "warning", {
          contentType: res.headers.get("content-type") ?? "(ausente)",
          status: res.status,
        });
      }
      return null;
    }

    const body: unknown = await res.json();
    const release = (body as { release?: unknown })?.release;
    return typeof release === "string" && release ? release : null;
  } catch {
    // Offline ou deploy em andamento: tenta de novo na próxima checagem.
    return null;
  }
}

/** Quantos itens a release publicada deste SHA tem, ou null (sem sessão, sem release, erro). */
async function itensDaRelease(sha: string): Promise<number | null> {
  try {
    // O aviso também roda nas telas sem login e no Portal (sessão por token, não do
    // Supabase). A RPC é só para autenticado: sem sessão ela responde 401 (PILAR-7T).
    const { data: auth } = await supabase.auth.getSession();
    if (!auth.session) return null;
    const { data, error } = await supabase.rpc("novidades_publicadas");
    if (error) return null;
    const release = releaseDoSha(lerNovidades(data).releases, sha);
    return release && release.itens.length > 0 ? release.itens.length : null;
  } catch {
    return null;
  }
}

export function useNovaVersao(): void {
  const avisado = useRef(false);

  useEffect(() => {
    // "dev" é o valor fora da Vercel: em desenvolvimento não há deploy pra comparar.
    const releaseLocal = __SENTRY_RELEASE__;
    if (!releaseLocal || releaseLocal === "dev") return;

    let cancelado = false;

    const checar = async () => {
      if (cancelado || avisado.current || document.visibilityState !== "visible") return;
      const remoto = await releaseDoServidor();
      if (cancelado || !remoto || remoto === releaseLocal) return;

      avisado.current = true;
      const itens = await itensDaRelease(remoto);
      if (cancelado) return;
      // Com novidades publicadas, o botão principal leva direto para /novidades: o carregamento
      // completo já traz o bundle novo, então a página abre na versão certa.
      toast.info(itens ? `Nova versão com ${contagemNovidades(itens)}` : "Nova versão disponível", {
        description: itens
          ? "Veja o que mudou na Pilar ou só recarregue."
          : "Recarregue para usar a versão mais recente da Pilar.",
        duration: Infinity,
        action: itens
          ? { label: "Ver novidades", onClick: () => window.location.assign("/novidades") }
          : { label: "Recarregar", onClick: () => window.location.reload() },
        cancel: itens ? { label: "Recarregar", onClick: () => window.location.reload() } : undefined,
      });
    };

    // Voltar pra aba é o momento mais provável de estar desatualizado.
    document.addEventListener("visibilitychange", checar);
    const timer = window.setInterval(checar, INTERVALO_MS);
    void checar();

    return () => {
      cancelado = true;
      document.removeEventListener("visibilitychange", checar);
      window.clearInterval(timer);
    };
  }, []);
}
