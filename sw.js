self.addEventListener("push", event => {
  const data = event.data ? event.data.json() : { title: "Gift Card Tracker", body: "A card update is available." };
  event.waitUntil(self.registration.showNotification(data.title, {
    body: data.body,
    icon: "/icon-192.png"
  }));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil(clients.openWindow("/"));
});
