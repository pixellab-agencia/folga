/** Ações partilhadas pelo modo simples, pelo assistente e pelo modo normal. */
import { apagar, gravar, lerDoc, novoId } from './armazem'
import { aplicarAmortizacao, prestacaoDe } from './calculo'
import { CARTEIRA_DO_DESTINO, dividasAtivas, dividasCalc, mesCorrente, pagamentosDoMes, saldoDivida, type PagamentoMes } from './estado'
import { arred, hoje, mesDe, nomeMes, somaMeses } from './formato'
import { perguntaOrdenado } from './lembretes'
import { ENTRADAS_BASE, type Aplicacao, type Categoria, type Destino, type Divida, type Divisao, type Documento, type TipoCarteira, type TipoEntrada, type UsoExtra } from './tipos'

export const NOME_ENTRADA: Record<TipoEntrada, string> = {
  ordenado: 'Ordenado', pensao: 'Pensão', recibos_verdes: 'Recibos verdes', subsidio_ferias: 'Subsídio de férias', subsidio_natal: 'Subsídio de Natal',
  horas_extra: 'Horas extra', comissao: 'Comissão', premio: 'Prémio', subsidio_refeicao: 'Subsídio de refeição', extra: 'Rendimento extra', outro: 'Outro', juros: 'Juros',
}
/** O rendimento principal de cada modelo. */
export const tipoBase = (doc: Documento): TipoEntrada => (doc.perfil.modelo === 'reformado' ? 'pensao' : doc.perfil.modelo === 'recibos_verdes' ? 'recibos_verdes' : 'ordenado')

/** O ordenado recebido depois do dia 10 paga o mês seguinte; o que chega nos primeiros dias paga o próprio mês. */
export const mesQuePaga = (tipo: TipoEntrada, data: string) =>
  (tipo === 'ordenado' || tipo === 'pensao' || tipo === 'subsidio_refeicao') && Number(data.slice(8, 10)) > 10 ? somaMeses(mesDe(data), 1) : mesDe(data)

export async function marcarPago(p: PagamentoMes, mes: string, valor = p.valor) {
  const r = p.regular
  await gravar('despesas', { id: novoId(), data: hoje(), valor, categoria: r.categoria, descricao: r.nome, carteiraOrigem: 'principal', regularId: r.id, mesRegular: mes, dividaId: r.dividaId })
}
export const porPagar = (doc: Documento, mes: string) => pagamentosDoMes(doc, mes).filter((p) => !p.pago && !p.regular.orcamento)

/** Categorias do modo simples: palavras do dia a dia, ligadas às categorias da app. */
export const GASTOS: [string, Categoria][] = [['Mercearia', 'alimentacao'], ['Farmácia', 'saude'], ['Casa', 'servicos'], ['Transportes', 'transportes'], ['Família', 'outras'], ['Outro', 'outras']]

export async function registarGasto(valor: number, nome: string, categoria: Categoria) {
  const doc = lerDoc()!
  const cartao = categoria === 'alimentacao' && doc.perfil.modulos.cartaoRefeicao && doc.fontes.some((f) => f.tipo === 'subsidio_refeicao' && !f.apagado)
  await gravar('despesas', { id: novoId(), data: hoje(), valor, categoria, descricao: nome, carteiraOrigem: cartao ? 'cartao_refeicao' : 'principal' })
}

/** Mês que um dinheiro recebido hoje vai pagar, como em `registarRecebido`. */
export function mesDoRecebido(doc: Documento, tipo: TipoEntrada, data = hoje()): string {
  const base = tipo === tipoBase(doc) || tipo === 'subsidio_refeicao'
  const [ano, mm, dia] = data.split('-').map(Number)
  const perguntado = tipo === tipoBase(doc) ? perguntaOrdenado(doc, { ano, mes: mm, dia }) : null
  return perguntado ?? (base ? mesQuePaga(tipo, data) : mesCorrente(doc, data))
}
/** O ordenado (ou o cartão) que já foi registado para esse mês, para não o contar duas vezes. */
export const jaRegistado = (doc: Documento, tipo: TipoEntrada, mes: string) =>
  doc.entradas.find((e) => !e.apagado && !e.previsto && e.tipo === tipo && e.mesOrcamento === mes)
