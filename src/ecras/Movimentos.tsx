import { useState, type ReactNode } from 'react'
import { Check, Pencil, Plus, Trash2, Undo2 } from 'lucide-react'
import { apagar, useDoc } from '../lib/armazem'
import { CATEGORIAS, emAtraso, gastoDoTeto, grupoEntrada, mediaMensal, mesCorrente, orcamentoPorCategoria, pagamentosDoMes, saldoDivida, vivos, type PagamentoMes } from '../lib/estado'
import { arred, dataPT, eur, hoje, mesDe, nomeMes } from '../lib/formato'
import { NOMES_CARTEIRA } from '../lib/padroes'
import type { Categoria, Regular } from '../lib/tipos'
import { Barra, Botao, BotaoIcone, Escolha, Pagina, Seccao, Segmentos, SeletorMes, useUi, Valor, Vazio } from '../ui/base'
import { apagarDivida, AVISO_APAGAR_DIVIDA, AVISO_APAGAR_REGULAR, CATS, DetalheComissao, FormDespesa, FormDivida, FormEntrada, FormRegular, FREQUENCIAS, NOME_PROJETO, NOME_TIPO } from '../ui/formularios'
import { ir } from '../ui/rota'
import { marcarPago } from '../lib/acoes'

function Linha({ titulo, nota, valor, abrir }: { titulo: ReactNode; nota: ReactNode; valor: ReactNode; abrir: () => void }) {
  return <li><button type="button" onClick={abrir} className="-mx-2 flex min-h-14 w-[calc(100%+1rem)] items-center gap-3 rounded-xl px-2 py-2.5 text-left hover:bg-suave">
    <span className="min-w-0 flex-1"><span className="block truncate">{titulo}</span><span className="block text-sm text-tinta2">{nota}</span></span>{valor}</button></li>
}
const BotaoNovo = ({ children, onClick }: { children: ReactNode; onClick: () => void }) => <Botao onClick={onClick}><Plus className="size-5" />{children}</Botao>

export function Entradas() {
  const doc = useDoc(), ui = useUi()
  const [mes, setMes] = useState(mesDe(hoje())), [filtro, setFiltro] = useState<'todas' | 'ordenado' | 'comissao' | 'extra'>('todas')
  const linhas = [
    ...vivos(doc.entradas).map((e) => ({
      id: e.id, data: e.data, grupo: grupoEntrada(e.tipo), valor: e.valorLiquido, conta: !e.previsto, titulo: e.descricao || NOME_TIPO[e.tipo],
      nota: [dataPT(e.data), e.projeto ? NOME_PROJETO[e.projeto] : NOME_TIPO[e.tipo], e.previsto ? 'previsto' : `paga ${nomeMes(e.mesOrcamento, false)}`].join(', '),
      abrir: () => ui.abrir('Editar entrada', (f) => <FormEntrada editar={e} fechar={f} />),
    })),
    ...vivos(doc.comissoes).map((c) => ({
      id: c.id, data: c.data, grupo: 'comissao', valor: c.valorLiquidoRecebido, conta: true, titulo: 'Comissão', nota: `${dataPT(c.data)}${c.anulacao ? `, anulados ${eur(c.anulacao.valor)}` : ''}`,
      abrir: () => ui.abrir('Comissão', (f) => <DetalheComissao c={c} fechar={f} />),
    })),
  ].filter((l) => mesDe(l.data) === mes && (filtro === 'todas' || l.grupo === filtro)).sort((a, b) => b.data.localeCompare(a.data))
  const total = arred(linhas.filter((l) => l.conta).reduce((s, l) => s + l.valor, 0))
  const nova = () => ui.abrir('Registar entrada', (f) => <FormEntrada fechar={f} />)
  return <Pagina titulo="Entradas" acao={<BotaoNovo onClick={nova}>Registar entrada</BotaoNovo>}>
    <div className="flex flex-wrap items-center gap-3"><SeletorMes mes={mes} mudar={setMes} /><Segmentos rotulo="Tipo" valor={filtro} mudar={setFiltro} opcoes={[['todas', 'Todas'], ['ordenado', doc.perfil.modelo === 'reformado' ? 'Pensão' : 'Ordenado'], ['comissao', 'Comissões'], ['extra', 'Extras']]} /></div>
    <Seccao titulo={`Recebido: ${eur(total)}`}>
      {linhas.length ? <ul className="divide-y divide-linha">{linhas.map((l) => <Linha key={l.id} titulo={l.titulo} nota={l.nota} abrir={l.abrir} valor={l.conta ? <Valor v={l.valor} sentido="entra" /> : <span className="text-tinta2">{eur(l.valor)}</span>} />)}</ul>
        : <Vazio acao={<Botao tom="secundario" onClick={nova}>Registar entrada</Botao>}>Ainda não há entradas em {nomeMes(mes)}.</Vazio>}
    </Seccao>
  </Pagina>
}

