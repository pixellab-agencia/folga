/** Configuração inicial: uma pergunta por ecrã. Cada ecrã grava logo, por isso pode parar e voltar mais tarde. */
import { useState, type ReactNode } from 'react'
import { Download, Plus, Trash2 } from 'lucide-react'
import { apagar, gravar, gravarConfig, gravarPerfil, lerDoc, useDoc } from '../lib/armazem'
import { guardarCredito, mesDoFim, prestacoesEmFalta, registarGasto, registarRecebido, tipoBase } from '../lib/acoes'
import { instalar, usePodeInstalar } from '../lib/avisos'
import { dividasAtivas, mesCorrente, podeGastar, rendimentoPrevisto, saldoDivida, vivos } from '../lib/estado'
import { eur, hoje, lerValor, mesDe, nomeMes, paraCampo } from '../lib/formato'
import { MODELOS, perfilPadrao } from '../lib/padroes'
import type { Categoria, Fonte, Modelo, TipoEntrada, TipoFonte } from '../lib/tipos'
import { Botao, CampoEuros, CampoTexto, Dias, Escolha, Opcao } from '../ui/base'
import { FormLembrete, LigarNotificacoes } from '../ui/lembretes'
import { BotaoPedirAjuda, useAjudante } from './Familia'
import { AspetoApp } from './Simples'

const TOTAL = 7
const MESES: [string, string][] = Array.from({ length: 12 }, (_, i) => [String(i + 1), nomeMes(`2000-${String(i + 1).padStart(2, '0')}`, false)])

function Ecra({ passo, titulo, nota, children, seguinte, saltar, textoSeguinte = 'Continuar', voltar }: {
  passo: number; titulo: string; nota?: ReactNode; children: ReactNode; seguinte: () => void; saltar?: () => void; textoSeguinte?: string; voltar?: () => void
}) {
  return <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-8">
    <div className="mb-5 flex gap-1.5" role="progressbar" aria-label={`Passo ${passo} de ${TOTAL}`} aria-valuenow={passo} aria-valuemin={1} aria-valuemax={TOTAL}>
      {Array.from({ length: TOTAL }, (_, i) => <span key={i} className={`h-2 flex-1 rounded-full ${i < passo ? 'bg-acao' : 'bg-linha'}`} />)}
    </div>
    <h1 className="text-3xl">{titulo}</h1>
    {nota && <p className="mt-2 text-tinta2">{nota}</p>}
    <div className="mt-6 flex-1 space-y-5">{children}</div>
    <div className="mt-8 grid gap-3">
      <Botao grande className="w-full" onClick={seguinte}>{textoSeguinte}</Botao>
      {saltar && <Botao grande tom="secundario" className="w-full" onClick={saltar}>Não sei, salto</Botao>}
      {voltar && <Botao tom="texto" className="w-full" onClick={voltar}>Voltar</Botao>}
      <BotaoPedirAjuda className="w-full" grande={false} />
    </div>
  </main>
}

const ir = (passo: number) => gravarPerfil({ passo })
const valorOuNull = (t: string) => { const v = lerValor(t); return v !== null && v > 0 ? v : null }
async function guardarFonte(f: Omit<Fonte, 'upd'> | null, id: string) {
  const atual = lerDoc()!.fontes.find((x) => x.id === id && !x.apagado)
  if (f) await gravar('fontes', { ...f, id })
  else if (atual) await apagar('fontes', id)
}

