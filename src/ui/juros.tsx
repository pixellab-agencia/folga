/** Contas poupança com juros: configurar, ver quanto rendem e registar os juros quando entram. */
import { useState } from 'react'
import { Pencil, Plus, Percent, Trash2 } from 'lucide-react'
import { gravar, lerDoc, useDoc } from '../lib/armazem'
import { saldosCarteiras } from '../lib/estado'
import { dataPT, eur, hoje, lerValor, mesDe, paraCampo, pct, diaDoMes, diasNoMes } from '../lib/formato'
import { jurosDiarios, jurosEmFalta, jurosPorAno, jurosRecebidos, NOME_PERIODO, registarJuros, RETENCAO_PADRAO } from '../lib/juros'
import { NOMES_CARTEIRA } from '../lib/padroes'
import type { Carteira, Documento, Juros, PeriodoJuros, TipoCarteira } from '../lib/tipos'
import { Botao, BotaoIcone, CampoEuros, CampoTexto, Escolha, Formulario, Seccao, Vazio, useUi } from './base'

const PERIODOS: [PeriodoJuros, string][] = [['mensal', 'Todos os meses'], ['trimestral', 'De 3 em 3 meses'], ['semestral', 'De 6 em 6 meses'], ['anual', 'Uma vez por ano']]
/** Carteiras que podem ter juros. Sem o módulo de carteiras, só existe o «guardado à parte». */
const possiveis = (doc: Documento): TipoCarteira[] => doc.perfil.modulos.carteiras ? (Object.keys(NOMES_CARTEIRA) as TipoCarteira[]).filter((k) => k !== 'cartao_refeicao') : ['fundo_emergencia']
export const nomeCarteira = (doc: Documento, k: TipoCarteira) => (!doc.perfil.modulos.carteiras && k === 'fundo_emergencia' ? 'Guardado à parte' : NOMES_CARTEIRA[k])
const comJuros = (doc: Documento) => doc.carteiras.filter((c): c is Carteira & { juros: Juros } => !c.apagado && !!c.juros)

export function FormJuros({ fechar, carteira }: { fechar: () => void; carteira?: TipoCarteira }) {
  const doc = useDoc(), ui = useUi(), s = saldosCarteiras(doc)
  const livres = possiveis(doc).filter((k) => k === carteira || !doc.carteiras.find((c) => c.id === k)?.juros)
  const j0 = carteira ? doc.carteiras.find((c) => c.id === carteira)?.juros : undefined
  const [k, setK] = useState<TipoCarteira>(carteira ?? livres[0] ?? 'fundo_emergencia')
  const [taxa, setTaxa] = useState(j0 ? paraCampo(j0.taxaAnual) : ''), [per, setPer] = useState<PeriodoJuros>(j0?.periodicidade ?? 'mensal')
  const [ret, setRet] = useState(paraCampo(j0?.retencao ?? RETENCAO_PADRAO)), [prox, setProx] = useState(j0?.proximo ?? diaDoMes(mesDe(hoje()), diasNoMes(mesDe(hoje()))))
  const [tentou, setTentou] = useState(false)
  const t = lerValor(taxa), r = lerValor(ret)
  const okT = t !== null && t > 0 && t < 100, okR = r !== null && r >= 0 && r < 100
  const j = okT && okR ? { taxaAnual: t, periodicidade: per, retencao: r } : null
  return <Formulario texto={j0 ? 'Guardar' : 'Adicionar'} enviar={async () => {
    setTentou(true)
    if (!j || !prox) return
    const c = lerDoc()!.carteiras.find((x) => x.id === k)!
    await gravar('carteiras', { ...c, juros: { ...j, proximo: prox } })
    ui.avisar('Juros guardados'); fechar()
  }} extra={j0 && <Botao tom="secundario" onClick={async () => {
    const c = lerDoc()!.carteiras.find((x) => x.id === k)!
    await gravar('carteiras', { ...c, juros: undefined }); ui.avisar('Juros retirados'); fechar()
  }}><Trash2 className="size-4" />Tirar os juros</Botao>}>
    {!carteira && <Escolha rotulo="Onde está o dinheiro" valor={k} mudar={setK} opcoes={livres.map((x) => [x, nomeCarteira(doc, x)] as [TipoCarteira, string])} />}
    <CampoEuros rotulo="Taxa de juro anual (TANB)" sufixo="%" valor={taxa} mudar={setTaxa} autoFocus erro={tentou && !okT ? 'Escreve a taxa, por exemplo 2,5.' : null} ajuda="Está no contrato ou na app do banco." />
    <Escolha rotulo="O banco paga os juros" valor={per} mudar={setPer} opcoes={PERIODOS} />
    <div className="grid gap-4 sm:grid-cols-2">
      <CampoTexto rotulo="Próximo pagamento" tipo="date" valor={prox} mudar={setProx} erro={tentou && !prox ? 'Escolhe a data.' : null} />
      <CampoEuros rotulo="IRS retido" sufixo="%" valor={ret} mudar={setRet} erro={tentou && !okR ? 'Escreve um valor entre 0 e 99.' : null} ajuda="Em Portugal os bancos retêm 28%." />
    </div>
    {j && prox && (() => { const d = jurosDiarios(doc, k, { ...j, proximo: prox }, hoje()); return <p className="rounded-xl bg-suave px-4 py-3">
      A {dataPT(prox)} entram <strong>{eur(d.liquido)}</strong> de juros, já sem o IRS, contados pelo saldo de cada dia desde {dataPT(d.inicio)}{d.previstos > 0 ? ` (os dias que faltam contam com os ${eur(s[k])} de hoje)` : ''}. Com este saldo, são {eur(jurosPorAno(s[k], j))} por ano.</p> })()}
  </Formulario>
}

