import { useState } from 'react'
import { Pencil, RefreshCw } from 'lucide-react'
import { aplicarAmortizacao, dividir, somaDivisao, type DividaCalc } from '../lib/calculo'
import { arred, eur, lerValor, paraCampo, pct } from '../lib/formato'
import { DESTINOS, type Aplicacao, type Destino, type Divisao, type Documento, type Fase, type TabelaRegras } from '../lib/tipos'
import { saldoDivida } from '../lib/estado'
import { Botao, COR, NOME_DESTINO, Tira } from './base'

export interface EstadoDivisao {
  valor: number; fase: Fase; divisao: Divisao; aplicacoes: Aplicacao[]; excedente: number; erro: string | null
  ajuste: Record<Destino, string> | null; setAjuste: (a: Record<Destino, string> | null) => void
}
/** Divisão calculada pelas regras, com a possibilidade de a ajustar à mão antes de gravar. */
export function useDivisao(valor: number, tabela: TabelaRegras, fase: Fase, disponiveis: DividaCalc[]): EstadoDivisao {
  const [a, setA] = useState<{ para: number; v: Record<Destino, string> } | null>(null)
  const auto = dividir(valor, tabela, fase, disponiveis)
  // Um ajuste só vale para o valor em que foi feito.
  const ajuste = a && a.para === valor ? a.v : null
  const setAjuste = (v: Record<Destino, string> | null) => setA(v && { para: valor, v })
  if (!ajuste) return { valor, ...auto, erro: null, ajuste, setAjuste }
  const divisao = Object.fromEntries(DESTINOS.map((k) => [k, lerValor(ajuste[k] || '0') ?? NaN])) as Divisao
  const soma = arred(somaDivisao(divisao))
  const { aplicacoes, excedente } = aplicarAmortizacao(divisao.amortizar || 0, disponiveis)
  const falta = arred(valor - soma)
  const erro = DESTINOS.some((k) => !(divisao[k] >= 0)) ? 'Escreve um valor válido em todos os destinos.'
    : excedente > 0 ? `Só podes amortizar ${eur(arred(divisao.amortizar - excedente))} este mês.`
    : falta > 0 ? `Falta distribuir ${eur(falta)}.` : falta < 0 ? `Distribuíste ${eur(-falta)} a mais.` : null
  return { valor, fase, divisao, aplicacoes, excedente: 0, erro, ajuste, setAjuste }
}

export function EditorDivisao({ doc, e, tabela, cobrir = 0, nomeRegra }: { doc: Documento; e: EstadoDivisao; tabela: TabelaRegras; cobrir?: number; nomeRegra: string }) {
  const pcts = e.fase === 1 ? tabela.fase1 : tabela.fase2
  const visiveis = e.ajuste ? DESTINOS : DESTINOS.filter((k) => e.divisao[k] > 0 || pcts[k] > 0)
  const seguro = Object.fromEntries(DESTINOS.map((k) => [k, e.divisao[k] > 0 ? e.divisao[k] : 0])) as Divisao
  return <div>
    <Tira divisao={seguro} cobrir={cobrir} alta />
    <ul className="mt-3 divide-y divide-linha">
      {cobrir > 0 && <li className="flex min-h-13 items-center gap-3 py-2">
        <span className="size-3 rounded-sm" style={{ background: COR('cobrir') }} aria-hidden /><span className="flex-1">Cobrir o mês</span><strong className="font-semibold">{eur(cobrir)}</strong>
      </li>}
      {visiveis.map((k) => <li key={k} className="flex min-h-13 items-center gap-3 py-2">
        <span className="size-3 shrink-0 rounded-sm" style={{ background: COR(k) }} aria-hidden />
        <label htmlFor={`aj-${k}`} className="min-w-0 flex-1">{NOME_DESTINO[k]}{!e.ajuste && <span className="ml-2 text-sm text-tinta2">{pct(pcts[k])}</span>}</label>
        {e.ajuste
          ? <input id={`aj-${k}`} inputMode="decimal" autoComplete="off" className="campo !w-28 text-right font-semibold" value={e.ajuste[k]} onChange={(x) => e.setAjuste({ ...e.ajuste!, [k]: x.target.value })} />
          : <strong className="font-semibold">{eur(e.divisao[k])}</strong>}
      </li>)}
    </ul>
    {e.erro && <p role="alert" className="mt-2 font-medium text-sai">{e.erro}</p>}
    <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm text-tinta2">{e.ajuste ? 'Divisão ajustada à mão.' : `${nomeRegra}, ${e.fase === 1 ? 'fase 1 (ainda há dívida)' : 'fase 2 (sem dívidas)'}.`}</p>
      {e.ajuste
        ? <Botao tom="texto" onClick={() => e.setAjuste(null)}><RefreshCw className="size-4" />Repor regras</Botao>
        : e.valor > 0 && <Botao tom="texto" onClick={() => e.setAjuste(Object.fromEntries(DESTINOS.map((k) => [k, paraCampo(e.divisao[k])])) as Record<Destino, string>)}><Pencil className="size-4" />Ajustar valores</Botao>}
    </div>
    {e.excedente > 0 && <p className="mt-2 text-sm text-tinta2">A dívida que se pode amortizar este mês é menor do que a parte calculada. Os {eur(e.excedente)} que sobram vão para a poupança.</p>}
    {e.aplicacoes.length > 0 && <div className="mt-4 space-y-1 rounded-xl bg-suave p-4">
      {e.aplicacoes.map((a) => {
        const d = doc.dividas.find((x) => x.id === a.dividaId)!
        const s = saldoDivida(doc, d)
        return <p key={a.dividaId}>{d.nome} passa de {eur(s)} para <strong>{eur(s - a.valor)}</strong></p>
      })}
    </div>}
  </div>
}
