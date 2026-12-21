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
    const l = simularAporte({ inicio: '2027-01', meses: 12, dividas: [], aporte: 150, pctDividas: 60, poupado: 500 })
    expect(l[11].poupado).toBe(500 + 150 * 12)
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
