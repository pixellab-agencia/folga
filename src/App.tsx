import { useEffect, useState } from 'react'
import { ArrowDownLeft, CalendarClock, ChartLine, ChevronRight, Cloud, CloudOff, Coins, FileText, HandCoins, House, Landmark, Menu, Plus, ReceiptText, RefreshCw, Settings, Users, type LucideIcon } from 'lucide-react'
import { useContaAlheia, useDoc, useDocOuNulo } from './lib/armazem'
import type { Documento } from './lib/tipos'
import { esquecerConvite, lerConvite } from './lib/convite'
import { desfazerFechosSemRendimento, fechosSemRendimento } from './lib/acoes'
import { nomeMes } from './lib/formato'
import { aceitarConvite, useNuvem } from './lib/nuvem'
import { temPin } from './lib/pin'
import { Botao, Pagina, Seccao, useUi } from './ui/base'
import { FormDespesa, FormEntrada } from './ui/formularios'
import { ir, useRota } from './ui/rota'
import { BoasVindas, Bloqueio, CriarPin, Marca } from './ecras/Acesso'
import Inicio from './ecras/Inicio'
import Comissao from './ecras/Comissao'
import { Despesas, Entradas, Pagamentos } from './ecras/Movimentos'
import Dividas from './ecras/Dividas'
import { Cenarios, Relatorio } from './ecras/Analise'
import Definicoes from './ecras/Definicoes'
import Assistente from './ecras/Assistente'
import EcraFamilia, { recarregarFamilia, voltarMinhaConta } from './ecras/Familia'
import { Credito, DefinicoesSimples, Gastei, InicioSimples, Recebi } from './ecras/Simples'
import { nomeNivel } from './ecras/Familia'

const MENU: [string, string, LucideIcon][] = [
  ['inicio', 'Início', House], ['entradas', 'Entradas', ArrowDownLeft], ['despesas', 'Despesas', ReceiptText], ['pagamentos', 'Pagamentos regulares', CalendarClock],
  ['dividas', 'Dívidas', Landmark], ['relatorio', 'Relatório mensal', FileText], ['cenarios', 'Cenários', ChartLine], ['familia', 'Família', Users], ['definicoes', 'Definições', Settings],
]

function EstadoNuvem() {
  const n = useNuvem()
  if (!n.email) return null
  const [I, t] = n.estado === 'a_sincronizar' ? [RefreshCw, 'A sincronizar'] as const : n.estado === 'sincronizada' ? [Cloud, 'Sincronizado'] as const : [CloudOff, n.estado === 'offline' ? 'Sem internet' : 'Por sincronizar'] as const
  return <span className="flex items-center gap-2 text-sm text-tinta2"><I className="size-4" aria-hidden />{t}</span>
}

function Registar({ fechar }: { fechar: () => void }) {
  const ui = useUi(), doc = useDoc()
  const op: [string, string, LucideIcon, () => void][] = [
    ...(doc.perfil.modulos.comissoes ? [['Comissão', 'Divide-se pelas tuas regras', Coins, () => { fechar(); ir('comissao') }] as [string, string, LucideIcon, () => void]] : []),
    ['Despesa', 'Compras e outros gastos', ReceiptText, () => ui.abrir('Registar despesa', (f) => <FormDespesa fechar={f} />)],
    ...(doc.perfil.modelo !== 'avancado' ? [['Recebi dinheiro', 'Ordenado, subsídios, horas extra, prémios', HandCoins, () => ui.abrir('Recebi dinheiro', (f) => <Recebi fechar={f} />)] as [string, string, LucideIcon, () => void]] : []),
    ['Entrada', 'Com data, mês e carteira à escolha', ArrowDownLeft, () => ui.abrir('Registar entrada', (f) => <FormEntrada fechar={f} />)],
  ]
  return <ul className="space-y-2">{op.map(([t, n, I, f]) => <li key={t}><button type="button" onClick={f} className="flex min-h-16 w-full items-center gap-4 rounded-2xl bg-suave px-4 text-left hover:bg-linha"><I className="size-6 text-acao" aria-hidden /><span><span className="block font-semibold">{t}</span><span className="block text-sm text-tinta2">{n}</span></span></button></li>)}</ul>
}