export function Despesas() {
  const doc = useDoc(), ui = useUi()
  const [mes, setMes] = useState(mesDe(hoje())), [cat, setCat] = useState<Categoria | 'todas'>('todas')
  const lista = vivos(doc.despesas).filter((d) => mesDe(d.data) === mes && (cat === 'todas' || d.categoria === cat)).sort((a, b) => b.data.localeCompare(a.data))
  const orc = orcamentoPorCategoria(doc, mes)
  const nova = () => ui.abrir('Registar despesa', (f) => <FormDespesa fechar={f} />)
  return <Pagina titulo="Despesas" acao={<BotaoNovo onClick={nova}>Registar despesa</BotaoNovo>}>
    <SeletorMes mes={mes} mudar={setMes} />
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start">
      <Seccao titulo={`Gasto: ${eur(lista.reduce((s, d) => s + d.valor, 0))}`}>
        <div className="mb-3 max-w-xs"><Escolha rotulo="Categoria" valor={cat} mudar={setCat} opcoes={[['todas', 'Todas'], ...CATS, ['dividas', CATEGORIAS.dividas]]} /></div>
        {lista.length ? <ul className="divide-y divide-linha">{lista.map((d) => <Linha key={d.id} titulo={d.descricao || CATEGORIAS[d.categoria]} nota={`${dataPT(d.data)}, ${CATEGORIAS[d.categoria]}, ${NOMES_CARTEIRA[d.carteiraOrigem]}`}
          valor={<Valor v={d.valor} sentido="sai" />} abrir={() => ui.abrir('Editar despesa', (f) => <FormDespesa editar={d} fechar={f} />)} />)}</ul>
          : <Vazio acao={<Botao tom="secundario" onClick={nova}>Registar despesa</Botao>}>Ainda não há despesas em {nomeMes(mes)}.</Vazio>}
      </Seccao>
      <Seccao titulo="Comparação com o orçamento" acao={<Botao tom="texto" onClick={() => ir('pagamentos')}>Editar</Botao>}>
        {orc.length ? <ul className="space-y-4">{orc.map((o) => <li key={o.categoria}>
          <div className="mb-1.5 flex justify-between gap-3"><span>{CATEGORIAS[o.categoria]}</span><span className="whitespace-nowrap"><strong className="font-semibold">{eur(o.gasto)}</strong>{o.orcado > 0 && <span className="text-tinta2"> de {eur(o.orcado)}</span>}</span></div>
          {o.orcado > 0 && <Barra valor={o.gasto} max={o.orcado} cor={o.gasto > o.orcado + 0.005 ? 'var(--sai)' : undefined} rotulo={CATEGORIAS[o.categoria]} />}
          {o.orcado > 0 && o.gasto > o.orcado + 0.005 && <p className="mt-1 text-sm text-sai">Passaste {eur(o.gasto - o.orcado)} do previsto.</p>}
        </li>)}</ul> : <Vazio>Não há despesas previstas para este mês.</Vazio>}
      </Seccao>
    </div>
  </Pagina>
}

/** A categoria só se repete quando o nome não a diz já. */
const categoriaSeDifere = (r: Regular) => (CATEGORIAS[r.categoria] === r.nome || r.dividaId ? null : CATEGORIAS[r.categoria])
const notaRegular = (r: Regular) => [
  r.orcamento ? 'Limite do mês' : FREQUENCIAS.find(([k]) => k === r.frequencia)![1], !r.orcamento && (r.diaDoMes ? `dia ${r.diaDoMes}` : 'dia por definir'), categoriaSeDifere(r),
  !r.ativo && 'inativo', r.dataFim && (r.dataFim < hoje() ? `acabou em ${dataPT(r.dataFim)}` : `acaba em ${dataPT(r.dataFim)}`),
].filter(Boolean).join(', ')

/** Todos os pagamentos regulares, sem depender do mês. */
function GerirRegulares({ novo, editar }: { novo: () => void; editar: (r: Regular) => void }) {
  const doc = useDoc(), ui = useUi()
  const todos = vivos(doc.regulares), acabou = (r: Regular) => !r.ativo || (!!r.dataFim && r.dataFim < hoje())
  const proprios = todos.filter((r) => !r.dividaId), ativos = proprios.filter((r) => !acabou(r)), parados = proprios.filter(acabou)
  const prestacoes = todos.filter((r) => { const d = doc.dividas.find((x) => x.id === r.dividaId); return d && !d.apagado && d.ativa && saldoDivida(doc, d) > 0 })
  const remover = async (r: Regular) => {
    if (await ui.confirmar({ titulo: `Apagar ${r.nome}?`, texto: r.dividaId ? AVISO_APAGAR_DIVIDA : AVISO_APAGAR_REGULAR, botao: 'Apagar', perigo: true })) { await (r.dividaId ? apagarDivida(r.dividaId) : apagar('regulares', r.id)); ui.avisar('Apagado') }
  }
  const lista = (l: Regular[]) => <ul className="divide-y divide-linha">{l.map((r) => <li key={r.id} className="flex items-center gap-1 py-2">
    <div className="min-w-0 flex-1"><p>{r.nome}</p><p className="text-sm text-tinta2">{notaRegular(r)}</p></div>
    <strong className="pl-2 font-semibold whitespace-nowrap">{eur(r.valor)}</strong>
    <BotaoIcone rotulo={`Editar ${r.nome}`} onClick={() => editar(r)}><Pencil className="size-5" /></BotaoIcone>
    <BotaoIcone rotulo={`Apagar ${r.nome}`} className="-mr-2 -ml-1" onClick={() => void remover(r)}><Trash2 className="size-5" /></BotaoIcone>
  </li>)}</ul>
  return <>
    <Seccao titulo={ativos.length ? `Em média, ${eur(mediaMensal(ativos))} por mês` : 'Contas e limites'}>
      {ativos.length ? lista(ativos) : <Vazio acao={<Botao tom="secundario" onClick={novo}>Novo pagamento</Botao>}>Junta aqui o que pagas sempre: renda, luz, telemóvel, seguros.</Vazio>}
    </Seccao>
    {prestacoes.length > 0 && <Seccao titulo={`Prestações das dívidas, ${eur(mediaMensal(prestacoes))} por mês`}>{lista(prestacoes)}</Seccao>}
    {parados.length > 0 && <Seccao titulo="Inativos ou terminados">{lista(parados)}</Seccao>}
  </>
}

