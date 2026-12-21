/** Modo simples: um número, poucos botões, letra grande e palavras do dia a dia. */
import { useState } from 'react'
import { ArrowDownLeft, Check, ChevronLeft, Landmark, Undo2, Minus, Plus, Settings } from 'lucide-react'
import { apagar, gravar, gravarPerfil, useDoc } from '../lib/armazem'
import { apagarRecebido, GASTOS, jaRegistado, marcarPago, mesDoFim, mesDoRecebido, mesesPoupados, NOME_ENTRADA, porPagar, prestacoesEmFalta, registarGasto, registarRecebido, tipoBase } from '../lib/acoes'
import { CATEGORIAS, dividasAtivas, emAtraso, guardadoAParte, mesCorrente, podeGastar, saldoDivida, vivos, type PagamentoMes } from '../lib/estado'
import { diasNoMes, eur, hoje, lerValor, maiuscula, nomeMes, paraCampo } from '../lib/formato'
import { sair, useNuvem } from '../lib/nuvem'
import type { Categoria, TipoEntrada, UsoExtra } from '../lib/tipos'
import { Botao, CampoEuros, Seccao, useUi } from '../ui/base'
import { DividirExtra, ParaOndeVai } from '../ui/destino'
import { AvisoJuros, ResumoJuros, SeccaoJuros } from '../ui/juros'
import { AvisoSubsidio, FormLembrete, LigarNotificacoes, PerguntaOrdenado, resumoLembrete } from '../ui/lembretes'
import { ir } from '../ui/rota'
import { Alteracoes, BotaoPedirAjuda, QuemMeAjuda } from './Familia'
import { Conta } from './Acesso'

function Topo({ titulo, voltar = true }: { titulo: string; voltar?: boolean }) {
  return <header className="mb-5 flex items-center gap-2">
    {voltar && <button type="button" onClick={() => ir('inicio')} aria-label="Voltar ao início" className="-ml-2 flex size-14 items-center justify-center rounded-2xl hover:bg-suave"><ChevronLeft className="size-8" /></button>}
    <h1 className="min-w-0 text-3xl break-words">{titulo}</h1>
  </header>
}
const Moldura = ({ children }: { children: React.ReactNode }) => <main className="mx-auto w-full max-w-xl px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-12 break-words">{children}</main>

/** O número grande ocupa a largura do ecrã sem a passar: quanto mais algarismos, mais pequena a letra. */
const tamanhoNumero = (t: string) => `min(3.75rem, calc((100vw - 5rem) / ${(t.length * 0.55).toFixed(2)}))`

