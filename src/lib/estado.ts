/** Tudo o que a app mostra é derivado dos registos. Nenhum saldo é guardado, por isso apagar um registo desfaz o seu efeito. */
import { calcularFase, calcularFolga, cartaoMensal, ordenadoLiquido, prestacaoDe, projetar, simularAporte, somaDivisao, type DividaCalc } from './calculo'
import { arred, diaDoMes, difMeses, mesDe, somaMeses } from './formato'
import { ENTRADAS_BASE, type Categoria, type Destino, type Divida, type Documento, type Entrada, type Fonte, type Regular, type TipoCarteira } from './tipos'

export const vivos = <T extends { apagado?: boolean }>(l: T[]) => l.filter((x) => !x.apagado)
const soma = <T,>(l: T[], f: (x: T) => number) => arred(l.reduce((s, x) => s + f(x), 0))

export const CARTEIRA_DO_DESTINO: Record<Exclude<Destino, 'amortizar'>, TipoCarteira> = {
  poupanca: 'fundo_emergencia', investir: 'investimento', lazer: 'lazer', margem: 'reserva_irs',
}

// ---------- Dívidas ----------
export interface LinhaHistorico {
  id: string; data: string; tipo: string; valor: number; origem: 'despesa' | 'comissao' | 'folga' | 'manual'
  /** Parte da prestação que foram juros: não abate à dívida. */
  juros?: number
}
/**
 * Prestações pagas até este dia abatem-se por inteiro, como antes de a app contar os juros.
 * Assim os saldos e os acertos já feitos não mudam: os juros só se descontam nas prestações seguintes.
 */
export const INICIO_JUROS_PRESTACOES = '2026-12-21'
export function historicoDivida(doc: Documento, id: string): LinhaHistorico[] {
  const l: LinhaHistorico[] = []
  for (const d of vivos(doc.despesas)) if (d.dividaId === id) l.push({ id: d.id, data: d.data, tipo: 'Prestação normal', valor: d.valor, origem: 'despesa' })
  for (const c of vivos(doc.comissoes)) for (const a of c.aplicacoes) if (a.dividaId === id) l.push({ id: c.id, data: c.data, tipo: 'Amortização extra (comissão)', valor: a.valor, origem: 'comissao' })
  for (const f of vivos(doc.fechos)) for (const a of f.aplicacoes) if (a.dividaId === id) l.push({ id: f.id, data: f.data, tipo: 'Amortização extra (folga)', valor: a.valor, origem: 'folga' })
  for (const m of vivos(doc.movimentosDivida)) if (m.dividaId === id)
    l.push({ id: m.id, data: m.data, valor: m.valor, origem: 'manual', tipo: { extra: 'Amortização extra', atraso: 'Atraso regularizado', acerto: 'Acerto de saldo' }[m.tipo] })
  // Juros: de cada prestação, o banco fica primeiro com os juros do mês sobre o que falta pagar; só o resto abate à dívida.
  const d = doc.dividas.find((x) => x.id === id)
  if (d?.taxaJuros) {
    const corte = vivos(doc.movimentosDivida).filter((m) => m.dividaId === id && m.tipo === 'acerto').reduce((c, m) => (m.data > c ? m.data : c), INICIO_JUROS_PRESTACOES)
    let saldo = d.saldoInicial
    for (const h of [...l].sort((a, b) => a.data.localeCompare(b.data) || (a.origem === 'despesa' ? -1 : 0) - (b.origem === 'despesa' ? -1 : 0))) {
      if (h.origem === 'despesa' && h.data > corte) h.juros = arred(Math.min(h.valor, Math.max(0, saldo) * d.taxaJuros / 1200))
      saldo -= h.valor - (h.juros ?? 0)
    }
  }
  return l.sort((a, b) => b.data.localeCompare(a.data))
}
export const dividasAtivas = (doc: Documento) => vivos(doc.dividas).filter((d) => d.ativa).sort((a, b) => a.prioridadeAmortizacao - b.prioridadeAmortizacao)

export function saldoDivida(doc: Documento, d: Divida, ateMes?: string): number {
  return Math.max(0, arred(d.saldoInicial - soma(historicoDivida(doc, d.id).filter((h) => !ateMes || mesDe(h.data) <= ateMes), (h) => h.valor - (h.juros ?? 0))))
}
export const atrasoAtual = (doc: Documento, d: Divida) =>
  Math.max(0, arred(d.emAtraso - soma(vivos(doc.movimentosDivida).filter((m) => m.dividaId === d.id && m.tipo === 'atraso'), (m) => m.valor)))
