import { expect, it } from 'vitest'
import { jurosDoPeriodo, jurosEmFalta, jurosPorAno, somarPeriodo } from '../src/lib/juros'

const j = { taxaAnual: 2.5, periodicidade: 'trimestral' as const, retencao: 28, proximo: '2027-03-31' }
it('juros de um trimestre, com IRS de 28%', () => {
  // 10 000 € × 2,5% × 3/12 = 62,50 € brutos; 17,50 € de IRS; 45,00 € líquidos
  expect(jurosDoPeriodo(10000, j)).toEqual({ bruto: 62.5, imposto: 17.5, liquido: 45 })
  expect(jurosPorAno(10000, j)).toBe(180)
})
it('saldo a zero ou negativo não rende', () => {
  expect(jurosDoPeriodo(0, j).liquido).toBe(0)
  expect(jurosDoPeriodo(-50, j).liquido).toBe(0)
})
it('a data seguinte mantém o dia e ajusta-se aos meses curtos', () => {
  expect(somarPeriodo('2027-01-31', 'mensal')).toBe('2027-02-28')
  expect(somarPeriodo('2027-03-31', 'trimestral')).toBe('2027-06-30')
  expect(somarPeriodo('2027-11-15', 'semestral')).toBe('2028-05-15')
  expect(somarPeriodo('2028-02-29', 'anual')).toBe('2029-02-28')
})
it('avisa só quando a data chega', () => {
  expect(jurosEmFalta(j, '2027-03-30')).toBe(false)
  expect(jurosEmFalta(j, '2027-03-31')).toBe(true)
})