export function Pagamentos() {
  const doc = useDoc(), ui = useUi()
  const [mes, setMes] = useState(mesCorrente(doc, hoje())), [vista, setVista] = useState<'mes' | 'todos'>('mes')
  const pag = pagamentosDoMes(doc, mes), unicos = pag.filter((p) => !p.regular.orcamento), tetos = pag.filter((p) => p.regular.orcamento)
  const novo = () => ui.abrir('Novo pagamento', (f) => <FormRegular fechar={f} />)
  const editar = (r: Regular) => { const d = doc.dividas.find((x) => x.id === r.dividaId); ui.abrir(d ? 'Editar dívida' : 'Editar pagamento', (f) => (d ? <FormDivida editar={d} fechar={f} /> : <FormRegular editar={r} fechar={f} />)) }
  const alternar = async (p: PagamentoMes) => {
    const r = p.regular
    if (p.pago) {
      if (await ui.confirmar({ titulo: `${r.nome} não está pago?`, texto: 'A despesa correspondente é apagada.', botao: 'Marcar por pagar', perigo: true })) { apagar('despesas', p.pago.despesaId); ui.avisar('Marcado por pagar') }
      return
    }
    await marcarPago(p, mes)
    ui.avisar(`Pago: ${r.nome}`)
  }
  return <Pagina titulo="Pagamentos regulares" acao={<BotaoNovo onClick={novo}>Novo pagamento</BotaoNovo>}>
    <div className="flex flex-wrap items-center gap-3"><Segmentos rotulo="Vista" valor={vista} mudar={setVista} opcoes={[['mes', 'Pagar no mês'], ['todos', 'Gerir todos']]} />{vista === 'mes' && <SeletorMes mes={mes} mudar={setMes} />}</div>
    {vista === 'todos' ? <GerirRegulares novo={novo} editar={editar} /> : <>
    <Seccao titulo="Contas do mês">
      {unicos.length ? <ul className="divide-y divide-linha">{unicos.map((p) => <li key={p.regular.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
        <button type="button" onClick={() => editar(p.regular)} className="min-w-0 basis-full rounded-lg text-left hover:underline sm:flex-1 sm:basis-0"><span className="block">{p.regular.nome}</span>
          <span className={`block text-sm ${emAtraso(p, hoje()) ? 'font-semibold text-sai' : 'text-tinta2'}`}>{[p.pago ? `Pago em ${dataPT(p.pago.data)}` : emAtraso(p, hoje()) ? `Em atraso: venceu a ${dataPT(p.data!)}` : p.data ? `Vence a ${dataPT(p.data)}` : 'Dia por definir', p.regular.dividaId ? 'prestação' : categoriaSeDifere(p.regular)].filter(Boolean).join(', ')}</span></button>
        <strong className="flex-1 font-semibold sm:flex-none">{eur(p.valor)}</strong>
        {p.pago ? <Botao tom="secundario" onClick={() => alternar(p)}><Undo2 className="size-4" />Pago</Botao> : <Botao onClick={() => alternar(p)}><Check className="size-4" />Marcar pago</Botao>}
      </li>)}</ul> : <Vazio acao={<Botao tom="secundario" onClick={novo}>Novo pagamento</Botao>}>Não há pagamentos em {nomeMes(mes)}.</Vazio>}
    </Seccao>
    {tetos.length > 0 && <Seccao titulo="Limites do mês"><ul className="space-y-4">{tetos.map((p) => { const g = gastoDoTeto(doc, p.regular, mes); return <li key={p.regular.id}>
      <button type="button" onClick={() => editar(p.regular)} className="mb-1.5 flex w-full justify-between gap-3 rounded-lg text-left hover:underline"><span>{p.regular.nome}</span><span className="whitespace-nowrap">{eur(g)} <span className="text-tinta2">de {eur(p.valor)}</span></span></button>
      <Barra valor={g} max={p.valor} cor={g > p.valor + 0.005 ? 'var(--sai)' : undefined} rotulo={p.regular.nome} /></li> })}</ul></Seccao>}
    </>}
  </Pagina>
}