export const dividaTotal = (doc: Documento, ateMes?: string) => soma(dividasAtivas(doc), (d) => saldoDivida(doc, d, ateMes))
export const faseAtual = (doc: Documento) => calcularFase(dividaTotal(doc))

export const prestacaoPaga = (doc: Documento, dividaId: string, mes: string) =>
  vivos(doc.despesas).find((x) => x.dividaId === dividaId && (x.mesRegular ?? mesDe(x.data)) === mes)

export const dividasCalc = (doc: Documento): DividaCalc[] =>
  dividasAtivas(doc).map((d) => ({ id: d.id, saldo: saldoDivida(doc, d), prestacao: d.prestacaoMensal, prioridade: d.prioridadeAmortizacao, taxaJuros: d.taxaJuros }))

/** O que se pode amortizar: o saldo sem a prestação do mês, se ainda não foi paga. */
export const disponiveisParaAmortizar = (doc: Documento, mes: string): DividaCalc[] =>
  dividasCalc(doc).map((d) => ({ ...d, saldo: prestacaoPaga(doc, d.id, mes) ? d.saldo : arred(d.saldo - prestacaoDe(d)) }))

// ---------- Carteiras ----------
/** Saldos de hoje ou, com `ateMes`, do fim desse mês. */
/** Saldos das carteiras. `ateMes` pode ser um mês (AAAA-MM) ou um dia (AAAA-MM-DD), para o saldo no fim desse dia. */
export function saldosCarteiras(doc: Documento, ateMes?: string): Record<TipoCarteira, number> {
  const dentro = (data: string) => !ateMes || (ateMes.length === 10 ? data.slice(0, 10) <= ateMes : mesDe(data) <= ateMes)
  const ate = <T extends { data: string; apagado?: boolean }>(l: T[]) => vivos(l).filter((x) => dentro(x.data))
  const s = Object.fromEntries(doc.carteiras.map((c) => [c.id, c.saldoInicial])) as Record<TipoCarteira, number>
  const receber = (d: Record<Destino, number>) => {
    s.principal -= somaDivisao(d)
    for (const [k, c] of Object.entries(CARTEIRA_DO_DESTINO)) s[c] += d[k as Destino]
  }
  for (const e of ate(doc.entradas)) if (!e.previsto) s[e.carteiraDestino] += e.valorLiquido
  for (const d of ate(doc.despesas)) s[d.carteiraOrigem] -= d.valor
  for (const c of ate(doc.comissoes)) {
    s.principal += c.valorLiquidoRecebido
    receber(c.divisao)
    for (const o of (c.anulacao && dentro(c.anulacao.data) ? c.anulacao.origens : [])) s[o.carteira] -= o.valor
  }
  for (const f of ate(doc.fechos)) receber(f.divisao)
  for (const t of ate(doc.transferencias)) { s[t.de] -= t.valor; s[t.para] += t.valor }
  for (const m of ate(doc.movimentosDivida)) if (m.carteiraOrigem && m.tipo !== 'acerto') s[m.carteiraOrigem] -= m.valor
  for (const k of Object.keys(s) as TipoCarteira[]) s[k] = arred(s[k])
  return s
}

