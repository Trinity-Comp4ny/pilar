// O endereço da inscrição é gravado pelo navegador do usuário: o servidor só envia
// para os serviços de push conhecidos.
const SERVICOS = [
  "fcm.googleapis.com",
  "android.googleapis.com",
  "push.services.mozilla.com",
  "push.apple.com",
  "notify.windows.com",
];

export function destinoDePush(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    return url.protocol === "https:" && SERVICOS.some((s) => url.hostname === s || url.hostname.endsWith(`.${s}`));
  } catch {
    return false;
  }
}
