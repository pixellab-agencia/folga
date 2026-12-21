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

import { jurosDiarios } from '../src/lib/juros'
import { documentoVazio } from '../src/lib/padroes'
import type { Documento, Juros } from '../src/lib/tipos'
const comFundo = (saldo: number): Documento => { const d = documentoVazio('2027-01'); return { ...d, carteiras: d.carteiras.map((c) => c.id === 'fundo_emergencia' ? { ...c, saldoInicial: saldo } : c) } }
const mensal: Juros = { taxaAnual: 2.5, periodicidade: 'mensal', retencao: 28, proximo: '2027-02-01' }
it('500 € a 2,5% durante janeiro (31 dias, base 365)', () => {
  // 500 × 2,5% × 31/365 = 1,06 € brutos; 0,30 € de IRS; 0,76 € líquidos
  expect(jurosDiarios(comFundo(500), 'fundo_emergencia', mensal, '2027-02-05')).toMatchObject({ bruto: 1.06, imposto: 0.3, liquido: 0.76, inicio: '2027-01-01', dias: 31, previstos: 0 })
})
it('um depósito a meio do mês conta só a partir desse dia', () => {
  const d = comFundo(500)
  d.entradas = [{ id: 'e', upd: 1, tipo: 'outro', data: '2027-01-16', valorLiquido: 300, carteiraDestino: 'fundo_emergencia', mesOrcamento: '2027-01', descricao: '' }]
  // 15 dias com 500 € e 16 dias com 800 €: 0,5137 + 0,8767 = 1,39 € brutos; 1,00 € líquidos
  expect(jurosDiarios(d, 'fundo_emergencia', mensal, '2027-02-05')).toMatchObject({ bruto: 1.39, liquido: 1 })
})
it('os dias que ainda não passaram contam com o saldo de hoje', () => {
  const d = comFundo(500)
  d.entradas = [{ id: 'e', upd: 1, tipo: 'outro', data: '2027-01-16', valorLiquido: 300, carteiraDestino: 'fundo_emergencia', mesOrcamento: '2027-01', descricao: '' }]
  expect(jurosDiarios(d, 'fundo_emergencia', mensal, '2027-01-20')).toMatchObject({ bruto: 1.39, previstos: 11 })
})