// ---------- Pagamentos regulares ----------
export function aplicaNoMes(r: Regular, mes: string): boolean {
  if (!r.ativo || mes < mesDe(r.dataInicio) || (r.dataFim && mes > mesDe(r.dataFim))) return false
  const n = difMeses(mesDe(r.dataInicio), mes)
  return r.frequencia === 'mensal' || n % (r.frequencia === 'trimestral' ? 3 : 12) === 0
}
/** Peso médio por mês: um pagamento anual conta um doze avos. */
export const mediaMensal = (l: Regular[]) => soma(l, (r) => r.valor / { mensal: 1, trimestral: 3, anual: 12 }[r.frequencia])
export interface PagamentoMes { regular: Regular; valor: number; data: string | null; pago?: { despesaId: string; data: string } }
/** Pagamentos previstos do mês. As prestações seguem o saldo da dívida e desaparecem quando ela acaba. */
export function pagamentosDoMes(doc: Documento, mes: string): PagamentoMes[] {
  const l: PagamentoMes[] = []
  for (const regular of vivos(doc.regulares)) {
    if (!aplicaNoMes(regular, mes)) continue
    const desp = vivos(doc.despesas).find((d) => d.regularId === regular.id && d.mesRegular === mes)
    let valor = desp ? desp.valor : regular.valor
    if (regular.dividaId && !desp) {
      const d = doc.dividas.find((x) => x.id === regular.dividaId)
      if (!d || d.apagado || !d.ativa) continue
      valor = prestacaoDe({ saldo: saldoDivida(doc, d), prestacao: d.prestacaoMensal })
      if (valor <= 0) continue
    }
    l.push({ regular, valor, data: regular.diaDoMes ? diaDoMes(mes, regular.diaDoMes) : null, pago: desp && { despesaId: desp.id, data: desp.data } })
  }
  return l.sort((a, b) => (a.data ?? '9').localeCompare(b.data ?? '9'))
}

/** Conta com data de pagamento já passada e ainda por pagar. */
export const emAtraso = (p: PagamentoMes, hojeIso: string) => !p.pago && !p.regular.orcamento && !!p.data && p.data < hojeIso

// ---------- Mês ----------
export const CATEGORIAS: Record<Categoria, string> = {
  renda: 'Renda', alimentacao: 'Alimentação', servicos: 'Água, luz e internet', transportes: 'Transportes',
  lazer: 'Lazer', saude: 'Saúde', outras: 'Outras', dividas: 'Prestações de dívidas',
}
/** Só conta o que sai da conta principal e do cartão: gastar do lazer já foi descontado na divisão. */
const doOrcamento = (c: TipoCarteira) => c === 'principal' || c === 'cartao_refeicao'
export const despesasDoMes = (doc: Documento, mes: string) => vivos(doc.despesas).filter((d) => (d.mesRegular ?? mesDe(d.data)) === mes)

export interface ResumoMes {
  mes: string; ordenado: number; cartao: number; rendimentoEstimado: boolean; planeadas: number; reais: number
  /** Parte do cartão refeição que paga comida prevista (ou já gasta). O resto fica no cartão: não se divide nem amortiza. */
  cartaoNaFolga: number; cartaoNaFolgaReal: number
  /** Contas do mês (sem prestações) que ainda faltam pagar, com o que resta dos limites de gasto. */
  porPagarContas: number
  prestacoes: number; folga: number; folgaReal: number; coberto: number; defice: number
}
// ---------- Rendimentos previstos ----------
const BASE_FONTE = new Set<Fonte['tipo']>(['ordenado', 'pensao', 'recibos_verdes', 'outro'])
const numMes = (mes: string) => Number(mes.slice(5, 7))
/** Fontes que pagam o mês: as que chegam no fim do mês anterior contam para o seguinte. */
export const fontesDoMes = (doc: Documento, mes: string) => vivos(doc.fontes).filter((f) => {
  const chega = f.pagaMesSeguinte ? somaMeses(mes, -1) : mes
  return !f.meses.length || f.meses.includes(numMes(chega))
})
/** Ordenado e cartão previstos. Sem fontes registadas, usa as definições da Folga original (bruto, Segurança Social e subsídio por dia). */
export function rendimentoPrevisto(doc: Documento, mes: string): { base: number; cartao: number } {
  if (!vivos(doc.fontes).length) return { base: ordenadoLiquido(doc.config), cartao: cartaoMensal(doc.config) }
  const f = fontesDoMes(doc, mes)
  const duo = soma(vivos(doc.fontes).filter((x) => x.duodecimos && (x.tipo === 'subsidio_ferias' || x.tipo === 'subsidio_natal')), (x) => x.valor / 12)
  return {
    base: arred(soma(f.filter((x) => BASE_FONTE.has(x.tipo)), (x) => x.valor) + duo),
    cartao: soma(f.filter((x) => x.tipo === 'subsidio_refeicao'), (x) => x.valor),
  }
}
/** Subsídios que chegam este mês por inteiro (não em duodécimos). */
export const subsidiosDoMes = (doc: Documento, mes: string) =>
  vivos(doc.fontes).filter((f) => (f.tipo === 'subsidio_ferias' || f.tipo === 'subsidio_natal') && !f.duodecimos && f.meses.includes(numMes(mes)))