// 1. Modelo e nome
function Modelo1() {
  const doc = useDoc(), aj = useAjudante()
  const [modelo, setModelo] = useState<Modelo>(doc.perfil.modelo), [nome, setNome] = useState(doc.perfil.nome)
  const convidou = aj?.nome_ajudante ?? localStorage.getItem('folga.convidadoPor')
  return <Ecra passo={1} titulo={`Bem-vindo(a)${nome ? `, ${nome}` : ''} à Folga`} nota={convidou ? `Este convite é de ${convidou}. São seis perguntas rápidas, e se precisares podes pedir ajuda em qualquer ecrã.` : 'São seis perguntas rápidas. Podes mudar tudo depois.'}
    seguinte={async () => {
      const p = perfilPadrao(modelo, false)
      await gravarPerfil({ nome: nome.trim(), modelo, modulos: p.modulos, lembrete: { ...p.lembrete, ativo: doc.perfil.lembrete.ativo }, passo: modelo === 'avancado' ? TOTAL : 2, ...(modelo === 'avancado' ? { configurado: true } : {}) })
    }}>
    <CampoTexto rotulo="Como gostas de ser tratado(a)?" valor={nome} mudar={setNome} autoComplete="given-name" />
    <div className="space-y-3"><p className="font-semibold">Qual destas situações é a tua?</p>
      {(['conta_outrem', 'reformado', 'recibos_verdes', 'avancado'] as Modelo[]).map((m) => <Opcao key={m} ativo={modelo === m} onClick={() => setModelo(m)}>
        <span className="block">{MODELOS[m].nome}</span><span className="block text-sm font-normal text-tinta2">{MODELOS[m].descricao}</span></Opcao>)}
    </div>
  </Ecra>
}

// 2. Rendimento principal e dia
function Rendimento2() {
  const doc = useDoc(), m = doc.perfil.modelo
  const tipo: TipoFonte = m === 'reformado' ? 'pensao' : m === 'recibos_verdes' ? 'recibos_verdes' : 'ordenado'
  const atual = vivos(doc.fontes).find((f) => f.id === 'fonte-base')
  const [valor, setValor] = useState(atual ? paraCampo(atual.valor) : ''), [dia, setDia] = useState<number | null>(atual?.dia ?? null)
  const [erro, setErro] = useState<string | null>(null)
  const nomes = { ordenado: ['Quanto recebes de ordenado?', 'O valor que entra na conta, depois dos descontos.'], pensao: ['Quanto recebes de pensão?', 'O valor que entra na conta.'], recibos_verdes: ['Quanto recebes por mês, em média?', 'Depois de guardar para impostos e Segurança Social.'] } as const
  const [t, n] = nomes[tipo as keyof typeof nomes]
  return <Ecra passo={2} titulo={t} nota={n} voltar={() => ir(1)} saltar={() => ir(3)} seguinte={async () => {
    const v = valorOuNull(valor)
    if (!v) return setErro('Escreve o valor, por exemplo 950. Se não souberes, toca em «Não sei, salto».')
    await guardarFonte({ id: 'fonte-base', tipo, nome: tipo === 'pensao' ? 'Pensão' : tipo === 'recibos_verdes' ? 'Recibos verdes' : 'Ordenado', valor: v, dia, meses: [], pagaMesSeguinte: (dia ?? 0) > 10 }, 'fonte-base')
    await gravarConfig({ mesInicio: mesCorrente(lerDoc()!, hoje()) })
    await ir(3)
  }}>
    <CampoEuros rotulo="Valor por mês" valor={valor} mudar={setValor} erro={erro} />
    <div><p className="mb-2 font-semibold">Em que dia costuma chegar?</p><Dias rotulo="Dia em que chega" valor={dia} mudar={setDia} />
      {dia && dia > 10 && <p className="mt-2 text-tinta2">O dinheiro que chega no fim do mês paga as contas do mês seguinte.</p>}</div>
  </Ecra>
}