/** Todos os ecrãs servem qualquer perfil. Fica como função para poder esconder algum por perfil. */
const menuDe = (_doc: Documento) => MENU

function Mais() {
  const doc = useDoc()
  return <Pagina titulo="Mais"><Seccao><ul className="divide-y divide-linha">{menuDe(doc).filter(([r]) => !['inicio', 'despesas', 'dividas'].includes(r)).map(([r, t, I]) => <li key={r}><a href={`#/${r}`} className="flex min-h-14 items-center gap-4"><I className="size-5 text-acao" aria-hidden /><span className="flex-1">{t}</span><ChevronRight className="size-5 text-tinta2" aria-hidden /></a></li>)}</ul></Seccao><EstadoNuvem /></Pagina>
}

function Estrutura({ mudarPin }: { mudarPin: () => void }) {
  const rota = useRota(), ui = useUi(), doc = useDoc(), alheia = useContaAlheia()
  useEffect(() => { scrollTo(0, 0) }, [rota])
  // Uma divisão da folga cujo ordenado foi apagado (também noutro aparelho) desfaz-se sozinha, para os saldos baterem certo.
  const orfaos = fechosSemRendimento(doc)
  useEffect(() => {
    if (!orfaos.length || alheia?.nivel === 'ver' || alheia?.nivel === 'registar') return
    void desfazerFechosSemRendimento().then((n) => { if (n) ui.avisar(n === 1 ? `Desfiz a divisão de ${nomeMes(orfaos[0].mes, false)}: o ordenado desse mês foi apagado` : 'Desfiz divisões da folga cujo ordenado foi apagado') })
  }, [orfaos.map((f) => f.id).join(), alheia?.nivel])
  const ecra = { familia: <EcraFamilia />, comissao: <Comissao />, entradas: <Entradas />, despesas: <Despesas />, pagamentos: <Pagamentos />, dividas: <Dividas />, relatorio: <Relatorio />, cenarios: <Cenarios />, definicoes: <Definicoes mudarPin={mudarPin} />, mais: <Mais /> }[rota] ?? <Inicio />
  const aba = (r: string, t: string, I: LucideIcon, ativo: boolean) => <a href={`#/${r}`} aria-current={ativo ? 'page' : undefined} className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-semibold ${ativo ? 'text-acao' : 'text-tinta2'}`}><I className="size-6" aria-hidden />{t}</a>
  return <><FaixaContaAlheia /><div className="lg:grid lg:min-h-dvh lg:grid-cols-[17rem_minmax(0,1fr)]">
    <aside className="sticky top-0 hidden h-dvh flex-col gap-6 overflow-y-auto border-r border-linha bg-folha p-5 lg:flex">
      <a href="#/inicio" className="flex items-center gap-3 rounded-lg font-titulo text-2xl font-extrabold"><Marca className="size-9" />Folga</a>
      <Botao onClick={() => ui.abrir('O que queres registar?', (f) => <Registar fechar={f} />)}><Plus className="size-5" />Registar</Botao>
      <nav aria-label="Principal"><ul className="space-y-1">{menuDe(doc).map(([r, t, I]) => { const a = r === rota || (r === 'inicio' && !ecraConhecido(rota)); return <li key={r}><a href={`#/${r}`} aria-current={a ? 'page' : undefined} className={`flex min-h-11 items-center gap-3 rounded-xl px-3 ${a ? 'bg-suave font-semibold text-tinta' : 'text-tinta2 hover:text-tinta'}`}><I className="size-5" aria-hidden />{t}</a></li> })}</ul></nav>
      <div className="mt-auto"><EstadoNuvem /></div>
    </aside>
    <main className="mx-auto w-full max-w-6xl min-w-0 px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-32 sm:px-6 lg:px-10 lg:py-10">{ecra}</main>
    <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-20 flex items-center border-t border-linha bg-folha px-2 pb-[env(safe-area-inset-bottom)] lg:hidden">
      {aba('inicio', 'Início', House, rota === 'inicio')}{aba('despesas', 'Despesas', ReceiptText, rota === 'despesas')}
      <div className="flex flex-1 justify-center"><button type="button" aria-label="Registar" onClick={() => ui.abrir('O que queres registar?', (f) => <Registar fechar={f} />)} className="flex size-14 items-center justify-center rounded-2xl bg-acao text-sobre-acao hover:bg-acao-forte"><Plus className="size-7" /></button></div>
      {aba('dividas', 'Dívidas', Landmark, rota === 'dividas')}{aba('mais', 'Mais', Menu, ['mais', 'entradas', 'pagamentos', 'relatorio', 'cenarios', 'definicoes', 'familia'].includes(rota))}
    </nav>
  </div></>
}

