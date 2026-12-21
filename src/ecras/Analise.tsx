import { lazy, Suspense, useState } from 'react'
import { apagar, useDoc } from '../lib/armazem'
import type { LinhaAporte } from '../lib/calculo'
import { despesasDoMes, dividaTotal, mesCorrente, projetarPlano, resumoMes, saldosCarteiras, simularDeHoje, sobraPrevista, vivos } from '../lib/estado'
import { arred, difMeses, eur, hoje, lerValor, maiuscula, mesDe, nomeMes, somaMeses } from '../lib/formato'
import { Botao, CampoEuros, Escolha, LegendaDivisao, Pagina, Seccao, SeletorMes, Tira, useUi, Valor, Vazio } from '../ui/base'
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

const HORIZONTE = 360
const CORES_CENARIO = ['var(--acao)', 'var(--d-investir)', 'var(--d-lazer)']
const emMeses = (n: number) => n <= 0 ? 'já este mês' : n < 12 ? `daqui a ${n} ${n === 1 ? 'mês' : 'meses'}` : (() => { const a = Math.floor(n / 12), m = n % 12; return `daqui a ${a} ${a === 1 ? 'ano' : 'anos'}${m ? ` e ${m} ${m === 1 ? 'mês' : 'meses'}` : ''}` })()

