import { describe, expect, it } from 'vitest'
import { dividir, projetar, repartir, somaDivisao, validarPercentagens } from '../src/lib/calculo'
import { disponiveisParaAmortizar, dividaTotal, mediaMensal, pagamentosDoMes, projetarDeHoje, resumoMes, saldoDivida, saldosCarteiras } from '../src/lib/estado'
import { arred, eur, lerValor, somaMeses } from '../src/lib/formato'
import { fundirDocumentos, substituirPor, validarCopia } from '../src/lib/fusao'
import { documentoVazio, REGRAS_PADRAO as R } from '../src/lib/padroes'
import type { Comissao, Documento } from '../src/lib/tipos'

// Dados inventados.
const exemplo = (): Documento => ({
  ...documentoVazio('2030-01'),
  dividas: [
    { id: 'a', upd: 1, nome: 'A', saldoInicial: 100, prestacaoMensal: 30, diaDeDebito: 5, taxaJuros: 0, prioridadeAmortizacao: 1, emAtraso: 0, ativa: true },
    { id: 'b', upd: 1, nome: 'B', saldoInicial: 200, prestacaoMensal: 20, diaDeDebito: null, taxaJuros: 0, prioridadeAmortizacao: 2, emAtraso: 0, ativa: true },
  ],
  regulares: [
    { id: 'ra', upd: 1, nome: 'A', valor: 30, frequencia: 'mensal', diaDoMes: 5, categoria: 'dividas', ativo: true, dataInicio: '2030-01-01', dividaId: 'a' },
    { id: 'rb', upd: 1, nome: 'B', valor: 20, frequencia: 'mensal', diaDoMes: null, categoria: 'dividas', ativo: true, dataInicio: '2030-01-01', dividaId: 'b' },
    { id: 'rc', upd: 1, nome: 'Casa', valor: 500, frequencia: 'mensal', diaDoMes: 31, categoria: 'renda', ativo: true, dataInicio: '2030-01-01' },
  ],
})
const comissao = (doc: Documento, valor: number): Comissao => {
  const d = dividir(valor, doc.regras.comissoes, 1, disponiveisParaAmortizar(doc, '2030-01'))
  return { id: 'c1', upd: 2, data: '2030-01-10', valorLiquidoRecebido: valor, fase: 1, divisao: d.divisao, aplicacoes: d.aplicacoes }
}

describe('formato', () => {
  it('euros em português', () => expect([eur(1234567.5), eur(-2010.15), eur(0)].map((s) => s.replace(/\u00a0/g, ' '))).toEqual(['1 234 567,50 €', '−2 010,15 €', '0,00 €']))
  it('lê valores escritos à mão', () => expect(['1 234,56', '1.234,56', '1234.56', '1.234', '250', '12,', 'abc', '', '1,2,3'].map(lerValor)).toEqual([1234.56, 1234.56, 1234.56, 1234, 250, 12, null, null, null]))
  it('meses', () => expect([somaMeses('2030-12', 1), somaMeses('2030-01', -1)]).toEqual(['2031-01', '2029-12']))
})

describe('divisão', () => {
  it('a soma bate sempre certo ao cêntimo', () => {
    for (let c = 1; c < 30000; c += 37) for (const t of [R.comissoes.fase1, R.comissoes.fase2, R.folga.fase1, { amortizar: 33.33, poupanca: 33.33, investir: 33.34, lazer: 0, margem: 0 }])
      expect(Math.round(somaDivisao(repartir(c / 100, t)) * 100)).toBe(c)
  })
  it('amortiza por prioridade e manda o excedente para a poupança', () => {
    const d = dividir(1000, R.comissoes, 1, disponiveisParaAmortizar(exemplo(), '2030-01'))
    expect(d.aplicacoes).toEqual([{ dividaId: 'a', valor: 70 }, { dividaId: 'b', valor: 180 }])
    expect([d.excedente, d.divisao.poupanca, arred(somaDivisao(d.divisao))]).toEqual([200, 450, 1000])
  })
  it('percentagens negativas ou erradas são recusadas', () => {
    expect(validarPercentagens({ ...R.folga.fase1, amortizar: 120, poupanca: -20 })).not.toBeNull()
    expect(validarPercentagens({ ...R.folga.fase1, amortizar: 60.5 })).toContain('100,5%')
  })
})

