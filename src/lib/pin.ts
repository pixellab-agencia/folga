/** PIN só deste aparelho. É uma barreira contra olhares, não encriptação. */
const CHAVE = 'folga.pin', FALHAS = 'folga.pinFalhas'
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map((x) => x.toString(16).padStart(2, '0')).join('')
async function derivar(pin: string, sal: string) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits'])
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(sal), iterations: 150000 }, k, 256))
}
export const temPin = () => !!localStorage.getItem(CHAVE)
export async function definirPin(pin: string) {
  const sal = hex(crypto.getRandomValues(new Uint8Array(16)))
  localStorage.setItem(CHAVE, JSON.stringify({ sal, hash: await derivar(pin, sal) }))
  localStorage.removeItem(FALHAS)
}
export const removerPin = () => localStorage.removeItem(CHAVE)
const falhas = (): { n: number; ate: number } => JSON.parse(localStorage.getItem(FALHAS) ?? '{"n":0,"ate":0}')
export const esperaPin = () => Math.max(0, Math.ceil((falhas().ate - Date.now()) / 1000))
export async function verificarPin(pin: string): Promise<boolean> {
  const g = JSON.parse(localStorage.getItem(CHAVE)!)
  if ((await derivar(pin, g.sal)) === g.hash) { localStorage.removeItem(FALHAS); return true }
  const n = falhas().n + 1
  localStorage.setItem(FALHAS, JSON.stringify({ n, ate: n >= 5 ? Date.now() + Math.min(300, 30 * (n - 4)) * 1000 : 0 }))
  return false
}