/** Nome de um rendimento do mês, pelo mês que paga: o mesmo nome em todo o lado. */
export const nomeRendimento = (tipo: TipoEntrada, mes: string) => `${NOME_ENTRADA[tipo]} para ${nomeMes(mes)}`

/** Regista dinheiro recebido. Para um extra, `uso` diz se se guarda, se paga o crédito mais depressa ou se fica para gastar este mês. */
export async function registarRecebido(tipo: TipoEntrada, valor: number, uso?: UsoExtra, data = hoje(), mes?: string) {
  const doc = lerDoc()!
  const base = tipo === tipoBase(doc) || tipo === 'subsidio_refeicao'
  const id = novoId()
  // Se a app está a perguntar pelo ordenado, a resposta fica nesse mês, mesmo que chegue noutro dia que não o habitual.
  const mesOrcamento = mes ?? mesDoRecebido(doc, tipo, data)
  // Uma previsão do mesmo rendimento passa a ser o valor recebido, em vez de contar duas vezes.
  const previsto = base ? doc.entradas.find((e) => !e.apagado && e.previsto && e.tipo === tipo && e.mesOrcamento === mesOrcamento) : undefined
  if (previsto) {
    await gravar('entradas', { ...previsto, data, valorLiquido: valor, previsto: undefined })
    return { mes: mesOrcamento, id: previsto.id }
  }
  await gravar('entradas', {
    id, tipo, data, valorLiquido: valor, mesOrcamento, descricao: base ? nomeRendimento(tipo, mesOrcamento) : NOME_ENTRADA[tipo],
    carteiraDestino: tipo === 'subsidio_refeicao' ? 'cartao_refeicao' : uso === 'guardar' ? 'fundo_emergencia' : 'principal',
    usoExtra: base ? undefined : uso ?? 'mes',
  })
  if (!base && uso === 'credito') {
    // Amortiza por ordem de prioridade, sem tocar na prestação normal deste mês.
    const { aplicacoes } = aplicarAmortizacao(valor, dividasCalc(lerDoc()!).map((d) => ({ ...d, saldo: arred(d.saldo - prestacaoDe(d)) })))
    for (const a of aplicacoes) await gravar('movimentosDivida', { id: novoId(), dividaId: a.dividaId, data, tipo: 'extra', valor: a.valor, carteiraOrigem: 'principal', entradaId: id })
  }
  return { mes: mesOrcamento, id }
}

/** Número de prestações que faltam. Com juros, cada mês depois do primeiro soma os juros ao saldo, como na previsão das Dívidas. */
export function prestacoesEmFalta(saldo: number, prestacao: number, taxaAnual = 0): number {
  if (!(prestacao > 0)) return Infinity
  if (!taxaAnual) return Math.ceil(arred(saldo) / prestacao - 1e-9)
  let s = saldo, n = 0
  while (s > 0.005) {
    if (n > 0) s *= 1 + taxaAnual / 1200
    s -= prestacao; n++
    if (n > 1200) return Infinity
  }
  return n
}
/** Mês da última prestação, a contar da próxima. */
export function mesDoFim(doc: Documento, d: Divida, extra = 0): string | null {
  const n = prestacoesEmFalta(Math.max(0, saldoDivida(doc, d) - extra), d.prestacaoMensal, d.taxaJuros)
  if (!Number.isFinite(n)) return null
  const pagaEste = pagamentosDoMes(doc, mesCorrente(doc, hoje())).some((p) => p.regular.dividaId === d.id && p.pago)
  return somaMeses(mesCorrente(doc, hoje()), Math.max(0, n - (pagaEste ? 0 : 1)))
}
/** Quantos meses mais cedo acabam os créditos se este valor for amortizado. */
export function mesesPoupados(doc: Documento, valor: number): number {
  const ds = dividasAtivas(doc)
  if (!ds.length) return 0
  const { aplicacoes } = aplicarAmortizacao(valor, dividasCalc(doc).map((d) => ({ ...d, saldo: arred(d.saldo - prestacaoDe(d)) })))
  return Math.max(0, ...ds.map((d) => {
    const extra = aplicacoes.find((a) => a.dividaId === d.id)?.valor ?? 0
    const s = saldoDivida(doc, d)
    return prestacoesEmFalta(s, d.prestacaoMensal, d.taxaJuros) - prestacoesEmFalta(Math.max(0, s - extra), d.prestacaoMensal, d.taxaJuros)
  }).filter(Number.isFinite))
}

