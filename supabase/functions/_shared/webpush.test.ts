// Roda com: deno test --no-check supabase/functions/_shared/webpush.test.ts
//
// Faz o papel do navegador: gera as chaves do aparelho, recebe a mensagem
// cifrada e decifra pelo RFC 8291, com um caminho de código separado do envio
// (HKDF nativo do WebCrypto em vez do HMAC manual de webpush.ts).
import { assert, assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { assinarVapid, base64urlParaBytes, bytesParaBase64url, cifrar, inscricaoMorta, montarRequisicao } from "./webpush.ts";

const enc = new TextEncoder();

async function aparelho() {
  const par = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, [
    "deriveBits",
  ])) as CryptoKeyPair;
  const publica = new Uint8Array(await crypto.subtle.exportKey("raw", par.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  return { par, publica, auth };
}

async function hkdf(ikm: Uint8Array, sal: Uint8Array, info: Uint8Array, bytes: number) {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: sal, info }, k, bytes * 8));
}

const concat = (...p: Uint8Array[]) => {
  const o = new Uint8Array(p.reduce((n, x) => n + x.length, 0));
  let i = 0;
  for (const x of p) {
    o.set(x, i);
    i += x.length;
  }
  return o;
};

Deno.test("o aparelho decifra a mensagem (RFC 8291, aes128gcm)", async () => {
  const ua = await aparelho();
  const texto = JSON.stringify({ titulo: "Menção em comentário", url: "/projetos/1" });
  const body = await cifrar(
    { p256dh: bytesParaBase64url(ua.publica), auth: bytesParaBase64url(ua.auth) },
    enc.encode(texto)
  );

  const sal = body.slice(0, 16);
  const rs = new DataView(body.buffer, body.byteOffset).getUint32(16);
  const idlen = body[20];
  const publicaServidor = body.slice(21, 21 + idlen);
  const cifrado = body.slice(21 + idlen);
  assertEquals(rs, 4096);
  assertEquals(idlen, 65);

  const chaveServidor = await crypto.subtle.importKey("raw", publicaServidor, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const compartilhado = new Uint8Array(
    await crypto.subtle.deriveBits({ name: "ECDH", public: chaveServidor }, ua.par.privateKey, 256)
  );
  const ikm = await hkdf(compartilhado, ua.auth, concat(enc.encode("WebPush: info\0"), ua.publica, publicaServidor), 32);
  const cek = await hkdf(ikm, sal, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(ikm, sal, enc.encode("Content-Encoding: nonce\0"), 12);
  const k = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]);
  const claro = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce }, k, cifrado));

  assertEquals(claro[claro.length - 1], 2);
  assertEquals(new TextDecoder().decode(claro.slice(0, -1)), texto);
});

Deno.test("JWT VAPID assinado com a chave do servidor, para a origem do serviço", async () => {
  const par = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
    "sign",
    "verify",
  ])) as CryptoKeyPair;
  const jwk = await crypto.subtle.exportKey("jwk", par.privateKey);
  const publica = concat(new Uint8Array([4]), base64urlParaBytes(jwk.x!), base64urlParaBytes(jwk.y!));
  const chaves = { publica: bytesParaBase64url(publica), privada: jwk.d!, assunto: "mailto:contato@exemplo.com" };

  const jwt = await assinarVapid("https://fcm.googleapis.com/fcm/send/abc", chaves, 1_000_000);
  const [cab, corpo, assinatura] = jwt.split(".");
  const ok = await crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    par.publicKey,
    base64urlParaBytes(assinatura),
    enc.encode(`${cab}.${corpo}`)
  );
  assert(ok);
  const claims = JSON.parse(new TextDecoder().decode(base64urlParaBytes(corpo)));
  assertEquals(claims, { aud: "https://fcm.googleapis.com", exp: 1_000_000 + 43200, sub: "mailto:contato@exemplo.com" });

  const ua = await aparelho();
  const r = await montarRequisicao(
    { endpoint: "https://web.push.apple.com/x", p256dh: bytesParaBase64url(ua.publica), auth: bytesParaBase64url(ua.auth) },
    { a: 1 },
    chaves,
    { urgencia: "high" }
  );
  assertEquals(r.headers["Content-Encoding"], "aes128gcm");
  assertEquals(r.headers.Urgency, "high");
  assert(r.headers.Authorization.startsWith("vapid t="));
  assert(r.headers.Authorization.endsWith(`, k=${chaves.publica}`));
});

Deno.test("chave de aparelho inválida é recusada antes de cifrar", async () => {
  let erro = "";
  try {
    await cifrar({ p256dh: "AAAA", auth: bytesParaBase64url(new Uint8Array(16)) }, enc.encode("x"));
  } catch (e) {
    erro = (e as Error).message;
  }
  assertEquals(erro, "p256dh inválida");
});

Deno.test("404 e 410 marcam inscrição morta; o resto não", () => {
  assert(inscricaoMorta(404));
  assert(inscricaoMorta(410));
  assert(!inscricaoMorta(429));
  assert(!inscricaoMorta(500));
});
