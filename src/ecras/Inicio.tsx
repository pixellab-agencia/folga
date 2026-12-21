import { lazy, Suspense } from 'react'
import { ArrowLeftRight, Check, Coins, LifeBuoy, PartyPopper, ShieldCheck, TrendingUp, Utensils, Wallet } from 'lucide-react'
import { apagar, useDoc } from '../lib/armazem'
import { calcularFase, dividir, mesDividaZero } from '../lib/calculo'
import { carteirasEmUso, emAtraso, guardadoAParte, disponiveisParaAmortizar, dividasAtivas, dividaTotal, faltaPagar, mesCorrente, pagamentosDoMes, projetarDeHoje, resumoMes, saldosCarteiras, vivos, type ResumoMes } from '../lib/estado'
import { dataPT, eur, hoje, maiuscula, mesDe, nomeMes, pct, somaMeses } from '../lib/formato'
import { NOMES_CARTEIRA } from '../lib/padroes'
import type { Documento, TipoCarteira } from '../lib/tipos'
import { Barra, Botao, COR, LegendaDivisao, Pagina, Seccao, Tira, useUi, Vazio } from '../ui/base'
import { Conta, DividirFolga, FormOrdenado, FormTransferencia } from '../ui/formularios'
import { AvisoSubsidio, PerguntaOrdenado } from '../ui/lembretes'
import { AvisoJuros, ResumoJuros } from '../ui/juros'
import { podeGastar } from '../lib/estado'
import { diasNoMes } from '../lib/formato'
import { ir } from '../ui/rota'

const GraficoMeses = lazy(() => import('../ui/graficos'))
export const IconeCarteira: Record<TipoCarteira, typeof Wallet> = { principal: Wallet, cartao_refeicao: Utensils, fundo_emergencia: LifeBuoy, investimento: TrendingUp, lazer: PartyPopper, reserva_irs: ShieldCheck }
export const COR_CARTEIRA: Record<TipoCarteira, string> = { principal: 'var(--tinta2)', cartao_refeicao: 'var(--tinta2)', fundo_emergencia: COR('poupanca'), investimento: COR('investir'), lazer: COR('lazer'), reserva_irs: COR('margem') }

