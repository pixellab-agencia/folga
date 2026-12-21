import { lazy, Suspense, useState } from 'react'
import { apagar, useDoc } from '../lib/armazem'
import { mesDaMeta, mesDividaZero, type LinhaProjecao } from '../lib/calculo'
import { despesasDoMes, dividaTotal, mesCorrente, projetarDeHoje, projetarPlano, resumoMes, saldosCarteiras, vivos } from '../lib/estado'
import { arred, difMeses, eur, hoje, lerValor, maiuscula, mesCurto, mesDe, nomeMes, somaMeses } from '../lib/formato'
import { Botao, CampoEuros, COR, LegendaDivisao, Pagina, Seccao, Segmentos, SeletorMes, Tira, useUi, Valor, Vazio } from '../ui/base'
import { Conta, DividirFolga } from '../ui/formularios'

const GraficoMeses = lazy(() => import('../ui/graficos'))
const CENARIOS = [0, 100, 250, 400, 550]
const COLUNAS = [['divida', 'Dívida'], ['poupanca', 'Poupança'], ['investido', 'Investido'], ['lazer', 'Lazer'], ['reserva', 'Reserva IRS']] as const

export function Relatorio() {
  const doc = useDoc(), ui = useUi()
  const [mes, setMes] = useState(mesCorrente(doc, hoje()))
  const r = resumoMes(doc, mes), fecho = vivos(doc.fechos).find((f) => f.mes === mes)
  const ent = arred(vivos(doc.entradas).filter((e) => !e.previsto && mesDe(e.data) === mes).reduce((s, e) => s + e.valorLiquido, 0))
  const com = arred(vivos(doc.comissoes).filter((c) => mesDe(c.data) === mes).reduce((s, c) => s + c.valorLiquidoRecebido - (c.anulacao?.valor ?? 0), 0))
  const desp = arred(despesasDoMes(doc, mes).reduce((s, d) => s + d.valor, 0))
  const antes = dividaTotal(doc, somaMeses(mes, -1)), depois = dividaTotal(doc, mes)
  const n = difMeses(doc.config.mesInicio, mes), s = saldosCarteiras(doc, mes), divisao = doc.perfil.modulos.divisao
  return <Pagina titulo="Relatório mensal" acao={<SeletorMes mes={mes} mudar={setMes} />}>
    <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
      <Seccao titulo="Movimentos do mês">
        <ul className="divide-y divide-linha">
          <li className="flex justify-between py-3"><span>Dinheiro recebido</span><Valor v={ent} sentido="entra" /></li>
          {(doc.perfil.modulos.comissoes || com !== 0) && <li className="flex justify-between py-3"><span>Comissões, sem anulações</span><Valor v={com} sentido="entra" /></li>}
          <li className="flex justify-between py-3"><span>Despesas e prestações</span><Valor v={desp} sentido="sai" /></li>
          <li className="flex justify-between gap-3 py-3"><span>Dívida</span><span className="text-right">de {eur(antes)} para <strong className="font-semibold">{eur(depois)}</strong></span></li>
        </ul>
      </Seccao>
      {!divisao ? <Seccao titulo={`Contas de ${nomeMes(mes, false)}`}><Conta r={r} total="Sobra depois das contas" />
        <p className="mt-3 text-sm text-tinta2">Com as despesas reais, sobram {eur(r.folgaReal)}.</p></Seccao>
      : <Seccao titulo={`Folga de ${nomeMes(mes, false)}`}>
        <Conta r={r} base={fecho?.base} />
        {fecho ? <div className="mt-4 space-y-3"><Tira divisao={fecho.divisao} /><LegendaDivisao divisao={fecho.divisao} percentagens />
          <Botao tom="secundario" onClick={async () => { if (await ui.confirmar({ titulo: 'Desfazer a divisão?', texto: 'As dívidas e as carteiras voltam ao que eram antes de dividir esta folga.', botao: 'Desfazer', perigo: true })) { apagar('fechos', fecho.id); ui.avisar('Divisão desfeita') } }}>Desfazer divisão</Botao></div>
          : r.rendimentoEstimado ? <p className="mt-3 text-sm text-tinta2">O rendimento ainda é uma previsão. Podes dividir a folga depois de registar o ordenado.</p>
          : (r.folga > 0 || r.folgaReal > 0) && <Botao className="mt-4" onClick={() => ui.abrir(`Dividir a folga de ${nomeMes(mes, false)}`, (f) => <DividirFolga mes={mes} fechar={f} />)}>Dividir folga</Botao>}
      </Seccao>}
    </div>
    {divisao && <Seccao titulo="Comparação com o plano">
      {n < 0 ? <Vazio>O plano começa em {nomeMes(doc.config.mesInicio)}.</Vazio> : <>
        <p className="mb-3 text-tinta2">Saldos no fim de {nomeMes(mes)}, o real ao lado do que o plano previa com cada valor de comissões por mês.</p>
        <div className="overflow-x-auto"><table className="w-full min-w-xl text-right">
          <thead className="text-sm text-tinta2"><tr><th className="py-2 pr-4 text-left font-semibold">Comissões por mês</th>{COLUNAS.map(([k, t]) => <th key={k} className="py-2 pl-4 font-semibold">{t}</th>)}</tr></thead>
          <tbody className="divide-y divide-linha">
            <tr className="bg-suave font-bold"><td className="rounded-l-lg py-3 pr-4 pl-2 text-left">Real</td>{[depois, s.fundo_emergencia, s.investimento, s.lazer, s.reserva_irs].map((v, i) => <td key={i} className="py-3 pl-4 whitespace-nowrap last:rounded-r-lg last:pr-2">{eur(v)}</td>)}</tr>
            {CENARIOS.map((c) => { const l = projetarPlano(doc, c, n + 1)[n]; return <tr key={c}><td className="py-3 pr-4 pl-2 text-left whitespace-nowrap">{eur(c)}</td>{COLUNAS.map(([k]) => <td key={k} className="py-3 pl-4 whitespace-nowrap last:pr-2">{eur(l[k])}</td>)}</tr> })}
          </tbody></table></div></>}
    </Seccao>}
  </Pagina>
}

