import { DESTINOS, type Aplicacao, type Destino, type Divisao, type Fase, type Regras, type TabelaRegras } from './tipos'
import { arred, difMeses, mesDe, somaMeses } from './formato'

/** Dívida tal como entra num cálculo. `saldo` já é o saldo no momento. */
export interface DividaCalc { id: string; saldo: number; prestacao: number; prioridade: number; taxaJuros?: number }

const ZERO: Divisao = { amortizar: 0, poupanca: 0, investir: 0, lazer: 0, margem: 0 }
export const somaDivisao = (d: Divisao) => DESTINOS.reduce((s, k) => s + d[k], 0)

export const calcularFase = (dividaTotal: number): Fase => (dividaTotal > 0.005 ? 1 : 2)

export const validarPercentagens = (d: Divisao): string | null => {
  if (DESTINOS.some((k) => !Number.isFinite(d[k]) || d[k] < 0)) return 'As percentagens não podem ser negativas.'
  const soma = Math.round(somaDivisao(d) * 100) / 100
  return soma === 100 ? null : `As percentagens somam ${String(soma).replace('.', ',')}%, têm de somar 100%.`
}

/** Reparte o valor pelas percentagens. Em cêntimos, o resto vai para as partes com maior fração, para a soma bater certo. */
export function repartir(valor: number, pcts: Divisao, exato = false): Divisao {
  if (exato) return Object.fromEntries(DESTINOS.map((k) => [k, (valor * pcts[k]) / 100])) as Divisao
  const total = Math.round(valor * 100)
  const partes = DESTINOS.map((k) => {
    const bruto = Math.round(total * pcts[k] * 1e4) / 1e6
    return { k, int: Math.floor(bruto), resto: bruto - Math.floor(bruto) }
  })
  let falta = total - partes.reduce((s, p) => s + p.int, 0)
  for (const p of [...partes].sort((a, b) => b.resto - a.resto)) {
    if (falta <= 0) break
    p.int++; falta--
  }
  return Object.fromEntries(partes.map((p) => [p.k, p.int / 100])) as Divisao
}

/** Aplica uma amortização por ordem de prioridade. `saldo` deve vir já sem a prestação normal do mês. */
export function aplicarAmortizacao(valor: number, dividas: DividaCalc[], exato = false): { aplicacoes: Aplicacao[]; excedente: number } {
  const r = exato ? (n: number) => n : arred
  let resta = valor
  const aplicacoes: Aplicacao[] = []
  for (const d of [...dividas].sort((a, b) => a.prioridade - b.prioridade)) {
    const v = r(Math.min(resta, Math.max(0, d.saldo)))
    if (v > 0) { aplicacoes.push({ dividaId: d.id, valor: v }); resta = r(resta - v) }
  }
  return { aplicacoes, excedente: resta > 1e-9 ? resta : 0 }
}

export interface ResultadoDivisao { fase: Fase; divisao: Divisao; aplicacoes: Aplicacao[]; excedente: number }

/** Divide uma folga ou comissão. `disponiveis` são as dívidas depois da prestação do mês. */
export function dividir(valor: number, tabela: TabelaRegras, fase: Fase, disponiveis: DividaCalc[], exato = false): ResultadoDivisao {
  if (valor <= 0) return { fase, divisao: { ...ZERO }, aplicacoes: [], excedente: 0 }
  const divisao = repartir(valor, fase === 1 ? tabela.fase1 : tabela.fase2, exato)
  const { aplicacoes, excedente } = aplicarAmortizacao(divisao.amortizar, disponiveis, exato)
  const r = exato ? (n: number) => n : arred
  divisao.amortizar = r(divisao.amortizar - excedente)
  divisao.poupanca = r(divisao.poupanca + excedente)
  return { fase, divisao, aplicacoes, excedente }
}

export const divisaoCerta = (valor: number, d: Divisao) => Math.abs(somaDivisao(d) - valor) <= 0.01 + 1e-9

export const prestacaoDe = (d: Pick<DividaCalc, 'saldo' | 'prestacao'>) => Math.max(0, Math.min(d.prestacao, d.saldo))

export const ordenadoLiquido = (c: { salarioBruto: number; descontoSS: number }) => arred(c.salarioBruto * (1 - c.descontoSS / 100))
export const cartaoMensal = (c: { subsidioDia: number; diasTrabalho: number }) => arred(c.subsidioDia * c.diasTrabalho)

