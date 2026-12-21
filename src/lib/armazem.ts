import Dexie, { type Table } from 'dexie'
import { useSyncExternalStore } from 'react'
import type { Colecao, Documento, Registo } from './tipos'
import { normalizar } from './padroes'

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
  const d = (await base.dados.get('atual'))?.doc
  doc = d ? normalizar(d) : null
  navigator.storage?.persist?.().catch(() => {})
  avisar()
}
export const lerDoc = () => doc

// ---------- Conta de outra pessoa (modo família) ----------
export type Nivel = 'ver' | 'registar' | 'configurar'
/** Conta de outra pessoa aberta por quem a ajuda. Os dados dela ficam numa chave à parte e nunca se misturam com os da própria conta. */
export interface ContaAlheia { userId: string; nome: string; nivel: Nivel; autor: string }
let alheia: ContaAlheia | null = null, chave = 'atual'
const ouvintesConta = new Set<() => void>()
export const lerContaAlheia = () => alheia
/** Chave da conta aberta. Muda quando se troca de conta, para a sincronização não gravar uma conta por cima da outra. */
export const chaveAtual = () => chave
export const useContaAlheia = () => useSyncExternalStore((f) => { ouvintesConta.add(f); return () => { ouvintesConta.delete(f) } }, lerContaAlheia)
export async function abrirConta(c: ContaAlheia | null, inicial?: Documento) {
  alheia = c; chave = c ? `ajuda:${c.userId}` : 'atual'
  const d = inicial ?? (await base.dados.get(chave))?.doc
  doc = d ? normalizar(d) : null
  ouvintesConta.forEach((f) => f()); avisar()
  if (inicial) await base.dados.put({ id: chave, doc: doc! })
}
const avisarUi = (t: string) => dispatchEvent(new CustomEvent('folga:aviso', { detail: t }))

/** Grava. `local` indica uma alteração deste aparelho, que tem de seguir para a nuvem. */
export async function definirDoc(novo: Documento, local = true) {
  if (local && alheia?.nivel === 'ver') return avisarUi(`Só tens autorização para ver a conta de ${alheia.nome}.`)
  doc = novo
  avisar()
  await base.dados.put({ id: chave, doc: novo })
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
  if (alheia?.nivel === 'registar' && !['despesas', 'entradas', 'movimentosDivida'].includes(colecao)) { avisarUi('Só podes registar gastos e dinheiro recebido nesta conta.'); return }
  const lista = doc[colecao] as Registo[]
  const r = { ...item, upd: Date.now() } as unknown as Registo
  const i = lista.findIndex((x) => x.id === r.id)
  const nova = i < 0 ? [...lista, r] : lista.map((x) => (x.id === r.id ? r : x))
  const novo = { ...doc, [colecao]: nova }
  if (alheia && colecao !== 'historico') novo.historico = [...doc.historico, { id: novoId(), upd: r.upd, data: new Date().toISOString(), quem: alheia.autor, texto: descrever(colecao, r, i < 0) }]
  return definirDoc(novo)
}
const NOME_COLECAO: Record<Colecao, string> = {
  carteiras: 'a carteira', entradas: 'o dinheiro recebido', regulares: 'a conta fixa', despesas: 'o gasto', dividas: 'o crédito', movimentosDivida: 'um pagamento ao crédito',
  comissoes: 'a comissão', fechos: 'a divisão do mês', transferencias: 'uma transferência', fontes: 'o rendimento', historico: '',
}
function descrever(c: Colecao, r: Registo, novo: boolean) {
  const x = r as Registo & { nome?: string; descricao?: string; valor?: number; valorLiquido?: number }
  const nome = x.nome || x.descricao
  const valor = x.valor ?? x.valorLiquido
  return `${r.apagado ? 'apagou' : novo ? 'registou' : 'alterou'} ${NOME_COLECAO[c]}${nome ? ` «${nome}»` : ''}${valor !== undefined && !r.apagado ? ` (${String(valor.toFixed(2)).replace('.', ',')} €)` : ''}`
}
export function apagar(colecao: Colecao, id: string) {
  const r = (doc?.[colecao] as Registo[] | undefined)?.find((x) => x.id === id)
  if (r) return gravar(colecao, { ...r, apagado: true } as never)
}
const podeConfigurar = () => { if (alheia?.nivel !== 'registar') return true; avisarUi('Só podes registar gastos e dinheiro recebido nesta conta.'); return false }
export const gravarConfig = (c: Partial<Documento['config']>) => doc && podeConfigurar() && definirDoc({ ...doc, config: { ...doc.config, ...c, upd: Date.now() } })
export const gravarPerfil = (p: Partial<Documento['perfil']>) => doc && podeConfigurar() && definirDoc({ ...doc, perfil: { ...doc.perfil, ...p, upd: Date.now() } })
export const gravarRegras = (r: Omit<Documento['regras'], 'upd'>) => doc && podeConfigurar() && definirDoc({ ...doc, regras: { ...r, upd: Date.now() } })

/** Dona dos dados guardados neste aparelho. Se entrar outra conta, os dados da anterior não se misturam com os dela. */
const DONO = 'folga.donoLocal'
export const lerDonoLocal = () => localStorage.getItem(DONO)
export const definirDonoLocal = (id: string) => localStorage.setItem(DONO, id)
/** Tira deste aparelho os dados da conta anterior (já estão guardados na nuvem dessa conta). */
export async function esquecerDadosLocais() {
  await base.dados.clear()
  alheia = null; chave = 'atual'; doc = null
  ouvintesConta.forEach((f) => f()); avisar()
}

export async function limparAparelho() {
  await base.delete()
  for (const k of Object.keys(localStorage)) if (k.startsWith('folga.') || k.startsWith('sb-')) localStorage.removeItem(k)
  location.reload()
}
