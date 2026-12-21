import { describe, expect, it } from 'vitest'
import { simularAporte } from '../src/lib/calculo'

describe('simularAporte', () => {
  const divida = { id: 'a', saldo: 1000, prestacao: 100, prioridade: 1 }

  it('sem aporte, a dívida acaba só com as prestações', () => {
    const l = simularAporte({ inicio: '2027-01', meses: 12, dividas: [divida], aporte: 0, pctDividas: 50 })
    expect(l.findIndex((x) => x.divida === 0)).toBe(9)
    // Depois de acabar, a prestação que deixou de se pagar é poupada: 2 meses x 100.
    expect(l[11].poupado).toBe(200)
  })

  it('divide o aporte e, quando a dívida acaba, a prestação passa a ser poupada', () => {
    const l = simularAporte({ inicio: '2027-01', meses: 12, dividas: [divida], aporte: 200, pctDividas: 50 })
    // Mês 1: 100 de prestação + 100 do aporte = 800; mês 4 fica a zero.
    expect(l[0].divida).toBe(800)
    expect(l[0].poupado).toBe(100)
    expect(l.findIndex((x) => x.divida === 0)).toBe(4)
    // Sem dívida, poupa-se o aporte todo mais a prestação que deixou de se pagar.
    expect(l[11].poupado - l[10].poupado).toBeCloseTo(300)
  })

  it('pôr mais de lado poupa juros', () => {
    const d = { ...divida, saldo: 5000, taxaJuros: 12 }
    const pouco = simularAporte({ inicio: '2027-01', meses: 120, dividas: [d], aporte: 50, pctDividas: 100 })
    const muito = simularAporte({ inicio: '2027-01', meses: 120, dividas: [d], aporte: 300, pctDividas: 100 })
    expect(muito[119].juros).toBeLessThan(pouco[119].juros)
    expect(muito.findIndex((x) => x.divida === 0)).toBeLessThan(pouco.findIndex((x) => x.divida === 0))
  })

  it('sem dívidas, tudo é poupado', () => {
    const l = simularAporte({ inicio: '2027-01', meses: 12, dividas: [], aporte: 150, pctDividas: 60, contas: [{ saldo: 500 }] })
    expect(l[11].poupado).toBe(500 + 150 * 12)
  })
})

describe('juros da poupança', () => {
  it('rendem pelo saldo e entram, sem o IRS, quando o banco paga', () => {
    const conta = { saldo: 12000, juros: { taxaAnual: 2, retencao: 28, meses: 3, proximo: '2027-03-31' } }
    const l = simularAporte({ inicio: '2027-01', meses: 12, dividas: [], aporte: 0, pctDividas: 0, contas: [conta] })
    // Janeiro e fevereiro ainda não pagam; em março entram 3 meses de 20 € brutos, menos 28%.
    expect(l[1].jurosGanhos).toBe(0)
    expect(l[2].jurosGanhos).toBeCloseTo(43.2)
    expect(l[2].poupado).toBeCloseTo(12043.2)
    // Ao fim do ano, quatro pagamentos com juros sobre juros: um pouco mais de 4 x 43,20.
    expect(l[11].jurosGanhos).toBeGreaterThan(172.8)
    expect(l[11].jurosGanhos).toBeLessThan(174)
  })

  it('poupar com juros para amortizar depois rende mais do que sem juros', () => {
    const d = { id: 'carro', saldo: 8000, prestacao: 200, prioridade: 1, taxaJuros: 6 }
    const sem = simularAporte({ inicio: '2027-01', meses: 24, dividas: [d], aporte: 300, pctDividas: 0, contas: [{ saldo: 0 }] })
    const com = simularAporte({ inicio: '2027-01', meses: 24, dividas: [d], aporte: 300, pctDividas: 0, contas: [{ saldo: 0, juros: { taxaAnual: 3, retencao: 28, meses: 1, proximo: '2027-01-31' } }] })
    expect(com[23].poupado - sem[23].poupado).toBeCloseTo(com[23].jurosGanhos)
    expect(com[23].jurosGanhos).toBeGreaterThan(100)
  })
})

describe('poupar e pagar de uma vez', () => {
  it('paga a dívida toda quando a poupança chega ao saldo', () => {
    const d = { id: 'carro', saldo: 2000, prestacao: 100, prioridade: 1 }
    const l = simularAporte({ inicio: '2027-01', meses: 12, dividas: [d], aporte: 400, pctDividas: 0, pagarDeUmaVez: true, contas: [{ saldo: 0 }] })
    // Mês a mês: a prestação baixa o saldo e a poupança cresce 400. No mês 4: saldo 1600, poupado 1600.
    expect(l[2].divida).toBe(1700)
    expect(l[3].pagasDeUmaVez).toEqual([{ dividaId: 'carro', valor: 1600 }])
    expect(l[3].divida).toBe(0)
    expect(l[3].poupado).toBeCloseTo(0)
    // Depois, poupa o aporte e a prestação que deixou de pagar.
    expect(l[4].poupado).toBeCloseTo(500)
  })

  it('com juros na poupança, paga mais cedo do que sem juros', () => {
    const d = { id: 'carro', saldo: 10000, prestacao: 150, prioridade: 1, taxaJuros: 7 }
    const p = { inicio: '2027-01', meses: 120, dividas: [d], aporte: 250, pctDividas: 0, pagarDeUmaVez: true }
    const sem = simularAporte({ ...p, contas: [{ saldo: 3000 }] })
    const com = simularAporte({ ...p, contas: [{ saldo: 3000, juros: { taxaAnual: 4, retencao: 28, meses: 1, proximo: '2027-01-31' } }] })
    const fim = (l: typeof sem) => l.findIndex((x) => x.divida === 0)
    expect(fim(com)).toBeLessThanOrEqual(fim(sem))
    expect(com[fim(com)].pagasDeUmaVez[0].valor).toBeGreaterThan(0)
  })
})

describe('sobraPrevista', () => {
  it('o valor do mês é a mesma folga que o Início mostra', async () => {
    const { documentoVazio } = await import('../src/lib/padroes')
    const { resumoMes, sobraPrevista, mesCorrente } = await import('../src/lib/estado')
    const doc = { ...documentoVazio('2030-01'), regulares: [{ id: 'r', upd: 1, nome: 'Casa', valor: 300, frequencia: 'mensal' as const, diaDoMes: 5, categoria: 'renda' as const, ativo: true, dataInicio: '2030-01-01' }] }
    const s = sobraPrevista(doc, '2030-01-15')
    expect(s.mes).toBe(mesCorrente(doc, '2030-01-15'))
    expect(s.doMes).toBe(resumoMes(doc, s.mes).folga)
  })
})