export const calcularFolga = (p: { ordenado: number; cartao: number; despesas: number; prestacoes: number }) =>
  arred(p.ordenado + p.cartao - p.despesas - p.prestacoes)

export interface LinhaProjecao {
  mes: string; fase: Fase; folga: number; prestacoes: number; divida: number; dividas: Record<string, number>
  /** Saldos acumulados no fim do mês. */
  poupanca: number; investido: number; lazer: number; reserva: number; defice: number
}
export interface ParametrosProjecao {
  inicio: string; meses: number; rendimento: (mes: string) => number; despesas: (mes: string) => number
  dividas: DividaCalc[]; regras: Regras; comissao: number
  saldos?: { poupanca: number; investido: number; lazer: number; reserva: number }
  /** Sem amortizações extra: só as prestações normais. */
  semExtra?: boolean
  /** Prestações do primeiro mês que já foram pagas e descontadas no saldo. */
  jaPagas?: Record<string, number>
}

/** Simulação mês a mês, sem arredondar a meio (como na folha de cálculo). Arredonda-se só ao mostrar. */
export function projetar(p: ParametrosProjecao): LinhaProjecao[] {
  let dividas = p.dividas.map((d) => ({ ...d }))
  const s = { poupanca: 0, investido: 0, lazer: 0, reserva: 0, ...p.saldos }
  let defice = 0
  const linhas: LinhaProjecao[] = []
  for (let i = 0; i < p.meses; i++) {
    const mes = somaMeses(p.inicio, i)
    const fase = calcularFase(dividas.reduce((t, d) => t + d.saldo, 0))
    if (i > 0) dividas = dividas.map((d) => ({ ...d, saldo: d.saldo * (1 + (d.taxaJuros ?? 0) / 1200) }))
    const pagas = i === 0 ? p.jaPagas ?? {} : {}
    const prestacoes = dividas.reduce((t, d) => t + (pagas[d.id] ?? prestacaoDe(d)), 0)
    dividas = dividas.map((d) => (d.id in pagas ? d : { ...d, saldo: d.saldo - prestacaoDe(d) }))
    const folga = p.rendimento(mes) - p.despesas(mes) - prestacoes
    if (folga < 0) defice += -folga

    for (const [valor, tabela] of [[folga, p.regras.folga], [p.comissao, p.regras.comissoes]] as const) {
      if (valor <= 0) continue
      const { divisao, aplicacoes } = dividir(valor, tabela, fase, p.semExtra ? [] : dividas, true)
      for (const a of aplicacoes) dividas = dividas.map((d) => (d.id === a.dividaId ? { ...d, saldo: d.saldo - a.valor } : d))
      s.poupanca += divisao.poupanca
      s.investido += divisao.investir
      s.lazer += divisao.lazer
      s.reserva += divisao.margem
    }
    dividas = dividas.map((d) => ({ ...d, saldo: d.saldo < 0.005 ? 0 : d.saldo }))
    linhas.push({
      mes, fase, folga, prestacoes, defice, ...s,
      divida: dividas.reduce((t, d) => t + d.saldo, 0),
      dividas: Object.fromEntries(dividas.map((d) => [d.id, d.saldo])),
    })
  }
  return linhas
}

export const mesDividaZero = (l: LinhaProjecao[]) => l.find((x) => x.divida <= 0.005)?.mes ?? null
export const mesDaMeta = (l: LinhaProjecao[], meta: number) => l.find((x) => x.poupanca >= meta - 0.005)?.mes ?? null
export type { Destino }