function FolgaDoMes({ doc, r }: { doc: Documento; r: ResumoMes }) {
  const ui = useUi()
  const mes = nomeMes(r.mes, false), fecho = vivos(doc.fechos).find((f) => f.mes === r.mes)
  const registar = () => ui.abrir('Registar ordenado', (f) => <FormOrdenado mes={r.mes} fechar={f} />)
  const detalhe = () => ui.abrir(`Contas de ${mes}`, () => <Conta r={r} />)
  const divisao = fecho?.divisao ?? dividir(r.folga, doc.regras.folga, calcularFase(dividaTotal(doc)), disponiveisParaAmortizar(doc, r.mes)).divisao
  const emFalta = r.folga < 0
  const outras = saldosCarteiras(doc)
  const podeCobrir = (['fundo_emergencia', 'lazer', 'investimento', 'reserva_irs'] as const).find((k) => outras[k] > 0)
  // A folga muda se as contas do mês mudarem depois de dividir (uma dívida nova, um limite de gasto…).
  const agora = fecho ? (fecho.base === 'reais' ? r.folgaReal : r.folga) : 0
  const mudou = !!fecho && Math.abs(Math.max(0, agora) - fecho.folga) > 0.01
  const refazer = async () => {
    if (!fecho || !(await ui.confirmar({ titulo: 'Desfazer a divisão?', texto: 'As dívidas e as carteiras voltam ao que eram antes de dividir. Depois podes dividir outra vez com as contas de agora.', botao: 'Desfazer' }))) return
    await apagar('fechos', fecho.id); ui.avisar('Divisão desfeita')
    if (agora > 0) ui.abrir(`Dividir a folga de ${mes}`, (f) => <DividirFolga mes={r.mes} fechar={f} />)
  }
  return <section className="rounded-3xl bg-painel p-6 text-sobre-painel sm:p-8">
    <h2 className="text-base font-semibold text-sobre-painel2">
      {fecho ? `Folga de ${mes}, já dividida` : emFalta ? (r.defice > 0 ? `Falta para ${mes}` : `${maiuscula(mes)} está coberto`) : r.rendimentoEstimado ? `Folga prevista para ${mes}` : `Folga de ${mes} por dividir`}
    </h2>
    <p className="mt-1 font-titulo text-5xl leading-tight font-extrabold sm:text-6xl">{eur(fecho ? fecho.folga : emFalta ? r.defice : r.folga)}</p>
    {emFalta && !fecho
      ? <p className="mt-2 max-w-prose text-sobre-painel2">As contas de {mes} ({eur(r.planeadas + r.prestacoes)}) são mais do que o que entra ({eur(r.ordenado + r.cartaoNaFolga)}{r.rendimentoEstimado && ', previsto'}).{r.coberto > 0 && ` Já tapaste ${eur(r.coberto)} com outro dinheiro.`}{r.defice > 0 && ' Podes cobrir o que falta com comissões ou rendimento extra.'}</p>
      : <div className="mt-5 space-y-3"><Tira divisao={divisao} alta /><LegendaDivisao divisao={divisao} claro /></div>}
    {mudou && <div className="mt-5 rounded-xl bg-aviso-fundo p-4 text-aviso">
      <p>As contas de {mes} mudaram depois de dividires. {agora > 0 ? <>A folga agora é <strong>{eur(agora)}</strong>, não {eur(fecho!.folga)}.</> : <>Agora não sobra nada: faltam <strong>{eur(-agora)}</strong>.</>}</p>
      <button type="button" onClick={() => void refazer()} className="mt-3 min-h-11 rounded-xl bg-sobre-painel px-4 font-semibold text-[#14264a] hover:bg-sobre-painel2">{agora > 0 ? 'Desfazer e dividir outra vez' : 'Desfazer a divisão'}</button>
    </div>}
    <div className="mt-6 flex flex-wrap gap-3">
      {!fecho && r.rendimentoEstimado && <button type="button" onClick={registar} className="min-h-11 rounded-xl bg-sobre-painel px-4 font-semibold text-[#14264a] hover:bg-sobre-painel2">Registar ordenado</button>}
      {!fecho && !r.rendimentoEstimado && r.folga > 0 && <button type="button" onClick={() => ui.abrir(`Dividir a folga de ${mes}`, (f) => <DividirFolga mes={r.mes} fechar={f} />)} className="min-h-11 rounded-xl bg-sobre-painel px-4 font-semibold text-[#14264a] hover:bg-sobre-painel2">Dividir folga</button>}
      {r.defice > 0 && podeCobrir && <button type="button" onClick={() => ui.abrir(`Cobrir ${mes}`, (f) => <FormTransferencia fechar={f} de={podeCobrir} valor={Math.min(r.defice, outras[podeCobrir])} mesCoberto={r.mes} />)} className="min-h-11 rounded-xl bg-painel2 px-4 font-semibold hover:opacity-90">Cobrir com outra carteira</button>}
      <button type="button" onClick={detalhe} className="min-h-11 rounded-xl bg-painel2 px-4 font-semibold hover:opacity-90">Ver as contas</button>
    </div>
  </section>
}

/** Para quem não divide a folga: quanto pode gastar até ao fim do mês, como no modo simples. */
function PodeGastar({ doc, mes }: { doc: Documento; mes: string }) {
  const p = podeGastar(doc, mes)
  return <section className="rounded-3xl bg-painel p-6 text-sobre-painel sm:p-8">
    <h2 className="text-base font-semibold text-sobre-painel2">Podes gastar até {diasNoMes(mes)} de {nomeMes(mes, false)}</h2>
    <p className="mt-1 font-titulo text-5xl leading-tight font-extrabold sm:text-6xl">{eur(p.valor)}</p>
    <p className="mt-2 max-w-prose text-sobre-painel2">Entram {eur(p.rendimento)}{p.extras > 0 && ` e ${eur(p.extras)} de extras`}{p.estimado && ' (previsto)'}, já saíram {eur(p.gasto)} e faltam pagar {eur(p.faltaPagar)}.</p>
  </section>
}