export function Cenarios() {
  const doc = useDoc()
  const [texto, setTexto] = useState('250'), [base, setBase] = useState<'plano' | 'hoje'>('plano')
  const v = lerValor(texto), comissao = v !== null && v >= 0 ? v : 0, meta = doc.config.metaFundo
  const l: LinhaProjecao[] = base === 'plano' ? projetarPlano(doc, comissao) : projetarDeHoje(doc, hoje(), comissao, 12)
  const zero = mesDividaZero(l), mm = mesDaMeta(l, meta), f = l[l.length - 1]
  const CORES = { divida: COR('amortizar'), poupanca: COR('poupanca'), investido: COR('investir'), lazer: COR('lazer'), reserva: COR('margem') }
  return <Pagina titulo="Cenários">
    <Seccao>
      <div className="grid gap-4 sm:grid-cols-2 sm:items-end">
        <CampoEuros rotulo="Comissões líquidas por mês" valor={texto} mudar={setTexto} erro={texto && (v === null || v < 0) ? 'Escreve um valor, ou 0 para ver só o ordenado base.' : null} />
        <div><p className="mb-1.5 text-sm font-semibold">Ponto de partida</p><Segmentos rotulo="Ponto de partida" valor={base} mudar={setBase} opcoes={[['plano', 'Plano inicial'], ['hoje', 'Saldos de hoje']]} /></div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">{CENARIOS.map((c) => <button key={c} type="button" aria-pressed={c === comissao} onClick={() => setTexto(String(c))} className={`min-h-11 rounded-lg px-3.5 font-semibold ${c === comissao ? 'bg-acao text-sobre-acao' : 'bg-suave hover:bg-linha'}`}>{c === 0 ? 'Só ordenado' : `${c} €`}</button>)}</div>
      <p className="mt-5 text-lg">{zero ? <>Ficas sem dívidas em <strong>{nomeMes(zero)}</strong></> : <>Não ficas sem dívidas em 12 meses</>}{mm ? <> e chegas à meta de {eur(meta)} em <strong>{nomeMes(mm)}</strong>.</> : <>. Em {nomeMes(f.mes)} tens {eur(f.poupanca)} de poupança, ainda abaixo da meta de {eur(meta)}.</>}</p>
      {f.defice > 0.005 && <p className="mt-2 text-sai">Há meses em que o rendimento não chega. No total faltam {eur(f.defice)}.</p>}
    </Seccao>
    <Seccao titulo="Evolução dos saldos">
      <Suspense fallback={<div className="h-72" />}><GraficoMeses altura={300} dados={l.map((x) => ({ mes: x.mes, divida: x.divida, poupanca: x.poupanca, investido: x.investido, lazer: x.lazer, reserva: x.reserva }))}
        series={COLUNAS.map(([chave, nome]) => ({ chave, nome, cor: CORES[chave] }))} meta={{ valor: meta, nome: 'Meta do fundo' }} descricao="Dívida, poupança, investimento, lazer e reserva por mês. Os valores estão na tabela a seguir." /></Suspense>
    </Seccao>
    <Seccao titulo="Mês a mês">
      <div className="overflow-x-auto"><table className="w-full min-w-2xl text-right">
        <thead className="text-sm text-tinta2"><tr><th className="py-2 text-left font-semibold">Mês</th><th className="py-2 pl-4 font-semibold">Fase</th><th className="py-2 pl-4 font-semibold">Folga</th>{COLUNAS.map(([k, t]) => <th key={k} className="py-2 pl-4 font-semibold">{t}</th>)}</tr></thead>
        <tbody className="divide-y divide-linha">{l.map((x) => <tr key={x.mes}><td className="py-2.5 text-left whitespace-nowrap"><span className="sm:hidden">{maiuscula(mesCurto(x.mes))}</span><span className="hidden sm:inline">{maiuscula(nomeMes(x.mes))}</span></td><td className="py-2.5 pl-4">{x.fase}</td><td className="py-2.5 pl-4 whitespace-nowrap">{eur(x.folga)}</td>
          {COLUNAS.map(([k]) => { const marco = (k === 'divida' && x.mes === zero) || (k === 'poupanca' && x.mes === mm); return <td key={k} className="py-2.5 pl-4 whitespace-nowrap">{marco ? <strong className="rounded-md bg-entra px-1.5 py-0.5 text-folha" title={k === 'divida' ? 'Dívida a zero' : 'Meta atingida'}>{eur(x[k])}</strong> : eur(x[k])}</td> })}</tr>)}</tbody>
      </table></div>
      <p className="mt-3 text-sm text-tinta2">A verde, o mês em que a dívida chega a zero e o mês em que o fundo chega à meta. {base === 'plano' ? 'O plano usa o ordenado completo em todos os meses e as dívidas iniciais.' : 'Usa os saldos de hoje e o rendimento já registado.'}</p>
    </Seccao>
  </Pagina>
}