/** Linha curta para pôr por baixo de uma carteira. */
export function ResumoJuros({ doc, k }: { doc: Documento; k: TipoCarteira }) {
  const j = doc.carteiras.find((c) => c.id === k)?.juros
  if (!j) return null
  return <p className="mt-1 text-sm text-tinta2"><Percent className="mr-1 inline size-3.5 align-[-2px]" aria-hidden />Rende {pct(j.taxaAnual)} ao ano. Próximos juros: {eur(jurosDiarios(doc, k, j, hoje()).liquido)} a {dataPT(j.proximo)}.</p>
}

export function SeccaoJuros() {
  const doc = useDoc(), ui = useUi(), s = saldosCarteiras(doc), l = comJuros(doc), ano = hoje().slice(0, 4)
  const pode = possiveis(doc).some((k) => !doc.carteiras.find((c) => c.id === k)?.juros)
  return <Seccao titulo="Juros das poupanças" acao={pode && <Botao tom="texto" onClick={() => ui.abrir('Conta com juros', (f) => <FormJuros fechar={f} />)}><Plus className="size-4" />Adicionar</Botao>}>
    {l.length ? <ul className="divide-y divide-linha">{l.map((c) => <li key={c.id} className="flex items-center gap-3 py-2.5">
      <div className="min-w-0 flex-1"><p>{nomeCarteira(doc, c.id)}: {pct(c.juros.taxaAnual)} ao ano, {NOME_PERIODO[c.juros.periodicidade]}</p>
        <p className="text-sm text-tinta2">Próximos: {eur(jurosDiarios(doc, c.id, c.juros, hoje()).liquido)} a {dataPT(c.juros.proximo)} · {eur(jurosPorAno(s[c.id], c.juros))} por ano · recebidos em {ano}: {eur(jurosRecebidos(doc, c.id, ano))}</p></div>
      <BotaoIcone rotulo={`Editar juros de ${nomeCarteira(doc, c.id)}`} onClick={() => ui.abrir('Conta com juros', (f) => <FormJuros fechar={f} carteira={c.id} />)}><Pencil className="size-5" /></BotaoIcone></li>)}</ul>
      : <Vazio>Se tens dinheiro numa conta poupança que dá juros, adiciona a taxa e a app calcula quanto rende.</Vazio>}
  </Seccao>
}

/** Quando passa a data de pagamento: confirmar os juros que entraram. */
export function AvisoJuros() {
  const doc = useDoc(), ui = useUi(), h = hoje()
  const [adiados, setAdiados] = useState<string[]>(() => JSON.parse(sessionStorage.getItem('folga.jurosAdiados') ?? '[]'))
  const [outro, setOutro] = useState<TipoCarteira | null>(null), [valor, setValor] = useState('')
  const l = comJuros(doc).filter((c) => jurosEmFalta(c.juros, h) && !adiados.includes(`${c.id}:${c.juros.proximo}`))
  if (!l.length) return null
  return <>{l.map((c) => {
    const v = jurosDiarios(doc, c.id, c.juros, h).liquido, nome = nomeCarteira(doc, c.id)
    const registar = async (x: number) => { await registarJuros(c.id, x, h); setOutro(null); ui.avisar(`Juros de ${eur(x)} registados`) }
    const adiar = () => { const n = [...adiados, `${c.id}:${c.juros.proximo}`]; sessionStorage.setItem('folga.jurosAdiados', JSON.stringify(n)); setAdiados(n) }
    return <section key={c.id} className="rounded-3xl border-2 border-acao bg-folha p-5" aria-live="polite">
      <h2 className="text-xl">Já entraram os juros da conta «{nome}»?</h2>
      <p className="mt-1 text-tinta2">Deviam entrar a {dataPT(c.juros.proximo)}. Pelo saldo de cada dia, são {eur(v)} depois do IRS.</p>
      {outro === c.id ? <div className="mt-4 space-y-3">
        <CampoEuros rotulo="Quanto entrou?" valor={valor} mudar={setValor} autoFocus />
        <Botao grande className="w-full" onClick={() => { const x = lerValor(valor); if (x && x > 0) void registar(x) }}>Guardar</Botao>
      </div> : <div className="mt-4 flex flex-wrap gap-3">
        {v > 0 && <Botao onClick={() => void registar(v)}>Sim, entraram {eur(v)}</Botao>}
        <Botao tom="secundario" onClick={() => { setOutro(c.id); setValor(v > 0 ? paraCampo(v) : '') }}>{v > 0 ? 'Entrou outro valor' : 'Sim, registar'}</Botao>
        <Botao tom="secundario" onClick={adiar}>Ainda não</Botao>
      </div>}
    </section>
  })}</>
}
