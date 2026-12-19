const NBSP = '\u00a0'

export const arred = (v: number) => {
  const r = Math.round((Math.abs(v) + 1e-9) * 100) / 100
  return v < 0 && r !== 0 ? -r : r
}

/** 1234.5 -> "1 234,50 €" */
export function eur(v: number): string {
  const r = arred(v)
  const [int, dec] = Math.abs(r).toFixed(2).split('.')
  return `${r < 0 ? '−' : ''}${int.replace(/\B(?=(\d{3})+$)/g, NBSP)},${dec}${NBSP}€`
}

/** Aceita "1 234,56", "1.234,56", "1234.56" e "250". Devolve null se não for um número. */
export function lerValor(t: string): number | null {
  let s = t.replace(/[\s\u00a0€]/g, '')
  if (!s) return null
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.')
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '')
  if (!/^-?\d*\.?\d+$|^-?\d+\.$/.test(s)) return null
  const n = Number(s)
  return Number.isFinite(n) ? arred(n) : null
}

export const paraCampo = (v: number) => arred(v).toFixed(2).replace('.', ',')
export const pct = (v: number) => `${String(Math.round(v * 100) / 100).replace('.', ',')}%`

export const dataPT = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
export const nomeMes = (mes: string, comAno = true) => {
  const [a, m] = mes.split('-')
  return MESES[Number(m) - 1] + (comAno ? ` de ${a}` : '')
}
export const mesCurto = (mes: string) => MESES[Number(mes.slice(5, 7)) - 1].slice(0, 3)
export const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

const p2 = (n: number) => String(n).padStart(2, '0')
export const hoje = (d = new Date()) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`
export const mesDe = (iso: string) => iso.slice(0, 7)
export function somaMeses(mes: string, n: number): string {
  const [a, m] = mes.split('-').map(Number)
  const t = a * 12 + (m - 1) + n
  return `${Math.floor(t / 12)}-${p2((t % 12) + 1)}`
}
export const difMeses = (de: string, ate: string) => {
  const [a, b] = [de, ate].map((x) => { const [y, m] = x.split('-').map(Number); return y * 12 + m })
  return b - a
}
export const diasNoMes = (mes: string) => { const [a, m] = mes.split('-').map(Number); return new Date(a, m, 0).getDate() }
export const diaDoMes = (mes: string, dia: number) => `${mes}-${p2(Math.min(dia, diasNoMes(mes)))}`
