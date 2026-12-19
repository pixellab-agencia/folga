import { useSyncExternalStore } from 'react'
const ler = () => location.hash.replace(/^#\/?/, '') || 'inicio'
export const useRota = () => useSyncExternalStore((f) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, ler)
export const ir = (r: string) => { location.hash = `/${r}`; scrollTo(0, 0) }