// ---------- Cenários: quanto se põe de lado por mês ----------
export interface LinhaAporte {
  mes: string; divida: number; poupado: number
  /** Juros pagos nas dívidas, acumulados. */
  juros: number
  /** Juros recebidos nas contas poupança, já sem o IRS, acumulados. */
  jurosGanhos: number
  /** Dívidas pagas de uma vez neste mês, com o dinheiro poupado. */
  pagasDeUmaVez: Aplicacao[]
}
/** Uma conta onde se poupa. Com `juros`, rende à taxa anual e o banco paga-os de `meses` em `meses`, a começar em `proximo`. */
export interface ContaPoupanca { saldo: number; juros?: { taxaAnual: number; retencao: number; meses: number; proximo: string } }
export interface ParametrosAporte {
  inicio: string; meses: number; dividas: DividaCalc[]
  /** O dinheiro extra posto de lado por mês, além das contas e das prestações normais. */
  aporte: number
  /** Parte do aporte que vai para as dívidas, em %. O resto é poupado. */
  pctDividas: number
  /** Poupa tudo e, quando a poupança chega ao saldo de uma dívida, paga-a de uma vez (por ordem de prioridade). */
  pagarDeUmaVez?: boolean
  /** Contas onde já há dinheiro poupado. O que se poupa de novo vai para a primeira. */
  contas?: ContaPoupanca[]
  /** Prestações do primeiro mês que já foram pagas e descontadas no saldo. */
  jaPagas?: Record<string, number>
}

/**
 * Simula mês a mês o dinheiro posto de lado: as prestações normais são pagas, o aporte divide-se entre amortizar e poupar.
 * Quando uma dívida acaba, a prestação dela junta-se ao aporte. Sem dívidas, tudo é poupado.
 */
export function simularAporte(p: ParametrosAporte): LinhaAporte[] {
  let dividas = p.dividas.map((d) => ({ ...d, saldo: Math.max(0, d.saldo) }))
  const contas = (p.contas?.length ? p.contas : [{ saldo: 0 }]).map((c) => ({ ...c, saldo: Math.max(0, c.saldo), porPagar: 0 }))
  let juros = 0, jurosGanhos = 0
  const linhas: LinhaAporte[] = []
  for (let i = 0; i < p.meses; i++) {
    const pagas = i === 0 ? p.jaPagas ?? {} : {}
    const mes = somaMeses(p.inicio, i)
    // Juros da poupança: correm todos os meses sobre o saldo e entram na conta, já sem o IRS, quando o banco paga.
    for (const c of contas) {
      if (!c.juros || c.juros.taxaAnual <= 0) continue
      c.porPagar += c.saldo * c.juros.taxaAnual / 1200
      const d = difMeses(mesDe(c.juros.proximo), mes)
      if (((d % c.juros.meses) + c.juros.meses) % c.juros.meses === 0) {
        const liquido = c.porPagar * (1 - c.juros.retencao / 100)
        c.saldo += liquido; jurosGanhos += liquido; c.porPagar = 0
      }
    }
    if (i > 0) dividas = dividas.map((d) => { const j = d.saldo * (d.taxaJuros ?? 0) / 1200; juros += j; return { ...d, saldo: d.saldo + j } })
    let livre = 0
    dividas = dividas.map((d) => {
      if (d.id in pagas) return d
      const paga = prestacaoDe(d)
      livre += Math.max(0, d.prestacao - paga)
      return { ...d, saldo: d.saldo - paga }
    })
    const pote = Math.max(0, p.aporte) + livre
    const paraDividas = !p.pagarDeUmaVez && dividas.some((d) => d.saldo > 0.005) ? pote * Math.min(100, Math.max(0, p.pctDividas)) / 100 : 0
    const { aplicacoes, excedente } = aplicarAmortizacao(paraDividas, dividas, true)
    for (const a of aplicacoes) dividas = dividas.map((d) => (d.id === a.dividaId ? { ...d, saldo: d.saldo - a.valor } : d))
    dividas = dividas.map((d) => ({ ...d, saldo: d.saldo < 0.005 ? 0 : d.saldo }))
    contas[0].saldo += pote - paraDividas + excedente
    const pagasDeUmaVez: Aplicacao[] = []
    if (p.pagarDeUmaVez) for (const d of [...dividas].sort((a, b) => a.prioridade - b.prioridade)) {
      if (d.saldo <= 0.005 || contas.reduce((t, c) => t + c.saldo, 0) < d.saldo - 0.005) continue
      let falta = d.saldo
      for (const c of contas) { const v = Math.min(c.saldo, falta); c.saldo -= v; falta -= v }
      pagasDeUmaVez.push({ dividaId: d.id, valor: d.saldo })
      dividas = dividas.map((x) => (x.id === d.id ? { ...x, saldo: 0 } : x))
    }
    linhas.push({ mes, divida: dividas.reduce((t, d) => t + d.saldo, 0), poupado: contas.reduce((t, c) => t + c.saldo, 0), juros, jurosGanhos, pagasDeUmaVez })
  }
  return linhas
}
