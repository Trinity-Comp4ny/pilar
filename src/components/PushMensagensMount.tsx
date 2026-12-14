import { usePushMensagensSW } from "@/hooks/usePushNotificacoes";

/** Escuta o service worker (clique na notificação do sistema, troca de inscrição). Montado no Layout. */
export function PushMensagensMount() {
  usePushMensagensSW();
  return null;
}