/** Um extra que a pessoa decidiu usar no próprio mês. Na Folga original, os rendimentos extra na conta principal contam sempre. */
export const extraParaOMes = (e: Entrada) => !e.previsto && e.carteiraDestino === 'principal' && !ENTRADAS_BASE.includes(e.tipo) && e.tipo !== 'subsidio_refeicao' &&
  (e.usoExtra ? e.usoExtra === 'mes' : e.tipo === 'extra' || e.tipo === 'outro')

export function resumoMes(doc: Documento, mes: string): ResumoMes {
  const ent = vivos(doc.entradas).filter((e) => e.mesOrcamento === mes)
  const ord = ent.filter((e) => ENTRADAS_BASE.includes(e.tipo)), sub = ent.filter((e) => e.tipo === 'subsidio_refeicao')
  const prev = rendimentoPrevisto(doc, mes)
  const ordenado = ord.length ? soma(ord, (e) => e.valorLiquido) : prev.base
  const cartao = sub.length ? soma(sub, (e) => e.valorLiquido) : prev.cartao
  const pag = pagamentosDoMes(doc, mes)
  const planeadas = soma(pag.filter((p) => !p.regular.dividaId), (p) => p.valor)
  const prestacoes = soma(pag.filter((p) => p.regular.dividaId), (p) => p.valor)
  const desp = despesasDoMes(doc, mes).filter((d) => d.categoria !== 'dividas' && doOrcamento(d.carteiraOrigem))
  const reais = soma(desp, (d) => d.valor)
  // «Despesas reais» a meio do mês: o que já saiu mais o que ainda falta pagar, para não dividir o dinheiro da renda.
  const porPagarContas = soma(pag.filter((p) => !p.pago && !p.regular.dividaId), (p) => (p.regular.orcamento ? Math.max(0, p.valor - gastoDoTeto(doc, p.regular, mes)) : p.valor))
  const alimPrevista = soma(pag.filter((p) => !p.regular.dividaId && p.regular.categoria === 'alimentacao'), (p) => p.valor)
  const alimReal = arred(soma(desp.filter((d) => d.categoria === 'alimentacao'), (d) => d.valor) +
    soma(pag.filter((p) => !p.pago && !p.regular.dividaId && p.regular.categoria === 'alimentacao'), (p) => (p.regular.orcamento ? Math.max(0, p.valor - gastoDoTeto(doc, p.regular, mes)) : p.valor)))
  const cartaoNaFolga = Math.min(cartao, alimPrevista), cartaoNaFolgaReal = Math.min(cartao, alimReal)
  const folga = calcularFolga({ ordenado, cartao: cartaoNaFolga, despesas: planeadas, prestacoes })
  const folgaReal = calcularFolga({ ordenado, cartao: cartaoNaFolgaReal, despesas: arred(reais + porPagarContas), prestacoes })
  const coberto = arred(
    soma(vivos(doc.comissoes).filter((c) => c.cobertura?.mes === mes), (c) => c.cobertura!.valor) +
    soma(vivos(doc.transferencias).filter((t) => t.mesCoberto === mes), (t) => t.valor) +
    soma(ent.filter(extraParaOMes), (e) => e.valorLiquido))
  return {
    mes, ordenado, cartao, cartaoNaFolga, cartaoNaFolgaReal, porPagarContas, planeadas, reais, prestacoes, folga, folgaReal, coberto,
    rendimentoEstimado: !ord.length || (!sub.length && prev.cartao > 0) || [...ord, ...sub].some((e) => e.previsto),
    defice: folga < 0 ? Math.max(0, arred(-folga - coberto)) : 0,
  }
}
/** Mês que o dinheiro atual está a pagar. Antes do arranque é sempre o primeiro mês do plano. */
export const mesCorrente = (doc: Documento, hojeIso: string) => (mesDe(hojeIso) < doc.config.mesInicio ? doc.config.mesInicio : mesDe(hojeIso))

