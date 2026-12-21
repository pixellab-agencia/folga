/** Depois de registar o ordenado: para onde vai o dinheiro do mês, conta a conta, e o que fazer com o que sobra ou falta. */
import { Check } from 'lucide-react'
import { gravar, useDoc } from '../lib/armazem'
import { dividirExtra } from '../lib/acoes'
import { aplicarAmortizacao, calcularFase, divisaoCerta, somaDivisao } from '../lib/calculo'
import { EditorDivisao, useDivisao } from './divisao'
import { disponiveisParaAmortizar, dividasAtivas, dividaTotal, pagamentosDoMes, resumoMes, saldoDivida, saldosCarteiras } from '../lib/estado'
import { arred, dataPT, eur, hoje, mesDe, nomeMes } from '../lib/formato'
import { NOMES_CARTEIRA } from '../lib/padroes'
import { Aviso, Botao, useUi } from './base'
import { DividirFolga, FormTransferencia } from './formularios'

export function ParaOndeVai({ mes, fechar }: { mes: string; fechar: () => void }) {
  const doc = useDoc(), ui = useUi(), r = resumoMes(doc, mes)
  const pag = pagamentosDoMes(doc, mes), total = arred(pag.reduce((s, p) => s + p.valor, 0))
  const entra = arred(r.ordenado + r.cartao), sobra = r.folga
  const s = saldosCarteiras(doc)
  const cobrir = (['fundo_emergencia', 'lazer', 'investimento', 'reserva_irs'] as const).find((k) => s[k] > 0)
  const nome = nomeMes(mes, false)
  return <div className="space-y-5">
    <p>Entram <strong>{eur(entra)}</strong>{r.cartao > 0 && ` (${eur(r.ordenado)} de ordenado e ${eur(r.cartao)} de cartão refeição)`} para pagar {nome}.</p>
    <section>
      <h3 className="mb-1 text-lg">Contas de {nome}</h3>
      {pag.length ? <ul className="divide-y divide-linha">{pag.map((p) => <li key={p.regular.id} className="flex items-center gap-3 py-2.5">
        <div className="min-w-0 flex-1"><p className="break-words">{p.regular.nome}</p>
          <p className="text-sm text-tinta2">{[p.data ? `dia ${dataPT(p.data).slice(0, 5)}` : 'sem dia certo', p.regular.dividaId ? 'prestação' : p.regular.orcamento ? 'limite de gasto' : null].filter(Boolean).join(' · ')}</p></div>
        {p.pago && <Check className="size-5 shrink-0 text-entra" aria-label="Já pago" />}
        <strong className="font-semibold whitespace-nowrap">{eur(p.valor)}</strong></li>)}</ul>
        : <p className="text-tinta2">Não há contas registadas para {nome}.</p>}
      <div className="mt-1 flex justify-between gap-4 border-t border-linha pt-2 font-bold"><span>Total das contas</span><span className="whitespace-nowrap">{eur(total)}</span></div>
    </section>
    {sobra < 0
      ? <Aviso acao={cobrir && <Botao tom="secundario" onClick={() => { fechar(); ui.abrir(`Cobrir ${nome}`, (f) => <FormTransferencia fechar={f} de={cobrir} valor={Math.min(-sobra, s[cobrir])} mesCoberto={mes} />) }}>Cobrir com {NOMES_CARTEIRA[cobrir]}</Botao>}>
        O ordenado não chega para todas as contas: faltam <strong>{eur(-sobra)}</strong>. {r.coberto > 0 ? `Já cobriste ${eur(r.coberto)}. ` : ''}Dá para cobrir com comissões, um extra ou outra carteira.</Aviso>
      : doc.perfil.modulos.divisao && sobra > 0 && r.rendimentoEstimado
        ? <><p className="rounded-2xl bg-suave px-4 py-3">Quando o {r.ordenado > 0 ? 'ordenado' : 'rendimento'} de {nome} entrar e o registares, sobram cerca de <strong>{eur(sobra)}</strong> para dividir. Até lá, a folga é só uma previsão.</p>
          <Botao grande className="w-full" onClick={fechar}>Fechar</Botao></>
      : doc.perfil.modulos.divisao && sobra > 0
        ? <section><h3 className="mb-2 text-lg">{doc.perfil.modo === 'simples' ? `Sobram ${eur(sobra)}` : `Para onde vai a folga de ${eur(sobra)}`}</h3>
          {doc.perfil.modo === 'simples' ? <DividirFolgaSimples mes={mes} fechar={fechar} /> : <DividirFolga mes={mes} fechar={fechar} />}</section>
        : <><p className="rounded-2xl bg-suave px-4 py-3">Depois das contas, ficam <strong>{eur(Math.max(0, sobra))}</strong> para o dia a dia.</p>
          <Botao grande className="w-full" onClick={fechar}>Fechar</Botao></>}
    {sobra < 0 && <Botao grande tom="secundario" className="w-full" onClick={fechar}>Fechar</Botao>}
  </div>
}

