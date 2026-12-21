/**
 * Regras dos lembretes, partilhadas pela app (aviso dentro da app) e pela função «avisar» (notificações de hora a hora).
 * Sem imports, para correr tanto no Vite como no Deno.
 */
export interface DocLembretes {
  perfil?: { modelo?: string; lembrete?: { ativo: boolean; diaInicio: number; diaFim: number; hora: string; avisoPagamentos: number | null } }
  entradas: { tipo: string; mesOrcamento: string; previsto?: boolean; apagado?: boolean }[]
  regulares: { id: string; nome: string; valor: number; frequencia: string; diaDoMes: number | null; ativo: boolean; dataInicio: string; dataFim?: string; orcamento?: boolean; apagado?: boolean }[]
  despesas: { regularId?: string; mesRegular?: string; apagado?: boolean }[]
  fontes?: { tipo: string; nome: string; valor: number; dia: number | null; meses: number[]; duodecimos?: boolean; apagado?: boolean }[]
}
export interface Momento { ano: number; mes: number; dia: number; hora: number }
export interface Notificacao { tag: string; titulo: string; corpo: string; url: string }

const p2 = (n: number) => String(n).padStart(2, '0')
const mesIso = (ano: number, mes: number) => { const t = ano * 12 + mes - 1; return `${Math.floor(t / 12)}-${p2((t % 12) + 1)}` }
const diasNoMes = (ano: number, mes: number) => new Date(ano, mes, 0).getDate()
const BASE = ['ordenado', 'pensao', 'recibos_verdes']

/** Hora de Lisboa num instante, para a função que corre em UTC. */
export function emLisboa(d: Date): Momento {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]))
  return { ano: Number(p.year), mes: Number(p.month), dia: Number(p.day), hora: Number(p.hour) }
}

/**
 * Se o dia está na janela de perguntas, devolve o mês (AAAA-MM) que esse ordenado paga.
 * A janela pode atravessar o fim do mês (26 a 1). O ordenado que chega depois do dia 10 paga o mês seguinte, como no resto da app.
 */
export function mesPerguntado(l: { diaInicio: number; diaFim: number }, m: Pick<Momento, 'ano' | 'mes' | 'dia'>): string | null {
  const ini = Math.min(l.diaInicio, diasNoMes(m.ano, m.mes))
  let inicio: [number, number] | null = null
  if (l.diaFim >= l.diaInicio) { if (m.dia >= ini && m.dia <= l.diaFim) inicio = [m.ano, m.mes] }
  else if (m.dia >= ini) inicio = [m.ano, m.mes]
  else if (m.dia <= l.diaFim) inicio = m.mes === 1 ? [m.ano - 1, 12] : [m.ano, m.mes - 1]
  if (!inicio) return null
  return mesIso(inicio[0], inicio[1] + (l.diaInicio > 10 ? 1 : 0))
}

export const jaRecebeu = (d: DocLembretes, mes: string) =>
  d.entradas.some((e) => !e.apagado && !e.previsto && BASE.includes(e.tipo) && e.mesOrcamento === mes)

/** A pergunta do ordenado dentro da app: aparece em qualquer hora do dia da janela até haver resposta. */
export function perguntaOrdenado(d: DocLembretes, m: Pick<Momento, 'ano' | 'mes' | 'dia'>): string | null {
  const l = d.perfil?.lembrete
  if (!l?.ativo) return null
  const mes = mesPerguntado(l, m)
  return mes && !jaRecebeu(d, mes) ? mes : null
}

const aplicaNoMes = (r: DocLembretes['regulares'][number], mes: string) => {
  if (!r.ativo || r.apagado || mes < r.dataInicio.slice(0, 7) || (r.dataFim && mes > r.dataFim.slice(0, 7))) return false
  const [a, b] = [r.dataInicio.slice(0, 7), mes].map((x) => { const [y, mm] = x.split('-').map(Number); return y * 12 + mm })
  return r.frequencia === 'mensal' || (b - a) % (r.frequencia === 'trimestral' ? 3 : 12) === 0
}
const euros = (v: number) => `${v.toFixed(2).replace('.', ',')} €`
const NOME_SUB: Record<string, string> = { subsidio_ferias: 'subsídio de férias', subsidio_natal: 'subsídio de Natal' }

/** O que enviar nesta hora a uma pessoa. A função corre de hora a hora; cada aviso sai só na hora escolhida. */
export function notificacoes(d: DocLembretes, m: Momento): Notificacao[] {
  const l = d.perfil?.lembrete
  if (!l?.ativo || m.hora !== Number(l.hora.slice(0, 2))) return []
  const r: Notificacao[] = []
  const mes = perguntaOrdenado(d, m)
  if (mes) {
    const o = d.perfil?.modelo === 'reformado' ? 'a pensão' : 'o ordenado'
    r.push({ tag: `ordenado-${mes}`, titulo: `Já recebeste ${o}?`, corpo: `Toca para dizer que sim. Se ainda não chegou, pergunto amanhã às ${l.hora}.`, url: '#/recebi' })
  }
  for (const f of d.fontes ?? []) {
    if (f.apagado || f.duodecimos || !NOME_SUB[f.tipo] || !f.meses.includes(m.mes) || m.dia !== Math.min(f.dia ?? 15, diasNoMes(m.ano, m.mes))) continue
    if (d.entradas.some((e) => !e.apagado && e.tipo === f.tipo && e.mesOrcamento.slice(0, 4) === String(m.ano))) continue
    r.push({ tag: `${f.tipo}-${m.ano}`, titulo: `Já recebeste o ${NOME_SUB[f.tipo]}?`, corpo: `Quando chegar, regista-o em «Recebi dinheiro» e escolhe o que fazer com ele.`, url: '#/recebi' })
  }
  if (l.avisoPagamentos !== null && l.avisoPagamentos >= 0) {
    const alvo = new Date(Date.UTC(m.ano, m.mes - 1, m.dia + l.avisoPagamentos))
    const [ay, am, ad] = [alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, alvo.getUTCDate()]
    const mesAlvo = mesIso(ay, am)
    for (const x of d.regulares) {
      if (x.orcamento || !x.diaDoMes || !aplicaNoMes(x, mesAlvo) || Math.min(x.diaDoMes, diasNoMes(ay, am)) !== ad) continue
      if (d.despesas.some((p) => !p.apagado && p.regularId === x.id && p.mesRegular === mesAlvo)) continue
      const quando = l.avisoPagamentos === 0 ? 'hoje' : l.avisoPagamentos === 1 ? 'amanhã' : `daqui a ${l.avisoPagamentos} dias`
      r.push({ tag: `pag-${x.id}-${mesAlvo}`, titulo: `${x.nome} ${quando}`, corpo: `Saem ${euros(x.valor)} da conta no dia ${ad}.`, url: '#/inicio' })
    }
  }
  return r
}