/** Orçamento por categoria a partir dos pagamentos regulares. */
export function orcamentoPorCategoria(doc: Documento, mes: string): { categoria: Categoria; orcado: number; gasto: number }[] {
  const pag = pagamentosDoMes(doc, mes), desp = despesasDoMes(doc, mes)
  return (Object.keys(CATEGORIAS) as Categoria[]).map((categoria) => ({
    categoria,
    orcado: soma(pag.filter((p) => p.regular.categoria === categoria), (p) => p.valor),
    gasto: soma(desp.filter((d) => d.categoria === categoria), (d) => d.valor),
  })).filter((x) => x.orcado || x.gasto)
}

/** Gasto que conta para um teto mensal. "Outras" recebe também as categorias que não têm pagamento ou teto próprio. */
export function gastoDoTeto(doc: Documento, r: Regular, mes: string): number {
  const comTeto = new Set(vivos(doc.regulares).filter((x) => aplicaNoMes(x, mes)).map((x) => x.categoria))
  return soma(despesasDoMes(doc, mes).filter((d) => doOrcamento(d.carteiraOrigem) && d.categoria !== 'dividas' &&
    (d.categoria === r.categoria || (r.categoria === 'outras' && !comTeto.has(d.categoria)))), (d) => d.valor)
}
export const faltaPagar = (doc: Documento, mes: string) =>
  soma(pagamentosDoMes(doc, mes).filter((p) => !p.pago), (p) => (p.regular.orcamento ? Math.max(0, p.valor - gastoDoTeto(doc, p.regular, mes)) : p.valor))

// ---------- Projeções ----------
/** O plano inicial: ordenado completo, despesas previstas e dívidas no arranque. É a lógica da folha de cálculo. */
export function projetarPlano(doc: Documento, comissao: number, meses = 12, semExtra = false) {
  const inicio = doc.config.mesInicio
  return projetar({
    inicio, meses, comissao, semExtra, regras: doc.regras,
    // O cartão refeição só conta até ao que está previsto gastar em comida: o resto não se pode amortizar nem poupar.
    rendimento: (m) => { const p = rendimentoPrevisto(doc, m); return p.base + Math.min(p.cartao, soma(vivos(doc.regulares).filter((r) => !r.dividaId && r.categoria === 'alimentacao' && aplicaNoMes(r, m)), (r) => r.valor)) },
    despesas: (m) => soma(vivos(doc.regulares).filter((r) => !r.dividaId && aplicaNoMes(r, m)), (r) => r.valor),
    dividas: dividasAtivas(doc).map((d) => ({ id: d.id, saldo: d.saldoInicial, prestacao: d.prestacaoMensal, prioridade: d.prioridadeAmortizacao, taxaJuros: d.taxaJuros })),
  })
}
/** A partir dos saldos de hoje. Se a folga deste mês já foi dividida, começa no mês seguinte. */
export function projetarDeHoje(doc: Documento, hojeIso: string, comissao: number, meses: number, semExtra = false) {
  const corrente = mesCorrente(doc, hojeIso)
  const fechado = vivos(doc.fechos).some((f) => f.mes === corrente)
  const inicio = fechado ? somaMeses(corrente, 1) : corrente
  const s = saldosCarteiras(doc)
  const jaPagas: Record<string, number> = {}
  for (const d of dividasAtivas(doc)) { const p = prestacaoPaga(doc, d.id, inicio); if (p) jaPagas[d.id] = p.valor }
  return projetar({
    inicio, meses, comissao, semExtra, jaPagas, regras: doc.regras,
    // Prestações do mês já fechado que ainda falta pagar contam como pagas antes de avançar.
    dividas: fechado ? disponiveisParaAmortizar(doc, corrente) : dividasCalc(doc),
    rendimento: (m) => { const r = resumoMes(doc, m); return r.ordenado + r.cartaoNaFolga },
    despesas: (m) => resumoMes(doc, m).planeadas,
    saldos: { poupanca: s.fundo_emergencia, investido: s.investimento, lazer: s.lazer, reserva: s.reserva_irs },
  })
}

