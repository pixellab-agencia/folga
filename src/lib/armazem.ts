import Dexie, { type Table } from 'dexie'
import { useSyncExternalStore } from 'react'
import type { Colecao, Documento, Registo } from './tipos'

class Base extends Dexie {
  dados!: Table<{ id: string; doc: Documento }, string>
  constructor() { super('folga'); this.version(1).stores({ dados: 'id' }) }
}
const base = new Base()

let doc: Documento | null = null
const ouvintes = new Set<() => void>()
const aoAlterar = new Set<() => void>()
const avisar = () => ouvintes.forEach((f) => f())

export async function carregar() {
  doc = (await base.dados.get('atual'))?.doc ?? null
  navigator.storage?.persist?.().catch(() => {})
  avisar()
}
export const lerDoc = () => doc
/** Grava. `local` indica uma alteração deste aparelho, que tem de seguir para a nuvem. */
export async function definirDoc(novo: Documento, local = true) {
  doc = novo
  avisar()
  await base.dados.put({ id: 'atual', doc: novo })
  if (local) aoAlterar.forEach((f) => f())
}
export const quandoAlterar = (f: () => void) => { aoAlterar.add(f); return () => { aoAlterar.delete(f) } }

const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f) } }
export const useDocOuNulo = () => useSyncExternalStore(assinar, lerDoc)
export const useDoc = () => useDocOuNulo()!

export const novoId = () => crypto.randomUUID()

type Item<C extends Colecao> = Documento[C][number]
export function gravar<C extends Colecao>(colecao: C, item: Omit<Item<C>, 'upd'>) {
  if (!doc) return
  const lista = doc[colecao] as Registo[]
  const r = { ...item, upd: Date.now() } as unknown as Registo
  const i = lista.findIndex((x) => x.id === r.id)
  const nova = i < 0 ? [...lista, r] : lista.map((x) => (x.id === r.id ? r : x))
  return definirDoc({ ...doc, [colecao]: nova })
}
export function apagar(colecao: Colecao, id: string) {
  const r = (doc?.[colecao] as Registo[] | undefined)?.find((x) => x.id === id)
  if (r) return gravar(colecao, { ...r, apagado: true } as never)
}
export const gravarConfig = (c: Partial<Documento['config']>) => doc && definirDoc({ ...doc, config: { ...doc.config, ...c, upd: Date.now() } })
export const gravarRegras = (r: Omit<Documento['regras'], 'upd'>) => doc && definirDoc({ ...doc, regras: { ...r, upd: Date.now() } })

export async function limparAparelho() {
  await base.delete()
  for (const k of Object.keys(localStorage)) if (k.startsWith('folga.') || k.startsWith('sb-')) localStorage.removeItem(k)
  location.reload()
}
