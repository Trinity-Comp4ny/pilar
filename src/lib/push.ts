/**
 * Notificação do sistema (Web Push) no navegador: o que o aparelho suporta,
 * inscrição no serviço de push e rótulo do aparelho. Sem React; quem usa é
 * `usePushNotificacoes`. O envio é da edge function `notificacoes-push`.
 */
import { supabase } from "@/integrations/supabase/client";

export type SuportePush =
  /** Pode ativar aqui. */
  | "suportado"
  /** iPhone/iPad no Safari: só funciona com o Pilar adicionado à Tela de Início. */
  | "precisa-instalar"
  /** Navegador sem Web Push (ou contexto inseguro). */
  | "nao-suportado"
  /** Build sem VITE_VAPID_PUBLIC_KEY: o ambiente não tem push configurado. */
  | "nao-configurado";

export function chavePublicaVapid(): string {
  return (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)?.trim() ?? "";
}

function ehIOS(ua: string, maxTouchPoints: number): boolean {
  // iPadOS se apresenta como Mac; o toque denuncia.
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1);
}

function rodandoInstalado(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || window.matchMedia?.("(display-mode: standalone)").matches === true;
}

export function suportePush(): SuportePush {
  if (typeof window === "undefined") return "nao-suportado";
  if (!chavePublicaVapid()) return "nao-configurado";
  const temApi = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (ehIOS(navigator.userAgent, navigator.maxTouchPoints ?? 0) && !rodandoInstalado()) return "precisa-instalar";
  if (!temApi || !window.isSecureContext) return "nao-suportado";
  return "suportado";
}

export function permissaoAtual(): NotificationPermission {
  return typeof Notification === "undefined" ? "denied" : Notification.permission;
}

/** O app só registra o service worker em produção (main.tsx); o push precisa dele em qualquer ambiente. */
async function registroSW(): Promise<ServiceWorkerRegistration> {
  const existente = await navigator.serviceWorker.getRegistration("/");
  if (!existente) await navigator.serviceWorker.register("/sw.js");
  return navigator.serviceWorker.ready;
}

export async function inscricaoAtual(): Promise<PushSubscription | null> {
  if (suportePush() !== "suportado") return null;
  const reg = await navigator.serviceWorker.getRegistration("/");
  return reg ? reg.pushManager.getSubscription() : null;
}

function base64urlParaBytes(s: string): Uint8Array<ArrayBuffer> {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export interface DadosInscricao {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export class PermissaoNegadaError extends Error {
  constructor() {
    super("Notificações bloqueadas no navegador");
    this.name = "PermissaoNegadaError";
  }
}

/** Pede a permissão (se ainda não decidida) e inscreve este navegador. */
export async function inscrever(): Promise<DadosInscricao> {
  const permissao = await Notification.requestPermission();
  if (permissao !== "granted") throw new PermissaoNegadaError();
  const reg = await registroSW();
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: base64urlParaBytes(chavePublicaVapid()),
    }));
  return dadosDaInscricao(sub);
}

export function dadosDaInscricao(sub: PushSubscription): DadosInscricao {
  const json = sub.toJSON();
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!json.endpoint || !p256dh || !auth) throw new Error("Inscrição de push sem chaves");
  return { endpoint: json.endpoint, p256dh, auth };
}

/** "Chrome no Mac", "Safari no iPhone": para a pessoa reconhecer o aparelho na lista. */
export function rotuloAparelho(ua: string, maxTouchPoints = 0): string {
  const navegador = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\//.test(ua)
      ? "Opera"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Chrome\/|CriOS\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : "Navegador";
  const sistema = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1)
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Macintosh|Mac OS X/.test(ua)
          ? "Mac"
          : /Windows/.test(ua)
            ? "Windows"
            : /Linux/.test(ua)
              ? "Linux"
              : "";
  return sistema ? `${navegador} no ${sistema}` : navegador;
}

/**
 * Ao sair da conta, este navegador para de receber os avisos dela. Melhor
 * esforço e com teto de tempo: o logout nunca espera o serviço de push.
 */
export async function desligarPushAoSair(): Promise<void> {
  const tarefa = (async () => {
    const sub = await inscricaoAtual();
    if (!sub) return;
    await supabase.from("push_inscricoes").delete().eq("endpoint", sub.endpoint);
    await sub.unsubscribe();
  })().catch(() => undefined);
  await Promise.race([tarefa, new Promise((r) => setTimeout(r, 1500))]);
}