const MESES_JUROS = { mensal: 1, trimestral: 3, semestral: 6, anual: 12 } as const
/** Cenário de quem põe `aporte` de lado por mês, a partir dos saldos de hoje. */
export function simularDeHoje(doc: Documento, hojeIso: string, aporte: number, pctDividas: number, meses: number, pagarDeUmaVez = false) {
  const corrente = mesCorrente(doc, hojeIso)
  const fechado = vivos(doc.fechos).some((f) => f.mes === corrente)
  const inicio = fechado ? somaMeses(corrente, 1) : corrente
  const s = saldosCarteiras(doc)
  const jaPagas: Record<string, number> = {}
  for (const d of dividasAtivas(doc)) { const p = prestacaoPaga(doc, d.id, inicio); if (p) jaPagas[d.id] = p.valor }
  return simularAporte({
    inicio, meses, aporte, pctDividas, pagarDeUmaVez, jaPagas,
    dividas: fechado ? disponiveisParaAmortizar(doc, corrente) : dividasCalc(doc),
    // O que se poupa de novo vai para o fundo de emergência («Guardado à parte» sem carteiras). Cada conta rende os seus juros.
    contas: (['fundo_emergencia', 'investimento'] as const).map((k) => {
      const j = doc.carteiras.find((c) => c.id === k && !c.apagado)?.juros
      return { saldo: Math.max(0, s[k]), juros: j && { taxaAnual: j.taxaAnual, retencao: j.retencao, meses: MESES_JUROS[j.periodicidade], proximo: j.proximo } }
    }),
  })
}
/**
 * O que sobra depois das contas e das prestações: no primeiro mês da simulação (o mesmo valor da folga no Início)
 * e em média nos próximos 12 meses, que contam com subsídios e com dívidas que acabam.
 */
export function sobraPrevista(doc: Documento, hojeIso: string) {
  const l = projetarDeHoje(doc, hojeIso, 0, 12, true)
  return { mes: l[0].mes, doMes: resumoMes(doc, l[0].mes).folga, media: soma(l, (x) => Math.max(0, x.folga)) / l.length }
}

// ---------- Modo simples ----------
export interface PodeGastar { valor: number; rendimento: number; extras: number; gasto: number; faltaPagar: number; estimado: boolean }
/** Quanto se pode gastar até ao fim do mês: o que entrou, menos o que já saiu e o que ainda falta pagar (contas e prestações). */
export function podeGastar(doc: Documento, mes: string): PodeGastar {
  const r = resumoMes(doc, mes)
  const rendimento = arred(r.ordenado + (doc.perfil.modulos.cartaoRefeicao ? r.cartao : 0))
  const extras = soma(vivos(doc.entradas).filter((e) => e.mesOrcamento === mes && extraParaOMes(e)), (e) => e.valorLiquido)
  const gasto = soma(despesasDoMes(doc, mes).filter((d) => doOrcamento(d.carteiraOrigem)), (d) => d.valor)
  const falta = faltaPagar(doc, mes)
  // Só falta registar o dinheiro quando falta o rendimento principal: o cartão refeição carrega sozinho e conta pelo previsto.
  const base = vivos(doc.entradas).filter((e) => e.mesOrcamento === mes && ENTRADAS_BASE.includes(e.tipo))
  const estimado = !base.length || base.some((e) => e.previsto)
  return { valor: arred(rendimento + extras - gasto - falta), rendimento, extras, gasto, faltaPagar: falta, estimado }
}

/** Dinheiro posto de parte, fora da conta principal e do cartão: fundo, investimento, lazer e reserva. */
export const guardadoAParte = (doc: Documento) => { const s = saldosCarteiras(doc); return arred(s.fundo_emergencia + s.investimento + s.lazer + s.reserva_irs) }

// ---------- Partes da app ----------
/** Carteiras que a pessoa usa: sem o módulo de carteiras só há a conta (e o cartão refeição, se o tiver). */
export function carteirasEmUso(doc: Documento, extra: TipoCarteira[] = []): TipoCarteira[] {
  const m = doc.perfil.modulos
  const todas: TipoCarteira[] = ['principal', 'cartao_refeicao', 'fundo_emergencia', 'investimento', 'lazer', 'reserva_irs']
  return todas.filter((k) => extra.includes(k) || k === 'principal' || (k === 'cartao_refeicao' ? m.cartaoRefeicao : m.carteiras))
}
/** Grupo de uma entrada nos filtros: rendimento do mês, comissões ou extras. */
export const grupoEntrada = (t: Entrada['tipo']): 'ordenado' | 'comissao' | 'extra' =>
  ENTRADAS_BASE.includes(t) || t === 'subsidio_refeicao' ? 'ordenado' : t === 'comissao' ? 'comissao' : 'extra'