describe('estado derivado', () => {
  it('uma comissão mexe nas carteiras e nas dívidas, e apagá-la desfaz tudo', () => {
    const doc = exemplo(), c = comissao(doc, 100), com = { ...doc, comissoes: [c] }, s = saldosCarteiras(com)
    expect(s).toMatchObject({ principal: 0, fundo_emergencia: 25, lazer: 15, reserva_irs: 15 })
    expect(saldoDivida(com, com.dividas[0])).toBe(55)
    expect(dividaTotal({ ...doc, comissoes: [{ ...c, apagado: true }] })).toBe(300)
  })
  it('a anulação sai da reserva e não mexe nas dívidas', () => {
    const doc = exemplo(), c = comissao(doc, 100)
    const com = { ...doc, comissoes: [{ ...c, anulacao: { data: '2030-01-20', valor: 20, origens: [{ carteira: 'reserva_irs' as const, valor: 15 }, { carteira: 'fundo_emergencia' as const, valor: 5 }] } }] }
    expect(saldosCarteiras(com)).toMatchObject({ reserva_irs: 0, fundo_emergencia: 20 })
    expect(dividaTotal(com)).toBe(255)
  })
  it('a prestação paga reduz a dívida e deixa de reservar saldo', () => {
    const doc = exemplo()
    const com: Documento = { ...doc, despesas: [{ id: 'd', upd: 2, data: '2030-01-05', valor: 30, categoria: 'dividas', descricao: 'A', carteiraOrigem: 'principal', regularId: 'ra', mesRegular: '2030-01', dividaId: 'a' }] }
    expect(saldoDivida(com, com.dividas[0])).toBe(70)
    expect(disponiveisParaAmortizar(com, '2030-01').map((d) => d.saldo)).toEqual([70, 180])
    expect(projetarDeHoje(com, '2030-01-06', 0, 1, true)[0].dividas).toEqual({ a: 70, b: 180 })
    expect(pagamentosDoMes(com, '2030-01').find((p) => p.regular.id === 'ra')?.pago).toBeTruthy()
  })
  it('depois de fechar o mês, a previsão desconta as prestações ainda por pagar', () => {
    const doc = exemplo()
    const com: Documento = { ...doc, fechos: [{ id: 'f', upd: 2, mes: '2030-01', data: '2030-01-02', folga: 0, fase: 1, base: 'planeadas', aplicacoes: [], divisao: { amortizar: 0, poupanca: 0, investir: 0, lazer: 0, margem: 0 } }] }
    expect(projetarDeHoje(com, '2030-01-06', 0, 1, true)[0]).toMatchObject({ mes: '2030-02', divida: 200 })
  })
  it('o dia 31 cai no último dia do mês', () => expect(pagamentosDoMes(exemplo(), '2030-02').find((p) => p.regular.id === 'rc')?.data).toBe('2030-02-28'))
  it('o défice é coberto por comissões e o dinheiro fica na conta principal', () => {
    const doc: Documento = { ...exemplo(), entradas: [
      { id: 'o', upd: 1, data: '2029-12-31', tipo: 'ordenado', descricao: '', valorLiquido: 400, carteiraDestino: 'principal', mesOrcamento: '2030-01' },
      { id: 's', upd: 1, data: '2029-12-31', tipo: 'subsidio_refeicao', descricao: '', valorLiquido: 50, carteiraDestino: 'cartao_refeicao', mesOrcamento: '2030-01' }] }
    // O cartão refeição não paga a renda: sem comida prevista, não entra na folga.
    expect(resumoMes(doc, '2030-01')).toMatchObject({ folga: -150, defice: 150, rendimentoEstimado: false })
    const com = { ...doc, comissoes: [{ ...comissao(doc, 40), valorLiquidoRecebido: 100, cobertura: { mes: '2030-01', valor: 60 } }] }
    expect(resumoMes(com, '2030-01').defice).toBe(90)
    expect(saldosCarteiras(com).principal).toBe(460)
  })
  it('o cartão refeição só entra na folga até à comida prevista', () => {
    const base = exemplo()
    const doc: Documento = { ...base, regulares: [...base.regulares, { id: 'al', upd: 1, nome: 'Supermercado', valor: 30, frequencia: 'mensal', diaDoMes: null, categoria: 'alimentacao', ativo: true, dataInicio: '2030-01-01', orcamento: true }],
      entradas: [
        { id: 'o', upd: 1, data: '2029-12-31', tipo: 'ordenado', descricao: '', valorLiquido: 1000, carteiraDestino: 'principal', mesOrcamento: '2030-01' },
        { id: 's', upd: 1, data: '2029-12-31', tipo: 'subsidio_refeicao', descricao: '', valorLiquido: 50, carteiraDestino: 'cartao_refeicao', mesOrcamento: '2030-01' }] }
    // 1000 + 30 (cartão que paga a comida) − 500 − 30 − 50 de prestações
    expect(resumoMes(doc, '2030-01')).toMatchObject({ cartaoNaFolga: 30, folga: 450 })
  })
  it('despesas reais contam as contas que ainda faltam pagar', () => {
    const doc: Documento = { ...exemplo(), entradas: [{ id: 'o', upd: 1, data: '2029-12-31', tipo: 'ordenado', descricao: '', valorLiquido: 1000, carteiraDestino: 'principal', mesOrcamento: '2030-01' }],
      despesas: [{ id: 'd', upd: 1, data: '2030-01-03', valor: 20, categoria: 'lazer', descricao: '', carteiraOrigem: 'principal' }] }
    // A renda (500) ainda não foi paga: a folga real não a pode dividir.
    expect(resumoMes(doc, '2030-01')).toMatchObject({ porPagarContas: 500, folgaReal: 430 })
  })
  it('folga negativa não é dividida na projeção', () => {
    const [l] = projetar({ inicio: '2030-01', meses: 1, rendimento: () => 10, despesas: () => 50, dividas: [], regras: R, comissao: 0 })
    expect([l.folga, l.poupanca, l.defice]).toEqual([-40, 0, 40])
  })
})

