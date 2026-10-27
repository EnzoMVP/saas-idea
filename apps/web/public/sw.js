// Service worker do painel: só notificações push (sem cache offline).
// O servidor manda o payload no formato "Declarative Web Push":
//   { "web_push": 8030, "notification": { "title", "body", "navigate", "tag" } }
// Safari (iOS 18.4+/macOS 18.5+) mostra sozinho; os demais navegadores entregam aqui.

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

function parsePayload(event) {
  if (!event.data) return null;
  try {
    const json = event.data.json();
    return json.notification ?? json;
  } catch {
    return { title: "Capaki", body: event.data.text() };
  }
}

self.addEventListener("push", (event) => {
  const n = parsePayload(event);
  if (!n) return;
  const options = {
    body: n.body ?? "",
    tag: n.tag,
    renotify: Boolean(n.tag),
    lang: n.lang ?? "pt-BR",
    icon: n.icon ?? "/favicon.ico",
    badge: n.badge,
    data: { url: n.navigate ?? n.url ?? "/painel/pedidos" },
  };
  event.waitUntil(
    self.registration.showNotification(n.title ?? "Capaki", options),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(
    event.notification.data?.url ?? "/painel/pedidos",
    self.location.origin,
  );
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of windows) {
        const url = new URL(client.url);
        if (url.origin === target.origin) {
          await client.focus();
          if ("navigate" in client) return client.navigate(target.href);
          return;
        }
      }
      return self.clients.openWindow(target.href);
    })(),
  );
});
