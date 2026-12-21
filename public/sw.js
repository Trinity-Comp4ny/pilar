// Service Worker minimal — Pilar
// Estratégia:
//   - Precache do shell básico (index + logo + manifest).
//   - Network-first com fallback para cache em navegação (HTML).
//   - Cache-first só em /assets/* (nome com hash, conteúdo imutável).
//   - Network-first nos demais arquivos estáticos (favicon, ícones, logo): o
//     nome não muda quando a arte muda, então cache-first prendia a versão
//     antiga pra sempre (o favicon branco de julho seguia aparecendo).
//   - Sem cache de chamadas Supabase/API (sempre rede).

// Trocar a versão descarta o cache anterior no activate (v3: purga assets com HTML gravado).
const CACHE_NAME = "pilar-v3";
const SHELL = ["/", "/index.html", "/pilar-logo.svg", "/manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // Não interceptar chamadas de API/Supabase/analytics. Compara o domínio inteiro
  // (ou subdomínio dele): `includes` aceitaria "supabase.co.qualquer.com".
  const FORA_DO_CACHE = ["supabase.co", "googletagmanager.com", "google-analytics.com"];
  if (FORA_DO_CACHE.some((d) => url.hostname === d || url.hostname.endsWith(`.${d}`))) {
    return;
  }

  // Navegação (HTML): network-first com fallback pro cache
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy).catch(() => undefined));
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match("/index.html")))
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Assets com hash: cache-first
  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(
      caches.match(req).then((hit) => {
        if (hit) return hit;
        return fetch(req).then((res) => {
          // O host responde 200 com index.html (fallback de SPA) para asset que ainda não existe
          // (janela de deploy). Cachear isso prende o HTML no lugar do .js para sempre (cache-first).
          const tipo = res.headers.get("content-type") || "";
          if (res.ok && !tipo.includes("text/html")) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy).catch(() => undefined));
          }
          return res;
        });
      })
    );
    return;
  }

  // Demais estáticos (favicon, ícones, logo): network-first com fallback pro cache
  if (/\.(js|css|svg|png|ico|woff2?|ttf)$/i.test(url.pathname)) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy).catch(() => undefined));
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || Response.error()))
    );
  }
});

// ── Notificação do sistema (Web Push) ────────────────────────────────────────
// Chega da edge function notificacoes-push, já cifrada para este navegador. O
// conteúdo é { id, titulo, corpo, url, tag } (supabase/functions/notificacoes-push/conteudo.ts).

/** Só caminho interno: o clique nunca leva para fora do Pilar. */
function caminhoSeguro(url) {
  if (typeof url !== "string" || !url.startsWith("/") || url.startsWith("//") || url.includes("\\")) {
    return "/inicio";
  }
  return url;
}

self.addEventListener("push", (event) => {
  let dados = {};
  try {
    dados = event.data ? event.data.json() : {};
  } catch {
    dados = { titulo: event.data ? event.data.text() : "" };
  }
  const titulo = dados.titulo || "Pilar";
  event.waitUntil(
    self.registration.showNotification(titulo, {
      body: dados.corpo || "",
      icon: "/icon-192.png",
      tag: dados.tag || undefined,
      data: { url: caminhoSeguro(dados.url), id: dados.id || null },
      lang: "pt-BR",
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const caminho = caminhoSeguro(event.notification.data && event.notification.data.url);
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((janelas) => {
      // Já tem o Pilar aberto: traz para a frente e o app navega sem recarregar
      // (usePushNotificacoes escuta "push-abrir").
      const aberta = janelas.find((j) => new URL(j.url).origin === self.location.origin);
      if (aberta) {
        aberta.postMessage({ tipo: "push-abrir", url: caminho });
        return aberta.focus().catch(() => undefined);
      }
      return self.clients.openWindow(new URL(caminho, self.location.origin).href);
    })
  );
});

// O navegador trocou a inscrição sozinho (chave expirou). Avisa as abas abertas para
// regravar no servidor; sem aba aberta, a próxima visita ao Pilar refaz a inscrição.
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    self.clients.matchAll({ type: "window" }).then((janelas) => {
      janelas.forEach((j) => j.postMessage({ tipo: "push-inscricao-mudou" }));
    })
  );
});