/** Cria um crédito com a sua prestação mensal, como no ecrã Dívidas. */
export async function guardarCredito(nome: string, saldo: number, prestacao: number, dia: number | null, id = novoId()) {
  const doc = lerDoc()!
  await gravar('dividas', { id, nome, saldoInicial: saldo, prestacaoMensal: prestacao, diaDeDebito: dia, taxaJuros: 0, prioridadeAmortizacao: dividasAtivas(doc).length + 1, emAtraso: 0, ativa: true })
  const reg = doc.regulares.find((r) => r.dividaId === id && !r.apagado)
  await gravar('regulares', { frequencia: 'mensal', dataInicio: `${mesCorrente(doc, hoje())}-01`, ...reg, id: reg?.id ?? novoId(), nome, valor: prestacao, diaDoMes: dia, categoria: 'dividas', ativo: true, dividaId: id })
}

/** Apaga dinheiro recebido e, se pagou o crédito mais depressa, também essa amortização. */
export async function apagarRecebido(id: string) {
  const doc = lerDoc()!
  const e = doc.entradas.find((x) => x.id === id)
  for (const m of doc.movimentosDivida) if (m.entradaId === id && !m.apagado) await apagar('movimentosDivida', m.id)
  for (const t of doc.transferencias) if (t.entradaId === id && !t.apagado) await apagar('transferencias', t.id)
  await apagar('entradas', id)
  if (e && ENTRADAS_BASE.includes(e.tipo)) await desfazerFechosSemRendimento([e.mesOrcamento])
}

/** O ordenado (ou a pensão) que de facto entrou para pagar o mês. Sem ele, não há folga para dividir. */
export const temRendimentoDoMes = (doc: Documento, mes: string) =>
  doc.entradas.some((e) => !e.apagado && !e.previsto && ENTRADAS_BASE.includes(e.tipo) && e.mesOrcamento === mes)

/**
 * Divisões da folga que ficaram sem o rendimento que as pagou: o ordenado foi apagado, passou a previsão ou mudou de mês.
 * Sem isto, a divisão continuava a tirar dinheiro da conta principal e a amortizar a dívida com dinheiro que não entrou.
 * Só conta meses em que houve um rendimento registado na app, para não mexer em divisões importadas sem entradas.
 */
export const fechosSemRendimento = (doc: Documento, meses?: string[]) =>
  doc.fechos.filter((f) => !f.apagado && (meses ? meses.includes(f.mes) : doc.entradas.some((e) => ENTRADAS_BASE.includes(e.tipo) && e.mesOrcamento === f.mes)) && !temRendimentoDoMes(doc, f.mes))

/** Desfaz essas divisões: as dívidas e as carteiras voltam ao que eram antes de dividir. */
export async function desfazerFechosSemRendimento(meses?: string[]) {
  const doc = lerDoc()
  if (!doc) return 0
  const l = fechosSemRendimento(doc, meses)
  for (const f of l) await apagar('fechos', f.id)
  return l.length
}

/** Divide um extra já registado na conta principal pelas carteiras e pelas dívidas, como uma comissão. */
export async function dividirExtra(entradaId: string, divisao: Divisao, aplicacoes: Aplicacao[]) {
  const e = lerDoc()!.entradas.find((x) => x.id === entradaId)
  if (!e) return
  const nota = `Divisão de ${e.descricao || NOME_ENTRADA[e.tipo]}`
  for (const [k, c] of Object.entries(CARTEIRA_DO_DESTINO) as [Exclude<Destino, 'amortizar'>, TipoCarteira][])
    if (divisao[k] > 0.005) await gravar('transferencias', { id: novoId(), data: e.data, de: 'principal', para: c, valor: arred(divisao[k]), nota, entradaId })
  for (const a of aplicacoes) if (a.valor > 0.005) await gravar('movimentosDivida', { id: novoId(), dividaId: a.dividaId, data: e.data, tipo: 'extra', valor: a.valor, carteiraOrigem: 'principal', entradaId })
  // Já não fica para gastar no mês: saiu da conta principal.
  await gravar('entradas', { ...lerDoc()!.entradas.find((x) => x.id === entradaId)!, usoExtra: 'guardar' })
}
