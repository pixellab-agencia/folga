import { beforeEach, expect, it, vi } from 'vitest'
import { documentoVazio } from '../src/lib/padroes'
import type { Documento, Transferencia } from '../src/lib/tipos'

// Servidor simulado. Como o Postgres (jsonb), devolve as chaves por outra ordem.
const ordenar = (x: unknown): unknown => Array.isArray(x) ? x.map(ordenar) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, ordenar(v)])) : x
const h = vi.hoisted(() => ({ linha: null as null | { dados: unknown; versao: number }, escritas: 0, antesDeGravar: null as null | (() => void), local: null as unknown, sessao: null as null | ((e: string, s: unknown) => void), falha: false, dono: null as null | string, pinRemovido: false }))
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({
  auth: { onAuthStateChange: (f: never) => { h.sessao = f } },
  from: () => ({
    select: () => ({ eq: () => ({ maybeSingle: async () => (h.falha ? { error: new TypeError('Failed to fetch') } : { data: h.linha && { dados: ordenar(JSON.parse(JSON.stringify(h.linha.dados))), versao: h.linha.versao } }) }) }),
    update: (v: never) => ({ eq: () => ({ eq: (_c: string, versao: number) => ({ select: async () => { h.antesDeGravar?.(); if (h.linha!.versao !== versao) return { data: [] }; h.linha = v; h.escritas++; return { data: [{}] } } }) }) }),
    insert: (v: never) => ({ select: async () => { h.antesDeGravar?.(); if (h.linha) return { error: { code: '23505' }, data: null }; h.linha = v; h.escritas++; return { data: [{}] } } }),
  }),
}) }))
vi.mock('../src/lib/armazem', () => ({ lerDoc: () => h.local, definirDoc: async (d: unknown) => { h.local = d }, quandoAlterar: () => {}, chaveAtual: () => 'atual', lerContaAlheia: () => null,
  lerDonoLocal: () => h.dono, definirDonoLocal: (id: string) => { h.dono = id }, esquecerDadosLocais: async () => { h.local = null } }))
vi.mock('../src/lib/pin', () => ({ removerPin: () => { h.pinRemovido = true } }))
vi.stubGlobal('navigator', { onLine: true })
vi.stubGlobal('document', { addEventListener: () => {}, visibilityState: 'hidden' })
vi.stubGlobal('addEventListener', () => {})
vi.stubGlobal('setInterval', () => 0)
const { iniciarNuvem, sincronizar } = await import('../src/lib/nuvem')
iniciarNuvem()
h.sessao!('SIGNED_IN', { user: { id: 'u', email: 'x@exemplo.pt' } })
await new Promise((r) => setTimeout(r, 5))

const t = (id: string, upd = 1): Transferencia => ({ id, upd, data: '2030-01-01', de: 'principal', para: 'lazer', valor: 1, nota: '' })
const doc = (...l: Transferencia[]): Documento => ({ ...documentoVazio('2030-01'), transferencias: l })
const ids = (d: unknown) => (d as Documento).transferencias.map((x) => x.id).sort()
beforeEach(() => { h.linha = null; h.escritas = 0; h.antesDeGravar = null; h.local = null; h.falha = false; h.dono = null; h.pinRemovido = false })

it('primeiro envio, e depois não grava sem necessidade', async () => {
  h.local = doc(t('a')); await sincronizar(); await sincronizar()
  expect([ids(h.linha!.dados), h.escritas]).toEqual([['a'], 1])
})
it('aparelho novo recebe os dados da nuvem', async () => {
  h.linha = { dados: doc(t('a')), versao: 3 }; await sincronizar()
  expect([ids(h.local), h.escritas]).toEqual([['a'], 0])
})
it('outro aparelho grava a meio: nada se perde', async () => {
  h.linha = { dados: doc(t('a')), versao: 1 }; h.local = doc(t('a'), t('b'))
  h.antesDeGravar = () => { h.antesDeGravar = null; h.linha = { dados: doc(t('a'), t('c')), versao: 2 } }
  await sincronizar()
  expect([ids(h.linha!.dados), ids(h.local)]).toEqual([['a', 'b', 'c'], ['a', 'b', 'c']])
})
it('os dois aparelhos enviam pela primeira vez ao mesmo tempo', async () => {
  h.local = doc(t('b')); h.antesDeGravar = () => { h.antesDeGravar = null; h.linha = { dados: doc(t('a')), versao: 1 } }
  await sincronizar()
  expect(ids(h.linha!.dados)).toEqual(['a', 'b'])
})
it('sem rede, os dados locais ficam intactos', async () => {
  h.local = doc(t('a')); h.falha = true; await sincronizar()
  expect([ids(h.local), h.linha]).toEqual([['a'], null])
})
it('dados de outra conta neste aparelho não passam para a conta que entrou', async () => {
  h.dono = 'outra'; h.local = doc(t('de-outra')); h.linha = { dados: doc(t('minha')), versao: 2 }
  await sincronizar()
  expect([ids(h.linha!.dados), ids(h.local), h.escritas, h.dono, h.pinRemovido]).toEqual([['minha'], ['minha'], 0, 'u', true])
})
it('primeira vez que a conta entra neste aparelho: os dados locais sobem e ficam dela', async () => {
  h.local = doc(t('a')); await sincronizar()
  expect([ids(h.linha!.dados), h.dono, h.pinRemovido]).toEqual([['a'], 'u', false])
})
