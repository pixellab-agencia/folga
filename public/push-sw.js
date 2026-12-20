// Notificações da Folga. Carregado pelo service worker gerado pelo vite-plugin-pwa (workbox importScripts).
self.addEventListener('push', (e) => {
  let n = { titulo: 'Folga', corpo: '', url: '#/inicio', tag: 'folga' }
  try { n = { ...n, ...e.data.json() } } catch { if (e.data) n.corpo = e.data.text() }
  e.waitUntil(self.registration.showNotification(n.titulo, {
    body: n.corpo, tag: n.tag, icon: 'icone-192.png', badge: 'icone-mascara.png', data: { url: n.url }, lang: 'pt-PT',
  }))
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const destino = new URL(self.registration.scope).href + (e.notification.data?.url ?? '')
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((l) => {
    const aberta = l.find((c) => c.url.startsWith(self.registration.scope))
    if (aberta) { aberta.navigate(destino).catch(() => {}); return aberta.focus() }
    return self.clients.openWindow(destino)
  }))
})
