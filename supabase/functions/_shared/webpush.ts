/**
 * Web Push sem dependência: criptografia da mensagem (RFC 8291, aes128gcm) e
 * assinatura VAPID (RFC 8292), só com WebCrypto. Roda igual no Deno da edge
 * function e no Node dos testes.
 *
 * Chaves VAPID no formato do pacote `web-push` (base64url):
 *   pública  65 bytes, ponto P-256 não comprimido (0x04 || x || y)
 *   privada  32 bytes, o escalar d
 * Gerar: `node scripts/gerar-chaves-vapid.mjs`.
 */

export interface InscricaoPush {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface ChavesVapid {
  publica: string;
  privada: string;
  /** mailto: ou https: de contato, exigido pelos serviços de push. */
  assunto: string;
}

export interface RequisicaoPush {
  url: string;
  headers: Record<string, string>;
  body: Uint8Array;
}

const enc = new TextEncoder();

export function base64urlParaBytes(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function bytesParaBase64url(b: Uint8Array): string {
  let bin = "";
  for (const x of b) bin += String.fromCharCode(x);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function juntar(...partes: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(partes.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of partes) {
    out.set(p, i);
    i += p.length;
  }
  return out;
}

async function hmac(chave: Uint8Array, dados: Uint8Array): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey("raw", chave, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, dados));
}

/** HKDF-Expand de um bloco só (comprimento ≤ 32), que é tudo que o RFC 8291 usa. */
async function expandir(prk: Uint8Array, info: Uint8Array, tamanho: number): Promise<Uint8Array> {
  return (await hmac(prk, juntar(info, new Uint8Array([1])))).slice(0, tamanho);
}

/**
 * Cifra o conteúdo para um aparelho (RFC 8291). `sal` e `parEfemero` só são
 * passados por teste; em produção saem aleatórios a cada envio.
 */
export async function cifrar(
  inscricao: Pick<InscricaoPush, "p256dh" | "auth">,
  conteudo: Uint8Array,
  opcoes: { sal?: Uint8Array; parEfemero?: CryptoKeyPair } = {}
): Promise<Uint8Array> {
  const chaveAparelho = base64urlParaBytes(inscricao.p256dh);
  const segredo = base64urlParaBytes(inscricao.auth);
  if (chaveAparelho.length !== 65 || chaveAparelho[0] !== 4) throw new Error("p256dh inválida");
  if (segredo.length !== 16) throw new Error("auth inválido");

  const par =
    opcoes.parEfemero ??
    ((await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair);
  const publicaServidor = new Uint8Array(await crypto.subtle.exportKey("raw", par.publicKey));

  const publicaAparelho = await crypto.subtle.importKey(
    "raw",
    chaveAparelho,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    []
  );
  const compartilhado = new Uint8Array(
    await crypto.subtle.deriveBits({ name: "ECDH", public: publicaAparelho }, par.privateKey, 256)
  );

  // IKM = HKDF(auth, ecdh, "WebPush: info\0" || ua_public || as_public)
  const prkChave = await hmac(segredo, compartilhado);
  const ikm = await expandir(prkChave, juntar(enc.encode("WebPush: info\0"), chaveAparelho, publicaServidor), 32);

  const sal = opcoes.sal ?? crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(sal, ikm);
  const cek = await expandir(prk, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await expandir(prk, enc.encode("Content-Encoding: nonce\0"), 12);

  // Registro único: conteúdo + delimitador 0x02 (último registro), sem preenchimento.
  const chaveAes = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const cifrado = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, chaveAes, juntar(conteudo, new Uint8Array([2])))
  );

  // Cabeçalho aes128gcm: sal(16) || rs(4, BE) || idlen(1) || keyid(65)
  const rs = new Uint8Array([0, 0, 0x10, 0]); // 4096
  return juntar(sal, rs, new Uint8Array([publicaServidor.length]), publicaServidor, cifrado);
}

async function chavePrivadaVapid(chaves: ChavesVapid): Promise<CryptoKey> {
  const pub = base64urlParaBytes(chaves.publica);
  if (pub.length !== 65 || pub[0] !== 4) throw new Error("VAPID pública inválida");
  return crypto.subtle.importKey(
    "jwk",
    {
      kty: "EC",
      crv: "P-256",
      d: chaves.privada,
      x: bytesParaBase64url(pub.slice(1, 33)),
      y: bytesParaBase64url(pub.slice(33, 65)),
      ext: false,
    },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"]
  );
}

/** JWT ES256 do VAPID para a origem do serviço de push. Validade de 12 horas. */
export async function assinarVapid(endpoint: string, chaves: ChavesVapid, agoraSeg = Math.floor(Date.now() / 1000)) {
  const aud = new URL(endpoint).origin;
  const cab = bytesParaBase64url(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const corpo = bytesParaBase64url(enc.encode(JSON.stringify({ aud, exp: agoraSeg + 12 * 3600, sub: chaves.assunto })));
  const chave = await chavePrivadaVapid(chaves);
  // WebCrypto devolve a assinatura já no formato JOSE (r || s, 64 bytes).
  const assinatura = new Uint8Array(
    await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, chave, enc.encode(`${cab}.${corpo}`))
  );
  return `${cab}.${corpo}.${bytesParaBase64url(assinatura)}`;
}

/** Monta a requisição pronta para `fetch`. TTL em segundos: quanto o serviço guarda se o aparelho estiver desligado. */
export async function montarRequisicao(
  inscricao: InscricaoPush,
  conteudo: unknown,
  chaves: ChavesVapid,
  opcoes: { ttl?: number; urgencia?: "very-low" | "low" | "normal" | "high" } = {}
): Promise<RequisicaoPush> {
  const body = await cifrar(inscricao, enc.encode(JSON.stringify(conteudo)));
  const jwt = await assinarVapid(inscricao.endpoint, chaves);
  return {
    url: inscricao.endpoint,
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Encoding": "aes128gcm",
      TTL: String(opcoes.ttl ?? 24 * 3600),
      Urgency: opcoes.urgencia ?? "normal",
      Authorization: `vapid t=${jwt}, k=${chaves.publica}`,
    },
    body,
  };
}

/** 404 e 410: o aparelho cancelou ou a inscrição expirou. Apagar e não tentar de novo. */
export function inscricaoMorta(status: number): boolean {
  return status === 404 || status === 410;
}