// 3. Subsídios e extras
function Extras3() {
  const doc = useDoc(), m = doc.perfil.modelo
  const base = vivos(doc.fontes).find((f) => f.id === 'fonte-base')?.valor ?? 0
  const f = (id: string) => vivos(doc.fontes).find((x) => x.id === id)
  const reformado = m === 'reformado'
  // Quem passa recibos verdes não recebe subsídios de férias nem de Natal: começam desligados.
  // Só na primeira vez: se a pessoa já respondeu e desligou um subsídio, não volta a aparecer ligado.
  const porOmissao = m !== 'recibos_verdes' && !doc.perfil.extras.length && !vivos(doc.fontes).some((x) => x.id !== 'fonte-base')
  const [fer, setFer] = useState({ on: !!f('fonte-ferias') || porOmissao, mes: String(f('fonte-ferias')?.meses[0] ?? (reformado ? 7 : 6)), valor: paraCampo(f('fonte-ferias')?.valor ?? base), duo: !!f('fonte-ferias')?.duodecimos })
  const [nat, setNat] = useState({ on: !!f('fonte-natal') || porOmissao, mes: String(f('fonte-natal')?.meses[0] ?? (reformado ? 12 : 11)), valor: paraCampo(f('fonte-natal')?.valor ?? base), duo: !!f('fonte-natal')?.duodecimos })
  const [ref, setRef] = useState({ on: !!f('fonte-refeicao'), valor: paraCampo(f('fonte-refeicao')?.valor ?? 0) })
  const [extras, setExtras] = useState<TipoEntrada[]>(doc.perfil.extras.length ? doc.perfil.extras : reformado ? [] : ['horas_extra'])
  const alterna = (t: TipoEntrada) => setExtras(extras.includes(t) ? extras.filter((x) => x !== t) : [...extras, t])
  const sub = (s: typeof fer, set: (x: typeof fer) => void, nome: string) => <div className="space-y-3">
    <Opcao ativo={s.on} onClick={() => set({ ...s, on: !s.on })} nota={s.on ? (s.duo ? 'com o ordenado' : nomeMes(`2000-${s.mes.padStart(2, '0')}`, false)) : undefined}>{nome}</Opcao>
    {s.on && <div className="grid grid-cols-2 gap-3 pl-2">
      <CampoEuros rotulo="Valor" valor={s.valor} mudar={(v) => set({ ...s, valor: v })} />
      <Escolha rotulo="Chega em" valor={s.duo ? 'duo' : s.mes} mudar={(v) => set({ ...s, duo: v === 'duo', mes: v === 'duo' ? s.mes : v })} opcoes={[...MESES, ['duo', reformado ? 'Às prestações' : 'Em duodécimos']]} />
    </div>}
  </div>
  return <Ecra passo={3} titulo="Recebes mais alguma coisa?" nota="Marca o que costumas receber. Os subsídios e os extras entram à parte e não mudam o que podes gastar no mês." voltar={() => ir(2)} saltar={() => ir(4)} seguinte={async () => {
    const fonte = (s: typeof fer, id: string, tipo: TipoFonte, nome: string) => guardarFonte(s.on && valorOuNull(s.valor) ? { id, tipo, nome, valor: valorOuNull(s.valor)!, dia: null, meses: [Number(s.mes)], duodecimos: s.duo || undefined } : null, id)
    await fonte(fer, 'fonte-ferias', 'subsidio_ferias', reformado ? '14.º mês' : 'Subsídio de férias')
    await fonte(nat, 'fonte-natal', 'subsidio_natal', reformado ? '13.º mês' : 'Subsídio de Natal')
    await guardarFonte(ref.on && valorOuNull(ref.valor) ? { id: 'fonte-refeicao', tipo: 'subsidio_refeicao', nome: 'Subsídio de refeição', valor: valorOuNull(ref.valor)!, dia: vivos(lerDoc()!.fontes).find((x) => x.id === 'fonte-base')?.dia ?? null, meses: [], pagaMesSeguinte: true } : null, 'fonte-refeicao')
    await gravarPerfil({ extras: [...extras, ...(fer.on ? ['subsidio_ferias' as const] : []), ...(nat.on ? ['subsidio_natal' as const] : [])], modulos: { ...lerDoc()!.perfil.modulos, cartaoRefeicao: ref.on }, passo: 4 })
  }}>
    {sub(fer, setFer, reformado ? '14.º mês (subsídio de férias)' : 'Subsídio de férias')}
    {sub(nat, setNat, reformado ? '13.º mês (subsídio de Natal)' : 'Subsídio de Natal')}
    {!reformado && <>
      <Opcao ativo={extras.includes('horas_extra')} onClick={() => alterna('horas_extra')} nota="às vezes">Horas extra</Opcao>
      <Opcao ativo={extras.includes('comissao') || extras.includes('premio')} onClick={() => setExtras(extras.includes('comissao') || extras.includes('premio') ? extras.filter((x) => x !== 'comissao' && x !== 'premio') : [...extras, 'comissao', 'premio'])}>Comissões ou prémios</Opcao>
      <div className="space-y-3"><Opcao ativo={ref.on} onClick={() => setRef({ ...ref, on: !ref.on })} nota={ref.on ? 'cartão' : undefined}>Subsídio de refeição em cartão</Opcao>
        {ref.on && <div className="pl-2"><CampoEuros rotulo="Quanto carrega por mês" valor={ref.valor} mudar={(v) => setRef({ ...ref, valor: v })} /></div>}</div>
    </>}
  </Ecra>
}

