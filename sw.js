/* Toolz private feedback reply notifications */
self.addEventListener("push", event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch {}
  const title = String(data.title || "Toolz notification").slice(0, 80);
  const options = {
    body: String(data.body || "You have an update from Toolz.").slice(0, 180),
    icon: "/favicon.ico",
    badge: "/favicon.ico",
    tag: "toolz-feedback-reply",
    renotify: true,
    data: { url: typeof data.url === "string" && data.url.startsWith("https://toolz.run.place/") ? data.url : "https://toolz.run.place/" }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = event.notification.data && event.notification.data.url || "https://toolz.run.place/";
  event.waitUntil((async () => {
    const windows = await clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if ("focus" in client) { await client.navigate(target); return client.focus(); }
    }
    if (clients.openWindow) return clients.openWindow(target);
  })());
});
self.addEventListener("pushsubscriptionchange", event => {
  // The page re-registers a fresh subscription when the visitor next opens Toolz.
});
