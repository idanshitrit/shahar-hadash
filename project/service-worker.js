self.addEventListener('push', event => {
  const message = event.data?.json();
  if (message) event.waitUntil(self.registration.showNotification(message.title,{body:message.body,tag:message.tag,icon:'/icon.svg'}));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow('/?view=rounds'));
});