// 4. Contas fixas
const SUGESTOES: [string, string, Categoria][] = [['luz', 'Luz', 'servicos'], ['agua', 'Água', 'servicos'], ['gas', 'Gás', 'servicos'], ['net', 'Telemóvel e internet', 'servicos'],
  ['casa', 'Renda ou prestação da casa', 'renda'], ['seguro', 'Seguro', 'outras'], ['condominio', 'Condomínio', 'renda']]
function Contas4() {
  const doc = useDoc()
  const reg = (id: string) => vivos(doc.regulares).find((r) => r.id === `wiz-${id}`)
  const [l, setL] = useState(() => [...SUGESTOES, ...vivos(doc.regulares).filter((r) => r.id.startsWith('wiz-extra-')).map((r) => [r.id.slice(4), r.nome, r.categoria] as [string, string, Categoria])].map(([id, nome, cat]) => {
    const r = reg(id)
    return { id, nome, cat, on: !!r, valor: r ? paraCampo(r.valor) : '', dia: r?.diaDoMes ? String(r.diaDoMes) : '' }
  }))
  const [novo, setNovo] = useState('')
  const muda = (i: number, x: Partial<(typeof l)[number]>) => setL(l.map((y, j) => (j === i ? { ...y, ...x } : y)))
  return <Ecra passo={4} titulo="Que contas pagas todos os meses?" nota="Marca as que tens. O valor pode ser aproximado; o dia é o da fatura ou do débito." voltar={() => ir(3)} saltar={() => ir(5)} seguinte={async () => {
    const inicio = `${mesCorrente(lerDoc()!, hoje())}-01`
    for (const x of l) {
      const id = `wiz-${x.id}`, v = valorOuNull(x.valor), d = Number(x.dia)
      if (x.on && v) await gravar('regulares', { ...reg(x.id), id, nome: x.nome, valor: v, frequencia: 'mensal', diaDoMes: d >= 1 && d <= 31 ? d : null, categoria: x.cat, ativo: true, dataInicio: reg(x.id)?.dataInicio ?? inicio })
      else if (reg(x.id)) await apagar('regulares', id)
    }
    await ir(5)
  }}>
    {l.map((x, i) => <div key={x.id} className="space-y-3">
      <Opcao ativo={x.on} onClick={() => muda(i, { on: !x.on })} nota={x.on && valorOuNull(x.valor) ? `${eur(valorOuNull(x.valor)!)}${x.dia ? ` · dia ${x.dia}` : ''}` : undefined}>{x.nome}</Opcao>
      {x.on && <div className="grid grid-cols-2 gap-3 pl-2"><CampoEuros rotulo="Valor" valor={x.valor} mudar={(v) => muda(i, { valor: v })} /><CampoTexto rotulo="Dia" valor={x.dia} mudar={(v) => muda(i, { dia: v.replace(/\D/g, '').slice(0, 2) })} placeholder="1 a 31" /></div>}
    </div>)}
    <div className="flex gap-2"><div className="flex-1"><CampoTexto rotulo="Outra conta" valor={novo} mudar={setNovo} placeholder="Por exemplo: ginásio" autoComplete="off" /></div>
      <Botao tom="secundario" className="mt-7" disabled={!novo.trim()} onClick={() => { setL([...l, { id: `extra-${Date.now()}`, nome: novo.trim(), cat: 'outras', on: true, valor: '', dia: '' }]); setNovo('') }}><Plus className="size-5" />Juntar</Botao></div>
  </Ecra>
}