describe('sincronização e cópias', () => {
  it('junta alterações diferentes de dois aparelhos', () => {
    const b = exemplo(), tel = { ...b, comissoes: [comissao(b, 100)] }, pc = { ...b, dividas: [{ ...b.dividas[0], nome: 'A2', upd: 5 }, b.dividas[1]] }
    for (const j of [fundirDocumentos(tel, pc), fundirDocumentos(pc, tel)]) expect([j.comissoes.length, j.dividas[0].nome]).toEqual([1, 'A2'])
  })
  it('um registo apagado não volta', () => {
    const b = { ...exemplo() }, com = { ...b, comissoes: [comissao(b, 100)] }, sem = { ...b, comissoes: [{ ...comissao(b, 100), upd: 9, apagado: true }] }
    expect(fundirDocumentos(sem, com).comissoes[0].apagado).toBe(true)
  })
  it('importar substitui o que existia, também depois de sincronizar', () => {
    const velho = { ...exemplo(), comissoes: [comissao(exemplo(), 100)] }, novo = substituirPor(velho, exemplo(), 100)
    expect(dividaTotal(fundirDocumentos(velho, novo))).toBe(300)
  })
  it('recusa ficheiros estranhos', () => { for (const x of [null, {}, { versao: 2 }, []]) expect(() => validarCopia(x)).toThrow() })
})

describe('pagamentos regulares', () => {
  const r = (frequencia: 'mensal' | 'trimestral' | 'anual', valor: number) => ({ ...exemplo().regulares[2], frequencia, valor })
  it('média por mês', () => expect(mediaMensal([r('mensal', 10), r('trimestral', 30), r('anual', 120)])).toBe(30))
  it('apagar deixa de contar no mês e não apaga o que já foi pago', () => {
    const d = exemplo()
    d.despesas = [{ id: 'x', upd: 1, data: '2030-01-31', valor: 500, categoria: 'renda', descricao: 'Casa', carteiraOrigem: 'principal', regularId: 'rc', mesRegular: '2030-01' }]
    expect(resumoMes(d, '2030-02').planeadas).toBe(500)
    d.regulares = d.regulares.map((x) => (x.id === 'rc' ? { ...x, upd: 2, apagado: true } : x))
    expect([resumoMes(d, '2030-02').planeadas, resumoMes(d, '2030-01').reais, saldosCarteiras(d).principal]).toEqual([0, 500, -500])
  })
})