export default function Inicio() {
  const doc = useDoc(), ui = useUi()
  const mes = mesCorrente(doc, hoje()), r = resumoMes(doc, mes), seguinte = somaMeses(mes, 1), rs = resumoMes(doc, seguinte)
  const s = saldosCarteiras(doc), total = dividaTotal(doc), meta = doc.config.metaFundo
  const porPagar = [...pagamentosDoMes(doc, mes), ...pagamentosDoMes(doc, seguinte)].filter((p) => !p.pago && !p.regular.orcamento)
  const deste = porPagar.filter((p, i) => porPagar.findIndex((q) => q.regular.id === p.regular.id) === i).slice(0, 5)
  const proj = projetarDeHoje(doc, hoje(), 0, 12, !doc.perfil.modulos.divisao), zero = mesDividaZero(proj)
  const passado: { mes: string; divida: number }[] = []
  for (let m = doc.config.mesInicio; m < proj[0].mes; m = somaMeses(m, 1)) passado.push({ mes: m, divida: dividaTotal(doc, m) })
  const ate = proj.findIndex((l) => l.divida <= 0.005)
  const dados = [{ mes: somaMeses(passado[0]?.mes ?? proj[0].mes, -1), divida: passado.length ? dividasAtivas(doc).reduce((t, d) => t + d.saldoInicial, 0) : total }, ...passado, ...proj.slice(0, ate < 0 ? 12 : ate + 1).map((l) => ({ mes: l.mes, divida: l.divida }))]
  const proximoOrdenado = mesDe(hoje()) >= mes && rs.rendimentoEstimado && !r.rendimentoEstimado
  const dividirSeguinte = !rs.rendimentoEstimado && rs.folga > 0 && !vivos(doc.fechos).some((f) => f.mes === seguinte)

  return <Pagina titulo={maiuscula(nomeMes(mes))}>
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-start">
      <div className="min-w-0 space-y-6">
        <PerguntaOrdenado />
        <AvisoJuros />
        <AvisoSubsidio mes={mes} />
        {doc.perfil.modulos.divisao ? <FolgaDoMes doc={doc} r={r} /> : <PodeGastar doc={doc} mes={mes} />}
        {doc.perfil.modulos.comissoes && <Botao grande className="w-full" onClick={() => ir('comissao')}><Coins className="size-6" />Registar comissão</Botao>}
        {doc.perfil.modulos.divisao && (proximoOrdenado || dividirSeguinte) && <Seccao><div className="flex flex-wrap items-center justify-between gap-3">
          <p>{dividirSeguinte ? `O dinheiro de ${nomeMes(seguinte, false)} já chegou. Falta dividir a folga de ${eur(rs.folga)}.` : `O próximo ordenado paga ${nomeMes(seguinte, false)}.`}</p>
          {dividirSeguinte ? <Botao tom="secundario" onClick={() => ui.abrir(`Dividir a folga de ${nomeMes(seguinte, false)}`, (f) => <DividirFolga mes={seguinte} fechar={f} />)}>Dividir folga</Botao>
            : <Botao tom="secundario" onClick={() => ui.abrir('Registar ordenado', (f) => <FormOrdenado mes={seguinte} fechar={f} />)}>Registar ordenado</Botao>}
        </div></Seccao>}
        <Seccao titulo="Dívida total" acao={<Botao tom="texto" onClick={() => ir('dividas')}>Ver dívidas</Botao>}>
          {total <= 0.005 ? <p className="flex items-center gap-2 text-lg"><Check className="size-5 text-entra" />Não tens dívidas.{doc.perfil.modulos.divisao && ' Aplicam-se as regras da fase 2.'}</p> : <>
            <p className="font-titulo text-3xl font-bold">{eur(total)}</p>
            <p className="mb-4 text-tinta2">{`${doc.perfil.modulos.divisao ? 'Com o ordenado base' : 'Só com as prestações'}, ${zero ? `chega a zero em ${nomeMes(zero)}` : 'não chega a zero nos próximos 12 meses'}.`}</p>
            <Suspense fallback={<div className="h-52" />}><GraficoMeses dados={dados} series={[{ chave: 'divida', nome: 'Dívida no fim do mês', cor: COR('amortizar') }]} altura={208} descricao={`Evolução da dívida, de ${eur(dados[0].divida)} até ${zero ? `zero em ${nomeMes(zero)}` : eur(dados[dados.length - 1].divida)}`} /></Suspense>
          </>}
        </Seccao>
      </div>
      <div className="min-w-0 space-y-6">
        {doc.perfil.modulos.carteiras && <Seccao titulo="Carteiras" acao={<Botao tom="texto" onClick={() => ui.abrir('Transferir entre carteiras', (f) => <FormTransferencia fechar={f} />)}><ArrowLeftRight className="size-4" />Transferir</Botao>}>
          <ul className="divide-y divide-linha">{carteirasEmUso(doc).map((k) => {
            const I = IconeCarteira[k]
            return <li key={k} className="py-3"><div className="flex items-center gap-3"><I className="size-5 shrink-0" style={{ color: COR_CARTEIRA[k] }} aria-hidden /><span className="flex-1">{NOMES_CARTEIRA[k]}</span><strong className={`font-semibold ${s[k] < 0 ? 'text-sai' : ''}`}>{eur(s[k])}</strong></div>
              <div className="pl-8"><ResumoJuros doc={doc} k={k} /></div>
              {k === 'fundo_emergencia' && meta > 0 && <div className="mt-2 pl-8"><Barra valor={s[k]} max={meta} cor={COR('poupanca')} rotulo="Progresso do fundo de emergência" /><p className="mt-1 text-sm text-tinta2">{pct(Math.min(100, Math.max(0, Math.round((s[k] / meta) * 100))))} da meta de {eur(meta)}</p></div>}
            </li>
          })}</ul>
        </Seccao>}
        {!doc.perfil.modulos.carteiras && guardadoAParte(doc) > 0 && <Seccao titulo="Guardado à parte"><p className="font-titulo text-3xl font-bold">{eur(guardadoAParte(doc))}</p><p className="text-tinta2">Dinheiro que puseste de parte: extras e a parte da folga para poupar.</p><ResumoJuros doc={doc} k="fundo_emergencia" /></Seccao>}
        <Seccao titulo="Próximos pagamentos" acao={<Botao tom="texto" onClick={() => ir('pagamentos')}>Ver todos</Botao>}>
          <p className="mb-2 text-tinta2">Faltam pagar {eur(faltaPagar(doc, mes))} em {nomeMes(mes, false)}, com os limites de gasto incluídos.</p>
          {deste.length ? <ul className="divide-y divide-linha">{deste.map((p) => <li key={p.regular.id} className="flex items-center gap-3 py-3">
            <div className="min-w-0 flex-1"><p>{p.regular.nome}</p>{emAtraso(p, hoje()) ? <p className="text-sm font-semibold text-sai">Em atraso desde {dataPT(p.data!)}</p> : <p className="text-sm text-tinta2">{p.data ? dataPT(p.data) : 'Dia por definir'}</p>}</div><strong className="font-semibold">{eur(p.valor)}</strong></li>)}</ul>
            : <Vazio>Está tudo pago.</Vazio>}
        </Seccao>
      </div>
    </div>
  </Pagina>
}