// 5. Créditos
function Creditos5() {
  const doc = useDoc(), ds = dividasAtivas(doc)
  const [nome, setNome] = useState(ds.length ? '' : 'Crédito'), [saldo, setSaldo] = useState(''), [prest, setPrest] = useState(''), [dia, setDia] = useState<number | null>(null)
  const [aberto, setAberto] = useState(!ds.length), [erro, setErro] = useState<string | null>(null)
  const vs = valorOuNull(saldo), vp = valorOuNull(prest)
  const n = vs && vp ? prestacoesEmFalta(vs, vp) : null
  const juntar = async () => {
    if (!nome.trim() || !vs || !vp) { setErro('Escreve o nome, quanto falta e a prestação.'); return false }
    await guardarCredito(nome.trim(), vs, vp, dia); setNome(''); setSaldo(''); setPrest(''); setDia(null); setErro(null); setAberto(false); return true
  }
  return <Ecra passo={5} titulo="Tens algum crédito?" nota="Só três números: quanto falta pagar, a prestação e o dia. A app calcula quando acaba." voltar={() => ir(4)}
    textoSeguinte={aberto && (saldo || prest) ? 'Guardar e continuar' : ds.length ? 'Continuar' : 'Não tenho créditos'}
    seguinte={async () => { if (aberto && (saldo || prest) && !(await juntar())) return; await ir(6) }}>
    {ds.map((d) => { const fim = mesDoFim(doc, d); return <div key={d.id} className="flex items-center gap-3 rounded-2xl bg-folha p-4">
      <div className="min-w-0 flex-1"><p className="font-semibold">{d.nome}</p><p className="text-tinta2">Falta {eur(saldoDivida(doc, d))} · {eur(d.prestacaoMensal)}{d.diaDeDebito ? ` ao dia ${d.diaDeDebito}` : ''}{fim ? ` · acaba em ${nomeMes(fim)}` : ''}</p></div>
      <Botao tom="texto" aria-label={`Apagar ${d.nome}`} onClick={async () => { await apagar('dividas', d.id); const r = vivos(lerDoc()!.regulares).find((x) => x.dividaId === d.id); if (r) await apagar('regulares', r.id) }}><Trash2 className="size-5" /></Botao>
    </div> })}
    {aberto ? <div className="space-y-4 rounded-2xl bg-folha p-4">
      <CampoTexto rotulo="Nome" valor={nome} mudar={setNome} placeholder="Por exemplo: Crédito do carro" autoComplete="off" />
      <CampoEuros rotulo="Quanto falta pagar" valor={saldo} mudar={setSaldo} />
      <CampoEuros rotulo="Prestação por mês" valor={prest} mudar={setPrest} erro={erro} />
      <div><p className="mb-2 font-semibold">Dia do débito</p><Dias rotulo="Dia do débito" valor={dia} mudar={setDia} /></div>
      {n !== null && Number.isFinite(n) && <p className="rounded-xl bg-suave p-3 font-semibold">Faltam {n} prestações. Fica pago em {nomeMes(addMeses(n - 1))}.</p>}
      {ds.length > 0 && <Botao tom="secundario" className="w-full" onClick={() => void juntar()}>Guardar este crédito</Botao>}
    </div> : <Botao tom="secundario" className="w-full" onClick={() => setAberto(true)}><Plus className="size-5" />Tenho outro crédito</Botao>}
  </Ecra>
}
const addMeses = (n: number) => { const [a, m] = mesDe(hoje()).split('-').map(Number); const t = a * 12 + m - 1 + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}` }

// 6. Lembretes
function Lembretes6() {
  return <main className="mx-auto w-full max-w-xl px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-8">
    <div className="mb-5 flex gap-1.5" aria-hidden>{Array.from({ length: TOTAL }, (_, i) => <span key={i} className={`h-2 flex-1 rounded-full ${i < 6 ? 'bg-acao' : 'bg-linha'}`} />)}</div>
    <h1 className="text-3xl">Quando queres que pergunte pelo dinheiro?</h1>
    <p className="mt-2 mb-6 text-tinta2">Pergunto todos os dias, à hora que escolheres, até me dizeres que já chegou. Também posso avisar antes de cada conta.</p>
    <div className="space-y-6"><LigarNotificacoes /><FormLembrete textoBotao="Guardar e continuar" depois={() => void ir(7)} />
      <Botao tom="texto" className="w-full" onClick={() => void ir(7)}>Não quero lembretes</Botao>
      <Botao tom="texto" className="w-full" onClick={() => void ir(5)}>Voltar</Botao>
      <BotaoPedirAjuda className="w-full" grande={false} /></div>
  </main>
}

// 7. Resumo
function Resumo7() {
  const doc = useDoc(), instalavel = usePodeInstalar()
  const mes = mesCorrente(doc, hoje())
  const [gasto, setGasto] = useState('')
  const g = valorOuNull(gasto) ?? 0, p0 = podeGastar(doc, mes), p = { ...p0, valor: p0.valor - g, gasto: p0.gasto + g }
  return <Ecra passo={7} titulo={`Estás pronto(a)${doc.perfil.nome ? `, ${doc.perfil.nome}` : ''}!`} voltar={() => ir(6)} textoSeguinte="Está certo, começar"
    seguinte={async () => {
      // O dinheiro deste mês já chegou antes de começar a usar a app: fica registado com o valor previsto.
      const base = vivos(doc.fontes).find((f) => f.id === 'fonte-base')
      // Usa o previsto do mês (com duodécimos e outros rendimentos), o mesmo valor que a pergunta do ordenado propõe.
      if (base && podeGastar(doc, mes).estimado) await registarRecebido(tipoBase(doc), rendimentoPrevisto(doc, mes).base, undefined, `${mes}-01`, mes)
      if (g > 0) await registarGasto(g, 'Gastos antes de começar', 'outras')
      await gravarPerfil({ configurado: true, passo: undefined })
    }}>
    <section className="rounded-3xl bg-painel p-6 text-sobre-painel">
      <p className="font-semibold text-sobre-painel2">Podes gastar até ao fim de {nomeMes(mes, false)}</p>
      <p className="font-titulo text-5xl font-extrabold">{eur(p.valor)}</p>
      <p className="mt-2 text-sobre-painel2">Entra {eur(p.rendimento)}, já saiu {eur(p.gasto)} e faltam pagar {eur(p.faltaPagar)} em contas e prestações.</p>
    </section>
    <CampoEuros rotulo={`Quanto já gastaste em ${nomeMes(mes, false)}, fora as contas?`} valor={gasto} mudar={setGasto} ajuda="Um valor aproximado chega. Se não souberes, deixa vazio." />
    <p className="text-tinta2">Se alguma conta da lista já foi paga este mês, toca em «Já paguei» no ecrã inicial.</p>
    <div><p className="mb-2 font-semibold">Como preferes ver a app?</p><AspetoApp /></div>
    {instalavel && <Botao tom="secundario" grande className="w-full" onClick={() => void instalar()}><Download className="size-6" />Pôr a Folga no ecrã principal</Botao>}
    <p className="text-sm text-tinta2">Os teus dados ficam guardados no teu telemóvel e, com conta, num servidor na União Europeia (Irlanda). Só vê quem autorizares. Podes exportar ou apagar tudo nas Definições.</p>
  </Ecra>
}

export default function Assistente() {
  const doc = useDoc()
  const passo = Math.min(Math.max(doc.perfil.passo ?? 1, 1), TOTAL)
  return [<Modelo1 key={1} />, <Rendimento2 key={2} />, <Extras3 key={3} />, <Contas4 key={4} />, <Creditos5 key={5} />, <Lembretes6 key={6} />, <Resumo7 key={7} />][passo - 1]
}