export function Cenarios() {
  const doc = useDoc(), h = hoje()
  const sobra = sobraPrevista(doc, h)
  const sugestao = Math.max(50, Math.floor(sobra.doMes / 10) * 10)
  const [textos, setTextos] = useState(() => [sugestao, sugestao + 100, sugestao + 250].map(String))
  const regra = doc.regras.folga.fase1.amortizar
  const [pct, setPct] = useState(String(Math.round(regra)))
  const temJuros = doc.carteiras.some((c) => !c.apagado && (c.id === 'fundo_emergencia' || c.id === 'investimento') && (c.juros?.taxaAnual ?? 0) > 0)
  const comDividas = dividaTotal(doc) > 0.005, meta = doc.config.metaFundo
  const valores = textos.map((t) => { const v = lerValor(t); return v !== null && v >= 0 ? v : null })
  const lote = comDividas && pct === 'lote', pctN = comDividas && !lote ? Number(pct) : 0
  const nomes = Object.fromEntries(vivos(doc.dividas).map((d) => [d.id, d.nome]))
  const base = simularDeHoje(doc, h, 0, pctN, HORIZONTE)
  const sims = valores.map((v) => simularDeHoje(doc, h, v ?? 0, pctN, HORIZONTE, lote))
  const inicio = base[0].mes
  const fimDivida = (l: LinhaAporte[]) => l.find((x) => x.divida <= 0.005) ?? null
  const ate = (l: LinhaAporte[], x: LinhaAporte | null) => x ? x.juros : l[l.length - 1].juros
  const fins = sims.map(fimDivida), fimBase = fimDivida(base)
  const mesesAte = (x: LinhaAporte | null) => x ? difMeses(inicio, x.mes) : null
  // O gráfico mostra até um ano depois da última dívida paga, entre 2 e 10 anos.
  const ultimo = Math.max(0, ...fins.map((x) => mesesAte(x) ?? 120))
  const mostrar = Math.min(120, Math.max(24, ultimo + 12))
  const opcoesPct = [...new Set([100, 75, 50, 25, 0, Math.round(regra)])].sort((a, b) => b - a)
  const series = sims.map((_, i) => ({ chave: `c${i}`, nome: valores[i] === null ? `Cenário ${i + 1}` : `${eur(valores[i]!).replace(',00', '')} por mês`, cor: CORES_CENARIO[i] }))
  const dados = (k: 'divida' | 'poupado', comBase: boolean) => Array.from({ length: mostrar }, (_, m) => ({
    mes: base[m].mes, ...Object.fromEntries(sims.map((l, i) => [`c${i}`, l[m][k]])), ...(comBase ? { base: base[m][k] } : {}),
  }))
  const marcos = [12, 36, 60, 120].filter((m) => m <= mostrar)
  return <Pagina titulo="Cenários">
    <Seccao>
      <p className="text-lg">Quanto consegues pôr de lado por mês? Experimenta valores diferentes e vê {comDividas ? 'quando acabas de pagar as dívidas e ' : ''}quanto poupas.</p>
      <p className="mt-2 text-tinta2">As contas do mês{comDividas ? ' e as prestações normais' : ''} continuam pagas. Isto é o dinheiro que fica de lado depois disso.{sobra.doMes > 0.005 ? <> Em {nomeMes(sobra.mes, false)} sobram-te <strong className="text-tinta">{eur(sobra.doMes)}</strong>{doc.perfil.modulos.divisao ? ', a folga prevista que vês no Início' : ''}.</> : null}
        {Math.abs(sobra.media - Math.max(0, sobra.doMes)) >= 5 ? <> Nos próximos 12 meses a média é {eur(sobra.media)}, porque {sobra.media > sobra.doMes ? 'há subsídios ou dívidas que acabam' : 'há meses com mais contas'}.</> : null}</p>
      {comDividas && <div className="mt-4 max-w-md">
        <Escolha rotulo="Do que pões de lado, quanto vai para as dívidas?" valor={pct} mudar={setPct} opcoes={[...opcoesPct.map((p): [string, string] => [String(p), p === 100 ? 'Tudo para as dívidas' : p === 0 ? 'Tudo para poupar (as dívidas só com as prestações)' : `${p}% para as dívidas, ${100 - p}% para poupar`]), ['lote', 'Poupar tudo e pagar cada dívida de uma vez quando der']]}
          ajuda={lote ? 'Tudo vai para a poupança, a render juros. Quando o poupado chega ao que falta de uma dívida (pela ordem de amortizar), paga-a toda. Usa todo o dinheiro poupado, também o que já tens hoje.' : 'Quando uma dívida acaba, a prestação dela junta-se ao que pões de lado. Sem dívidas, tudo vai para a poupança.'} />
      </div>}
    </Seccao>

    <div className="grid gap-4 md:grid-cols-3">
      {sims.map((l, i) => { const fim = fins[i], n = mesesAte(fim), v = valores[i], m12 = l[11], m36 = l[35]
        const poupaJuros = comDividas && fimBase ? ate(base, fimBase) - ate(l, fim) : 0
        const antes = comDividas && fim && fimBase ? difMeses(fim.mes, fimBase.mes) : 0
        return <section key={i} className="rounded-2xl bg-folha p-5" style={{ borderTop: `4px solid ${CORES_CENARIO[i]}` }} aria-label={`Cenário ${i + 1}`}>
          <h2 className="mb-3 text-lg">Cenário {i + 1}</h2>
          <CampoEuros rotulo="Ponho de lado por mês" valor={textos[i]} mudar={(t) => setTextos((x) => x.map((y, j) => (j === i ? t : y)))} erro={v === null ? 'Escreve um valor, ou 0.' : null} />
          {v !== null && <dl className="mt-4 space-y-3">
            {comDividas && <div><dt className="text-sm text-tinta2">Dívidas pagas</dt>
              <dd className="text-xl font-bold">{fim ? maiuscula(nomeMes(fim.mes)) : 'Mais de 30 anos'}</dd>
              {fim && <dd className="text-sm text-tinta2">{maiuscula(emMeses(n!))}</dd>}
              {antes > 0 && <dd className="text-sm text-entra">{antes} {antes === 1 ? 'mês' : 'meses'} mais cedo e menos {eur(poupaJuros)} de juros do que só com as prestações</dd>}
              {l.slice(0, (n ?? HORIZONTE) + 1).flatMap((x) => x.pagasDeUmaVez.map((a) => <dd key={a.dividaId} className="text-sm text-tinta2">{nomes[a.dividaId] ?? 'Dívida'}: paga de uma vez em {nomeMes(x.mes)} ({eur(a.valor)})</dd>))}</div>}
            <div><dt className="text-sm text-tinta2">Poupado daqui a 1 ano</dt><dd className="text-xl font-bold">{eur(m12.poupado)}</dd>{m12.jurosGanhos > 0.005 && <dd className="text-sm text-entra">Inclui {eur(m12.jurosGanhos)} de juros</dd>}</div>
            <div><dt className="text-sm text-tinta2">Poupado daqui a 3 anos</dt><dd className="text-xl font-bold">{eur(m36.poupado)}</dd>{m36.jurosGanhos > 0.005 && <dd className="text-sm text-entra">Inclui {eur(m36.jurosGanhos)} de juros</dd>}</div>
            {meta > 0 && (() => { const mm = l.find((x) => x.poupado >= meta - 0.005); return <div><dt className="text-sm text-tinta2">Chegas aos {eur(meta).replace(',00', '')} de poupança</dt><dd className="font-semibold">{mm ? `${maiuscula(nomeMes(mm.mes))}, ${emMeses(difMeses(inicio, mm.mes))}` : 'Mais de 30 anos'}</dd></div> })()}
          </dl>}
        </section> })}
    </div>

    {comDividas && <Seccao titulo="Dívida que falta pagar">
      <p className="mb-3 text-sm text-tinta2">{fimBase ? <>Só com as prestações normais, sem pôr nada de lado, acabas em <strong className="text-tinta">{nomeMes(fimBase.mes)}</strong> e pagas {eur(fimBase.juros)} de juros.</> : <>Só com as prestações normais, a dívida não acaba em 30 anos.</>}</p>
      <Suspense fallback={<div className="h-72" />}><GraficoMeses altura={280} dados={dados('divida', true)}
        series={[...series, { chave: 'base', nome: 'Só as prestações', cor: 'var(--tinta2)', tracejada: true }]} descricao="Dívida que falta pagar, mês a mês, em cada cenário. Os valores estão na tabela no fim da página." /></Suspense>
    </Seccao>}

    <Seccao titulo="Dinheiro poupado">
      <Suspense fallback={<div className="h-72" />}><GraficoMeses altura={280} dados={dados('poupado', false)} series={series}
        meta={meta > 0 ? { valor: meta, nome: 'Meta de poupança' } : undefined} descricao="Dinheiro poupado, mês a mês, em cada cenário. Os valores estão na tabela a seguir." /></Suspense>
    </Seccao>

    <Seccao titulo="Ano a ano">
      <div className="overflow-x-auto"><table className="w-full min-w-lg text-right">
        <thead className="text-sm text-tinta2"><tr><th className="py-2 text-left font-semibold">Daqui a</th>{series.map((s) => <th key={s.chave} className="py-2 pl-4 font-semibold">{s.nome}</th>)}</tr></thead>
        <tbody className="divide-y divide-linha">{marcos.map((m) => <tr key={m}><td className="py-2.5 text-left whitespace-nowrap">{m / 12} {m === 12 ? 'ano' : 'anos'}</td>
          {sims.map((l, i) => <td key={i} className="py-2.5 pl-4 whitespace-nowrap"><span className="block font-semibold">{eur(l[m - 1].poupado)} poupado</span>{comDividas && <span className="block text-sm text-tinta2">{l[m - 1].divida > 0.005 ? `${eur(l[m - 1].divida)} em dívida` : 'sem dívidas'}</span>}</td>)}</tr>)}</tbody>
      </table></div>
      <p className="mt-3 text-sm text-tinta2">Parte dos saldos de hoje{comDividas ? ', com os juros de cada dívida' : ''}. {temJuros ? 'Conta os juros da poupança, já sem o IRS, com a taxa que puseste nas Definições.' : 'Para contar os juros da poupança, põe a taxa da conta nas Definições, em Juros.'} Não conta aumentos de ordenado.</p>
    </Seccao>
  </Pagina>
}
