/** Juros das contas poupança: estimativa simples sobre o saldo de hoje, com o IRS retido pelo banco. */
import type { Documento, Juros, PeriodoJuros, TipoCarteira } from './tipos'
import { arred, diaDoMes, mesDe, somaMeses } from './formato'
import { gravar, lerDoc, novoId } from './armazem'
import { saldosCarteiras, vivos } from './estado'

export const MESES_DO_PERIODO: Record<PeriodoJuros, number> = { mensal: 1, trimestral: 3, semestral: 6, anual: 12 }
export const NOME_PERIODO: Record<PeriodoJuros, string> = { mensal: 'todos os meses', trimestral: 'de 3 em 3 meses', semestral: 'de 6 em 6 meses', anual: 'uma vez por ano' }
export const RETENCAO_PADRAO = 28

/** Juros de um período sobre um saldo: brutos, imposto retido e o que entra na conta. */
export function jurosDoPeriodo(saldo: number, j: Pick<Juros, 'taxaAnual' | 'periodicidade' | 'retencao'>) {
  const bruto = saldo > 0 ? arred((saldo * j.taxaAnual) / 100 * (MESES_DO_PERIODO[j.periodicidade] / 12)) : 0
  const imposto = arred((bruto * j.retencao) / 100)
  return { bruto, imposto, liquido: arred(bruto - imposto) }
}
/** Quanto rende num ano inteiro, já sem o IRS. */
export const jurosPorAno = (saldo: number, j: Pick<Juros, 'taxaAnual' | 'retencao'>) =>
  jurosDoPeriodo(saldo, { ...j, periodicidade: 'anual' }).liquido

/** Data seguinte de pagamento, mantendo o dia (31 passa a 30 ou 28 nos meses mais curtos). */
export function somarPeriodo(data: string, p: PeriodoJuros): string {
  return diaDoMes(somaMeses(mesDe(data), MESES_DO_PERIODO[p]), Number(data.slice(8, 10)))
}
/** Os juros já deviam ter entrado (a data passou). */
export const jurosEmFalta = (j: Juros, hojeIso: string) => j.proximo <= hojeIso

/** Juros já registados numa carteira num ano. */
export const jurosRecebidos = (doc: Documento, carteira: TipoCarteira, ano: string) =>
  arred(vivos(doc.entradas).filter((e) => e.tipo === 'juros' && e.carteiraDestino === carteira && !e.previsto && e.data.startsWith(ano)).reduce((s, e) => s + e.valorLiquido, 0))

/** Regista os juros que entraram e passa a data para o pagamento seguinte. */
export async function registarJuros(carteira: TipoCarteira, valor: number, data: string) {
  await gravar('entradas', { id: novoId(), tipo: 'juros', data, valorLiquido: valor, carteiraDestino: carteira, mesOrcamento: mesDe(data), descricao: 'Juros' })
  const c = lerDoc()?.carteiras.find((x) => x.id === carteira)
  if (!c?.juros) return
  let proximo = c.juros.proximo
  while (proximo <= data) proximo = somarPeriodo(proximo, c.juros.periodicidade)
  await gravar('carteiras', { ...c, juros: { ...c.juros, proximo } })
}

const DIA = 86400000
const somarDias = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DIA).toISOString().slice(0, 10)
/** Início do período que termina no próximo pagamento. */
export const inicioPeriodo = (j: Pick<Juros, 'proximo' | 'periodicidade'>) =>
  diaDoMes(somaMeses(mesDe(j.proximo), -MESES_DO_PERIODO[j.periodicidade]), Number(j.proximo.slice(8, 10)))

/**
 * Juros pelo saldo de cada dia, como os bancos fazem (base atual/365): soma, dia a dia, saldo × taxa ÷ 365,
 * desde o início do período até à véspera do pagamento. Os dias depois de hoje contam com o saldo de hoje.
 */
export function jurosDiarios(doc: Documento, carteira: TipoCarteira, j: Juros, hojeIso: string) {
  const inicio = inicioPeriodo(j)
  let soma = 0, dias = 0, previstos = 0
  const hojeSaldo = saldosCarteiras(doc, hojeIso)[carteira]
  for (let d = inicio; d < j.proximo; d = somarDias(d, 1)) {
    const futuro = d > hojeIso
    const saldo = futuro ? hojeSaldo : saldosCarteiras(doc, d)[carteira]
    if (saldo > 0) soma += (saldo * j.taxaAnual) / 100 / 365
    dias++; if (futuro) previstos++
  }
  const bruto = arred(soma), imposto = arred((bruto * j.retencao) / 100)
  return { bruto, imposto, liquido: arred(bruto - imposto), inicio, dias, previstos }
}
