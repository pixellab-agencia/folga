/** Notificações no telemóvel (web push) e instalação no ecrã principal. */
import { useSyncExternalStore } from 'react'
import { VAPID_PUBLICA } from '../nuvem.config'
import { guardarSubscricao } from './nuvem'

export const notificacoesSuportadas = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
export const permissao = (): NotificationPermission | 'sem_suporte' => (notificacoesSuportadas() ? Notification.permission : 'sem_suporte')

const paraBytes = (b64: string) => {
  const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(s, (c) => c.charCodeAt(0))
}

/** Pede autorização, subscreve e guarda a subscrição na conta. Devolve uma mensagem de erro em português, ou null. */
export async function ativarNotificacoes(): Promise<string | null> {
  if (!notificacoesSuportadas()) return 'Este navegador não mostra notificações. No Android, abra a Folga no Chrome.'
  const p = await Notification.requestPermission()
  if (p !== 'granted') return 'As notificações ficaram bloqueadas. Para as ligar: toque no cadeado ao lado do endereço, depois em Notificações e em Permitir.'
  try {
    const reg = await navigator.serviceWorker.ready
    const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: paraBytes(VAPID_PUBLICA) }))
    await guardarSubscricao(sub)
    return null
  } catch (e) {
    return `Não foi possível ligar as notificações: ${(e as Error).message}`
  }
}

// ---------- Instalar no ecrã principal ----------
interface PedidoInstalar extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
let pedido: PedidoInstalar | null = null
const ouvintes = new Set<() => void>()
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); pedido = e as PedidoInstalar; ouvintes.forEach((f) => f()) })
addEventListener('appinstalled', () => { pedido = null; ouvintes.forEach((f) => f()) })
export const instalada = () => matchMedia('(display-mode: standalone)').matches
export const usePodeInstalar = () => useSyncExternalStore((f) => { ouvintes.add(f); return () => { ouvintes.delete(f) } }, () => !!pedido && !instalada())
export async function instalar() {
  if (!pedido) return
  await pedido.prompt()
  await pedido.userChoice
  pedido = null; ouvintes.forEach((f) => f())
}