/** Faixa no topo quando se está na conta de outra pessoa, para nunca haver dúvida de quem são os dados. */
function FaixaContaAlheia() {
  const a = useContaAlheia()
  if (!a) return null
  return <div className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-2 bg-aviso-fundo px-4 py-2 text-aviso">
    <span className="font-semibold">Conta de {a.nome} · {nomeNivel(a.nivel)}</span>
    <button type="button" onClick={() => void voltarMinhaConta()} className="min-h-10 rounded-lg px-3 font-semibold underline">Voltar à minha conta</button>
  </div>
}

function EstruturaSimples({ mudarPin }: { mudarPin: () => void }) {
  const rota = useRota()
  useEffect(() => { scrollTo(0, 0) }, [rota])
  const ecra = { gastei: <Gastei />, recebi: <Recebi />, credito: <Credito />, definicoes: <DefinicoesSimples mudarPin={mudarPin} />, familia: <main className="mx-auto max-w-xl px-4 py-6"><EcraFamilia /></main> }[rota] ?? <InicioSimples />
  return <><FaixaContaAlheia />{ecra}</>
}

/** Liga a conta a quem convidou, assim que a pessoa entra. */
function useAceitarConvite() {
  const n = useNuvem(), ui = useUi()
  useEffect(() => {
    const c = lerConvite()
    if (!n.email || !c) return
    aceitarConvite(c).then((quem) => { localStorage.setItem('folga.convidadoPor', quem); void recarregarFamilia() })
      .catch((e) => { if (!/internet/i.test((e as Error).message)) ui.avisar((e as Error).message) })
      .finally(() => esquecerConvite())
  }, [n.email, ui])
}
const ecraConhecido = (r: string) => r === 'comissao' || r === 'mais' || MENU.some(([x]) => x === r)

export default function App() {
  const doc = useDocOuNulo(), alheia = useContaAlheia()
  const [aberta, setAberta] = useState(false), [pin, setPin] = useState(temPin()), [mudar, setMudar] = useState(false)
  useAceitarConvite()
  useEffect(() => {
    let saiu = 0
    const f = () => { if (document.visibilityState === 'hidden') saiu = Date.now(); else if (saiu && Date.now() - saiu > 60000 && temPin()) setAberta(false) }
    document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f)
  }, [])
  const simples = doc?.perfil.modo === 'simples' && doc.perfil.configurado
  useEffect(() => { document.documentElement.classList.toggle('simples', !!simples) }, [simples])
  if (pin && !aberta) return <Bloqueio abrir={() => setAberta(true)} />
  if (!doc) return <BoasVindas />
  if (!pin || mudar) return <CriarPin saltar={mudar ? () => setMudar(false) : undefined} feito={() => { setPin(true); setAberta(true); setMudar(false) }} />
  if (!doc.perfil.configurado && !alheia) return <Assistente />
  return simples ? <EstruturaSimples mudarPin={() => setMudar(true)} /> : <Estrutura mudarPin={() => setMudar(true)} />
}