/** No modo simples: a sugestão em frases curtas e um só botão. Os pormenores ficam para o modo normal. */
function DividirFolgaSimples({ mes, fechar }: { mes: string; fechar: () => void }) {
  const doc = useDoc(), ui = useUi(), r = resumoMes(doc, mes)
  const e = useDivisao(Math.max(0, r.folga), doc.regras.folga, calcularFase(dividaTotal(doc)), disponiveisParaAmortizar(doc, mes))
  const frases: [string, number][] = ([['Para o crédito, para acabar mais cedo', e.divisao.amortizar], ['Para guardar', e.divisao.poupanca], ['Para investir', e.divisao.investir], ['Para gastar em lazer', e.divisao.lazer], ['Para a reserva', e.divisao.margem]] as [string, number][]).filter(([, v]) => v > 0.005)
  return <div className="space-y-4">
    <p>A nossa sugestão:</p>
    <ul className="divide-y divide-linha">{frases.map(([t, v]) => <li key={t} className="flex justify-between gap-3 py-2.5 text-lg"><span>{t}</span><strong className="whitespace-nowrap">{eur(v)}</strong></li>)}</ul>
    <Botao grande className="w-full" disabled={!!e.erro || !divisaoCerta(r.folga, e.divisao)} onClick={() => {
      void gravar('fechos', { id: `folga-${mes}`, mes, data: hoje(), folga: arred(somaDivisao(e.divisao)), fase: e.fase, divisao: e.divisao, aplicacoes: e.aplicacoes, base: 'planeadas' })
      ui.avisar('Feito'); fechar()
    }}>Está bem</Botao>
    <Botao grande tom="secundario" className="w-full" onClick={fechar}>Agora não</Botao>
  </div>
}

/** Rendimentos que já vêm com o IRS descontado e que se dividem como a folga do ordenado. */
const COMO_ORDENADO = new Set(['subsidio_ferias', 'subsidio_natal'])

/** Um extra acabado de registar: dividir pelas regras das comissões, pagar crédito, guardar ou usar no mês. */
export function DividirExtra({ entradaId, fechar }: { entradaId: string; fechar: () => void }) {
  const doc = useDoc(), ui = useUi()
  const e = doc.entradas.find((x) => x.id === entradaId)
  const valor = e?.valorLiquido ?? 0
  const comoOrdenado = !!e && COMO_ORDENADO.has(e.tipo), tabela = comoOrdenado ? doc.regras.folga : doc.regras.comissoes
  const nomeRegra = comoOrdenado ? 'Regras da folga do ordenado' : 'Regras das comissões'
  const div = useDivisao(valor, tabela, calcularFase(dividaTotal(doc)), disponiveisParaAmortizar(doc, e?.mesOrcamento ?? mesDe(hoje())))
  if (!e) return null
  const credito = dividasAtivas(doc).some((d) => saldoDivida(doc, d) > 0)
  const usar = async () => { await gravar('entradas', { ...e, usoExtra: 'mes' }); ui.avisar('Fica para gastar este mês'); fechar() }
  const guardar = async () => { await gravar('entradas', { ...e, carteiraDestino: 'fundo_emergencia', usoExtra: 'guardar' }); ui.avisar('Guardado à parte'); fechar() }
  const amortizar = async () => { await dividirExtra(e.id, { amortizar: valor, poupanca: 0, investir: 0, lazer: 0, margem: 0 }, aplicarAmortizacao(valor, disponiveisParaAmortizar(doc, e.mesOrcamento)).aplicacoes); ui.avisar('Crédito amortizado'); fechar() }
  if (!doc.perfil.modulos.divisao) {
    return <div className="space-y-3">
      <p>O que queres fazer com estes {eur(valor)}?</p>
      <Botao grande className="w-full" onClick={() => void guardar()}>Guardar</Botao>
      {credito && <Botao grande tom="secundario" className="w-full" onClick={() => void amortizar()}>Pagar o crédito mais depressa</Botao>}
      <Botao grande tom="secundario" className="w-full" onClick={() => void usar()}>Usar este mês</Botao>
    </div>
  }
  return <div className="space-y-4">
    <p className="text-tinta2">Sugestão pelo teu plano de divisão ({nomeRegra.toLowerCase()}). Podes ajustar os valores antes de confirmar.</p>
    <EditorDivisao doc={doc} e={div} tabela={tabela} nomeRegra={nomeRegra} />
    <Botao grande className="w-full" disabled={!!div.erro || !divisaoCerta(valor, div.divisao)} onClick={async () => { await dividirExtra(e.id, div.divisao, div.aplicacoes); ui.avisar('Dinheiro dividido'); fechar() }}>Confirmar divisão</Botao>
    <section className="space-y-2 border-t border-linha pt-4">
      <p className="text-tinta2">Ou, em vez de dividir:</p>
      <div className="grid gap-2 sm:grid-cols-3">
        <Botao tom="secundario" className="w-full" onClick={() => void guardar()}>Guardar tudo</Botao>
        {credito && <Botao tom="secundario" className="w-full" onClick={() => void amortizar()}>Tudo para o crédito</Botao>}
        <Botao tom="secundario" className="w-full" onClick={() => void usar()}>Usar este mês</Botao>
      </div>
    </section>
  </div>
}
