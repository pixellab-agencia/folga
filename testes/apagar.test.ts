import { describe, expect, it, vi } from 'vitest'
import type { Colecao, Documento, Registo } from '../src/lib/tipos'

// Armazém em memória: as ações gravam aqui como gravariam no aparelho.
const h = vi.hoisted(() => ({ doc: null as unknown as Documento }))
vi.mock('../src/lib/armazem', () => ({
  lerDoc: () => h.doc,
  novoId: () => crypto.randomUUID(),
  gravar: async (c: Colecao, item: Registo) => {
    const lista = h.doc[c] as Registo[], r = { ...item, upd: Date.now() }
    h.doc = { ...h.doc, [c]: lista.some((x) => x.id === r.id) ? lista.map((x) => (x.id === r.id ? r : x)) : [...lista, r] }
  },
  apagar: async (c: Colecao, id: string) => {
    h.doc = { ...h.doc, [c]: (h.doc[c] as Registo[]).map((x) => (x.id === id ? { ...x, apagado: true, upd: Date.now() } : x)) }
  },
}))

const { apagarRecebido, desfazerFechosSemRendimento, fechosSemRendimento } = await import('../src/lib/acoes')
const { dividaTotal, saldoDivida, saldosCarteiras } = await import('../src/lib/estado')
const { documentoVazio } = await import('../src/lib/padroes')

/** O caso da conta que motivou a correção: ordenado registado, folga dividida, ordenado apagado. */
function contaComDivisao(): Documento {
  const d = documentoVazio('2026-12')
  d.carteiras = d.carteiras.map((c) => ({ ...c, saldoInicial: c.id === 'principal' ? 100 : c.id === 'fundo_emergencia' ? 870 : 0 }))
  d.dividas = [{ id: 'carro', upd: 1, nome: 'Crédito', saldoInicial: 6945.95, prestacaoMensal: 120.35, diaDeDebito: 5, taxaJuros: 6.5, prioridadeAmortizacao: 1, emAtraso: 0, ativa: true }]
  d.entradas = [{ id: 'ord', upd: 1, data: '2026-12-21', tipo: 'ordenado', descricao: '', valorLiquido: 1392.5, carteiraDestino: 'principal', mesOrcamento: '2027-01' }]
  d.fechos = [{ id: 'folga-2027-01', upd: 1, mes: '2027-01', data: '2026-12-21', folga: 988.6, fase: 1, base: 'planeadas',
    divisao: { amortizar: 593.16, poupanca: 395.44, investir: 0, lazer: 0, margem: 0 }, aplicacoes: [{ dividaId: 'carro', valor: 593.16 }] }]
  return d
}

describe('apagar o ordenado desfaz a divisão da folga', () => {
  it('apagar pela app devolve as carteiras e a dívida ao que eram', async () => {
    h.doc = contaComDivisao()
    expect(saldosCarteiras(h.doc).principal).toBe(arred2(100 + 1392.5 - 988.6))
    await apagarRecebido('ord')
    expect(h.doc.fechos[0].apagado).toBe(true)
    expect(saldosCarteiras(h.doc)).toMatchObject({ principal: 100, fundo_emergencia: 870 })
    expect(dividaTotal(h.doc)).toBe(6945.95)
  })

  it('apagar um gasto ou um extra não mexe na divisão', async () => {
    h.doc = contaComDivisao()
    h.doc.entradas.push({ id: 'x', upd: 1, data: '2026-12-21', tipo: 'premio', descricao: '', valorLiquido: 50, carteiraDestino: 'principal', mesOrcamento: '2027-01' })
    await apagarRecebido('x')
    expect(h.doc.fechos[0].apagado).toBeUndefined()
  })

  it('repara contas onde o ordenado já tinha sido apagado antes da correção', async () => {
    h.doc = contaComDivisao()
    h.doc.entradas[0] = { ...h.doc.entradas[0], apagado: true }
    expect(fechosSemRendimento(h.doc).map((f) => f.mes)).toEqual(['2027-01'])
    expect(await desfazerFechosSemRendimento()).toBe(1)
    expect(saldosCarteiras(h.doc)).toMatchObject({ principal: 100, fundo_emergencia: 870 })
    expect(fechosSemRendimento(h.doc)).toEqual([])
  })

  it('não mexe em divisões sem nenhum ordenado registado na app (dados importados)', () => {
    h.doc = contaComDivisao()
    h.doc.entradas = []
    expect(fechosSemRendimento(h.doc)).toEqual([])
  })

  it('um ordenado que passa a previsão também desfaz a divisão', async () => {
    h.doc = contaComDivisao()
    h.doc.entradas[0] = { ...h.doc.entradas[0], previsto: true }
    expect(await desfazerFechosSemRendimento(['2027-01'])).toBe(1)
  })
})

const arred2 = (n: number) => Math.round(n * 100) / 100

describe('juros nas prestações', () => {
  const base = () => {
    const d = documentoVazio('2026-12')
    d.dividas = [{ id: 'carro', upd: 1, nome: 'Crédito', saldoInicial: 6000, prestacaoMensal: 120, diaDeDebito: 5, taxaJuros: 6, prioridadeAmortizacao: 1, emAtraso: 0, ativa: true }]
    return d
  }
  const prestacao = (id: string, data: string) => ({ id, upd: 1, data, valor: 120, categoria: 'dividas' as const, descricao: 'Crédito', carteiraOrigem: 'principal' as const, dividaId: 'carro' })

  it('só a parte de capital abate à dívida', () => {
    const d = base()
    d.despesas = [prestacao('p1', '2027-01-05'), prestacao('p2', '2027-02-05')]
    // Jan: juros 6000 x 0,5% = 30, abate 90. Fev: juros 5910 x 0,5% = 29,55, abate 90,45.
    expect(saldoDivida(d, d.dividas[0])).toBe(arred2(6000 - 90 - 90.45))
  })

  it('as prestações já pagas e os acertos antigos não mudam', () => {
    const d = base()
    d.despesas = [prestacao('p0', '2026-12-05'), prestacao('p1', '2027-01-05')]
    d.movimentosDivida = [{ id: 'a', upd: 1, dividaId: 'carro', data: '2027-01-10', tipo: 'acerto', valor: -50 }]
    // Antes do acerto conta tudo por inteiro: 6000 - 120 - 120 + 50.
    expect(saldoDivida(d, d.dividas[0])).toBe(5810)
  })
})