export function InicioSimples() {
  const doc = useDoc(), ui = useUi()
  const mes = mesCorrente(doc, hoje()), p = podeGastar(doc, mes), falta = porPagar(doc, mes)
  const ultimo = `${diasNoMes(mes)} de ${nomeMes(mes, false)}`, guardado = guardadoAParte(doc)
  return <Moldura>
    <div className="space-y-5">
      <section className="rounded-3xl bg-painel p-5 text-sobre-painel sm:p-6">
        <h1 className="text-lg font-semibold text-sobre-painel2">Podes gastar até {ultimo}</h1>
        <p className={`mt-1 font-titulo leading-tight font-extrabold whitespace-nowrap ${p.valor < 0 ? 'text-[#ffb4ab]' : ''}`} style={{ fontSize: tamanhoNumero(eur(p.valor)) }}>{eur(p.valor)}</p>
        <p className="mt-2 text-sobre-painel2">{p.valor < 0 ? 'Gastaste mais do que entrou este mês.' : 'Já tirámos as contas e as prestações que faltam pagar.'}{p.estimado && ' Ainda falta registar o dinheiro deste mês.'}</p>
      </section>
      <PerguntaOrdenado />
      <AvisoJuros />
      <AvisoSubsidio mes={mes} />
      {guardado > 0 && <div className="rounded-2xl bg-suave px-5 py-4"><p className="text-lg">Guardado à parte: <strong>{eur(guardado)}</strong></p><ResumoJuros doc={doc} k="fundo_emergencia" /></div>}
      <div className="grid gap-3">
        <Botao grande className="w-full" onClick={() => ir('gastei')}><Minus className="size-6" />Gastei dinheiro</Botao>
        <Botao grande tom="secundario" className="w-full" onClick={() => ir('recebi')}><Plus className="size-6" />Recebi dinheiro</Botao>
      </div>
      <Seccao titulo="Falta pagar este mês">
        {falta.length ? <ul className="divide-y divide-linha">{falta.map((x) => <li key={x.regular.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-3">
          <div className="min-w-0 flex-1"><p className="font-semibold">{x.regular.nome}</p>
            {emAtraso(x, hoje()) ? <p className="font-semibold text-sai">Em atraso: era no dia {Number(x.data!.slice(8))} · {eur(x.valor)}</p> : <p className="text-tinta2">{x.data ? `Dia ${Number(x.data.slice(8))}` : 'Sem dia certo'} · {eur(x.valor)}</p>}</div>
          <Botao tom="secundario" className="w-full sm:w-auto" onClick={() => ui.abrir(`Pagaste ${x.regular.nome}?`, (f) => <JaPaguei p={x} mes={mes} fechar={f} />)}><Check className="size-5" />Já paguei</Botao>
        </li>)}</ul> : <p className="flex items-center gap-2"><Check className="size-6 text-entra" />Está tudo pago.</p>}
      </Seccao>
      {dividasAtivas(doc).some((d) => saldoDivida(doc, d) > 0) && <Botao grande tom="secundario" className="w-full" onClick={() => ir('credito')}><Landmark className="size-6" />O meu crédito</Botao>}
      <UltimosRegistos mes={mes} />
      <BotaoPedirAjuda className="w-full" />
      <Botao grande tom="texto" className="w-full" onClick={() => ir('definicoes')}><Settings className="size-6" />Definições</Botao>
    </div>
  </Moldura>
}

/** Confirma o pagamento e o valor: contas como a água ou a luz mudam de mês para mês. */
function JaPaguei({ p, mes, fechar }: { p: PagamentoMes; mes: string; fechar: () => void }) {
  const ui = useUi()
  const [valor, setValor] = useState(paraCampo(p.valor)), [tentou, setTentou] = useState(false)
  const v = lerValor(valor), ok = v !== null && v > 0
  return <div className="space-y-5">
    <CampoEuros rotulo="Quanto pagaste?" valor={valor} mudar={setValor} erro={tentou && !ok ? 'Escreve quanto pagaste, por exemplo 20,50.' : null} ajuda={p.regular.dividaId ? undefined : 'Se a conta deste mês veio diferente, muda o valor.'} />
    <Botao grande className="w-full" onClick={async () => { setTentou(true); if (!ok) return; await marcarPago(p, mes, v!); ui.avisar(`Pago: ${p.regular.nome}`); fechar() }}><Check className="size-6" />Sim, já paguei</Botao>
    <Botao grande tom="secundario" className="w-full" onClick={fechar}>Ainda não</Botao>
  </div>
}

/** O que a pessoa registou este mês, para corrigir um engano (por exemplo 1240 em vez de 12,40) sem pedir ajuda. */
function UltimosRegistos({ mes }: { mes: string }) {
  const doc = useDoc(), ui = useUi()
  const l = [
    ...vivos(doc.despesas).filter((d) => (d.mesRegular ?? d.data.slice(0, 7)) === mes).map((d) => ({ id: d.id, upd: d.upd, entra: false, nome: d.descricao || CATEGORIAS[d.categoria], valor: d.valor, data: d.data, pago: !!d.regularId })),
    ...vivos(doc.entradas).filter((e) => !e.previsto && (e.data.slice(0, 7) === mes || e.mesOrcamento === mes)).map((e) => ({ id: e.id, upd: e.upd, entra: true, nome: e.descricao || NOME_ENTRADA[e.tipo], valor: e.valorLiquido, data: e.data, pago: false })),
  ].filter((x, i, t) => t.findIndex((y) => y.id === x.id) === i).sort((a, b) => b.upd - a.upd).slice(0, 5)
  if (!l.length) return null
  const desfazer = async (x: (typeof l)[number]) => {
    const texto = x.entra ? 'O dinheiro deixa de contar. Se pagaste o crédito com ele, essa amortização também é desfeita.' : x.pago ? 'A conta volta a aparecer em «Falta pagar».' : 'O gasto deixa de contar.'
    if (!(await ui.confirmar({ titulo: `Apagar «${x.nome}» de ${eur(x.valor)}?`, texto, botao: 'Apagar', perigo: true }))) return
    await (x.entra ? apagarRecebido(x.id) : apagar('despesas', x.id)); ui.avisar('Apagado')
  }
  return <Seccao titulo="O que registaste por último">
    <ul className="divide-y divide-linha">{l.map((x) => <li key={x.id} className="flex items-center gap-3 py-3">
      <div className="min-w-0 flex-1"><p className="font-semibold">{x.nome}</p><p className="text-tinta2">{x.entra ? 'Recebeste' : x.pago ? 'Pagaste' : 'Gastaste'} <span className="whitespace-nowrap">{eur(x.valor)}</span></p><p className="text-sm text-tinta2">Dia {Number(x.data.slice(8, 10))}</p></div>
      <Botao tom="texto" className="shrink-0 !px-1" aria-label={`Apagar ${x.nome}`} onClick={() => void desfazer(x)}><Undo2 className="size-5" />Apagar</Botao>
    </li>)}</ul>
    <p className="mt-2 text-sm text-tinta2">Enganaste-te? Apaga e regista outra vez.</p>
  </Seccao>
}

export function Gastei() {
  const ui = useUi()
  const [valor, setValor] = useState(''), [cat, setCat] = useState<[string, Categoria] | null>(null), [tentou, setTentou] = useState(false)
  const v = lerValor(valor)
  return <Moldura><Topo titulo="Quanto gastaste?" />
    <div className="space-y-5">
      <CampoEuros rotulo="Valor" valor={valor} mudar={setValor} autoFocus erro={tentou && !(v && v > 0) ? 'Escreve quanto gastaste, por exemplo 12,40.' : null} />
      <div><p className="mb-2 font-semibold">Para quê?</p>
        <div className="grid grid-cols-2 gap-3">{GASTOS.map(([n, c]) => <button key={n} type="button" aria-pressed={cat?.[0] === n} onClick={() => setCat([n, c])}
          className={`min-h-16 rounded-2xl px-3 text-lg font-semibold ${cat?.[0] === n ? 'bg-acao text-sobre-acao' : 'bg-folha hover:bg-suave'}`}>{n}</button>)}</div>
        {tentou && !cat && <p role="alert" className="mt-2 text-sai">Escolhe para quê foi.</p>}
      </div>
      <Botao grande className="w-full" onClick={async () => {
        setTentou(true)
        // Num ecrã pequeno o erro pode estar lá em cima: leva a pessoa até ao que falta.
        if (!v || v <= 0) { const c = document.querySelector<HTMLInputElement>('main input'); c?.scrollIntoView({ block: 'center', behavior: 'smooth' }); c?.focus({ preventScroll: true }); return }
        if (!cat) return
        await registarGasto(v, cat[0], cat[1]); ui.avisar('Gasto guardado'); ir('inicio')
      }}>Guardar</Botao>
    </div>
  </Moldura>
}

const EXTRAS: TipoEntrada[] = ['subsidio_ferias', 'subsidio_natal', 'horas_extra', 'comissao', 'premio', 'outro']
/** Recebi dinheiro: o que foi, quanto, e para um extra, o que fazer com ele. Também serve como janela no modo normal. */
export function Recebi({ fechar }: { fechar?: () => void }) {
  const doc = useDoc(), ui = useUi(), base = tipoBase(doc)
  const [tipo, setTipo] = useState<TipoEntrada | null>(null), [valor, setValor] = useState(''), [passo, setPasso] = useState<'tipo' | 'valor' | 'uso' | 'repetido'>('tipo')
  const v = lerValor(valor), ok = v !== null && v > 0
  const temCredito = dividasAtivas(doc).some((d) => saldoDivida(doc, d) > 0)
  const cartao = doc.perfil.modulos.cartaoRefeicao && vivos(doc.fontes).some((f) => f.tipo === 'subsidio_refeicao')
  const opcoes: TipoEntrada[] = [base, ...(cartao ? ['subsidio_refeicao' as const] : []), ...EXTRAS.filter((t) => doc.perfil.extras.includes(t) || t === 'outro' || !doc.perfil.extras.length)]
  const semPergunta = (t: TipoEntrada) => t === base || t === 'subsidio_refeicao'
  // Com o plano de divisão ligado, um extra segue o plano (como uma comissão); sem ele, pergunta-se o que fazer.
  const comDivisao = doc.perfil.modulos.divisao
  const acabar = async (uso?: UsoExtra) => {
    const { mes, id } = await registarRecebido(tipo!, v!, uso)
    const dividir = !semPergunta(tipo!) && comDivisao && !uso
    ui.avisar(uso === 'guardar' ? 'Guardado à parte' : uso === 'credito' ? 'Crédito amortizado' : dividir ? `${NOME_ENTRADA[tipo!]} registado` : 'Dinheiro registado')
    if (fechar) fechar(); else ir('inicio')
    if (tipo === base) ui.abrir(`Para onde vai o dinheiro de ${nomeMes(mes, false)}`, (f) => <ParaOndeVai mes={mes} fechar={f} />)
    else if (dividir) ui.abrir(`Para onde vão estes ${eur(v!)}`, (f) => <DividirExtra entradaId={id} fechar={f} />)
  }
  // O ordenado (ou o cartão) desse mês já está registado: pergunta-se antes de o contar duas vezes.
  const mesRep = tipo && semPergunta(tipo) ? mesDoRecebido(doc, tipo) : null
  const repetido = mesRep ? jaRegistado(doc, tipo!, mesRep) : undefined
  const corrigir = async () => {
    await gravar('entradas', { ...repetido!, valorLiquido: v! })
    ui.avisar('Valor corrigido')
    if (fechar) fechar(); else ir('inicio')
  }
  const corpo = passo === 'repetido' && repetido ? <div className="space-y-3">
      <p className="text-xl font-semibold">Já está registado: {NOME_ENTRADA[tipo!]} de {nomeMes(mesRep!, false)}, {eur(repetido.valorLiquido)}.</p>
      <p className="text-tinta2">É o mesmo dinheiro? Se for, não o registes outra vez, senão conta a dobrar.</p>
      <Botao grande className="w-full" onClick={() => void corrigir()}>É o mesmo: fica {eur(v!)}</Botao>
      <Botao grande tom="secundario" className="w-full" onClick={() => void acabar()}>Não, é outro dinheiro</Botao>
      <Botao tom="texto" className="w-full" onClick={() => setPasso('valor')}>Voltar</Botao>
    </div>
    : passo === 'tipo' ? <div className="grid gap-3">{opcoes.map((t) => <Botao key={t} grande tom={t === base ? 'principal' : 'secundario'} className="w-full" onClick={() => { setTipo(t); setPasso('valor') }}><ArrowDownLeft className="size-6" />{NOME_ENTRADA[t]}</Botao>)}</div>
    : passo === 'valor' ? <div className="space-y-5">
      <p className="text-xl font-semibold">{NOME_ENTRADA[tipo!]}</p>
      <CampoEuros rotulo="Quanto recebeste?" valor={valor} mudar={setValor} autoFocus />
      <Botao grande className="w-full" disabled={!ok} onClick={() => (repetido ? setPasso('repetido') : semPergunta(tipo!) || comDivisao ? void acabar() : setPasso('uso'))}>Continuar</Botao>
      <Botao tom="texto" className="w-full" onClick={() => setPasso('tipo')}>Voltar</Botao>
    </div>
    : <div className="space-y-3">
      <p className="text-xl font-semibold">O que queres fazer com estes {eur(v!)}?</p>
      <Botao grande className="w-full" onClick={() => void acabar('guardar')}>Guardar</Botao>
      {temCredito && <Botao grande tom="secundario" className="w-full flex-col !gap-0 py-2" onClick={() => void acabar('credito')}>Pagar o crédito mais depressa
        {mesesPoupados(doc, v!) > 0 && <span className="text-base font-normal">Acaba {mesesPoupados(doc, v!)} {mesesPoupados(doc, v!) === 1 ? 'mês' : 'meses'} mais cedo</span>}</Botao>}
      <Botao grande tom="secundario" className="w-full" onClick={() => void acabar('mes')}>Usar este mês</Botao>
      <p className="text-tinta2">«Guardar» põe o dinheiro de parte, no fundo de emergência. «Usar este mês» soma ao que podes gastar.</p>
    </div>
  if (fechar) return corpo
  return <Moldura><Topo titulo="Recebi dinheiro" />{corpo}</Moldura>
}

export function Credito() {
  const doc = useDoc()
  const ds = dividasAtivas(doc).filter((d) => saldoDivida(doc, d) > 0)
  return <Moldura><Topo titulo={ds.length > 1 ? 'Os teus créditos' : 'O teu crédito'} />
    <div className="space-y-5">{ds.map((d) => {
      const s = saldoDivida(doc, d), n = prestacoesEmFalta(s, d.prestacaoMensal, d.taxaJuros), fim = mesDoFim(doc, d)
      return <Seccao key={d.id} titulo={d.nome}>
        <p className="text-tinta2">Falta pagar</p><p className="font-titulo text-[clamp(1.75rem,9vw,2.25rem)] font-bold whitespace-nowrap">{eur(s)}</p>
        {Number.isFinite(n) && <p className="text-tinta2">Faltam {n} {n === 1 ? 'prestação' : 'prestações'}</p>}
        <div className="mt-4 rounded-2xl bg-suave p-4">{fim && <p className="font-semibold">Acaba em {nomeMes(fim)}</p>}<p className="text-tinta2">Prestação: {eur(d.prestacaoMensal)}{d.diaDeDebito ? ` no dia ${d.diaDeDebito}` : ''}</p></div>
      </Seccao>
    })}
      <Botao grande tom="secundario" className="w-full" onClick={() => ir('inicio')}>Voltar ao início</Botao></div>
  </Moldura>
}

export function AspetoApp() {
  const doc = useDoc(), ui = useUi()
  const mudar = async (modo: 'simples' | 'normal') => { await gravarPerfil({ modo }); ui.avisar(modo === 'simples' ? 'Modo simples' : 'Modo normal') }
  return <div className="grid gap-3">
    {([['simples', 'Simples: letra grande', 'Um número, poucos botões.'], ['normal', 'Normal: tudo à vista', 'Listas, gráficos e todas as opções.']] as const).map(([m, t, n]) =>
      <button key={m} type="button" aria-pressed={doc.perfil.modo === m} onClick={() => void mudar(m)} className={`flex min-h-16 items-center gap-3 rounded-2xl border-2 px-4 py-2 text-left ${doc.perfil.modo === m ? 'border-acao bg-suave' : 'border-linha'}`}>
        <span aria-hidden className={`flex size-7 shrink-0 items-center justify-center rounded-lg border-2 ${doc.perfil.modo === m ? 'border-acao bg-acao text-sobre-acao' : 'border-linha'}`}>{doc.perfil.modo === m && <Check className="size-5" />}</span>
        <span><span className="block font-semibold">{t}</span><span className="block text-sm text-tinta2">{n}</span></span></button>)}
    <p className="text-sm text-tinta2">Muda só o que se vê. Os dados são os mesmos.</p>
  </div>
}

export function DefinicoesSimples({ mudarPin }: { mudarPin: () => void }) {
  const doc = useDoc(), n = useNuvem(), ui = useUi()
  const [lembretes, setLembretes] = useState(false)
  return <Moldura><Topo titulo="Definições" />
    <div className="space-y-5">
      <Seccao titulo="Aspeto da app"><AspetoApp /></Seccao>
      <Seccao titulo="Lembretes">
        {lembretes ? <FormLembrete depois={() => setLembretes(false)} /> : <><p className="mb-3">{maiuscula(resumoLembrete(doc.perfil.lembrete))}.</p><Botao tom="secundario" className="w-full" onClick={() => setLembretes(true)}>Mudar os dias</Botao></>}
        <div className="mt-4"><LigarNotificacoes /></div>
      </Seccao>
      <SeccaoJuros />
      {n.email && <Seccao titulo="Quem me ajuda"><QuemMeAjuda /></Seccao>}
      <Alteracoes />
      <Seccao titulo="Conta">
        {n.email ? <div className="space-y-3"><p>Entraste como {n.email}.</p>
          <Botao tom="secundario" className="w-full" onClick={mudarPin}>Mudar o PIN</Botao>
          <Botao tom="secundario" className="w-full" onClick={async () => { if (await ui.confirmar({ titulo: 'Sair da conta?', texto: 'Os dados ficam neste telemóvel, mas deixam de ser guardados na nuvem. Se entrar outra pessoa aqui, os teus dados saem do telemóvel e ficam só na tua conta.', botao: 'Sair' })) void sair() }}>Sair da conta</Botao></div>
          : <Conta />}
      </Seccao>
      <Botao grande tom="secundario" className="w-full" onClick={() => ir('inicio')}>Voltar ao início</Botao>
    </div>
  </Moldura>
}
