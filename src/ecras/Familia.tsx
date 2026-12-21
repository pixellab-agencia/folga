import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { Copy, HeartHandshake, Send, Share2, Trash2, UserRoundPlus } from 'lucide-react'
import { abrirConta, lerDoc, useContaAlheia, useDoc, type Nivel } from '../lib/armazem'
import { dataPT } from '../lib/formato'
import {
  apagarConvite, autorizar, criarConvite, linkConvite, listarFamilia, lerDocumentoDe, pedidosAbertos, pedirAjuda, resolverPedido, retirarAutorizacao,
  sincronizar, useNuvem, type Ajuda, type Convite, type Pedido,
} from '../lib/nuvem'
import { Aviso, Botao, CampoTexto, Formulario, Opcao, Pagina, Seccao, useUi, Vazio } from '../ui/base'
import { ir } from '../ui/rota'

export const NIVEIS: [Nivel, string, string][] = [
  ['ver', 'Só ver', 'Vê os números, mas não muda nada.'],
  ['registar', 'Ver e registar gastos', 'Pode registar gastos e dinheiro recebido.'],
  ['configurar', 'Ver, registar e configurar', 'Pode também acertar contas fixas, créditos e lembretes.'],
]
export const nomeNivel = (n: Nivel | null) => NIVEIS.find(([k]) => k === n)?.[1] ?? 'Ainda sem autorização'

// ---------- Estado partilhado ----------
interface Familia { ajudo: Ajuda[]; ajudamMe: Ajuda[]; convites: Convite[]; pedidos: Pedido[]; carregado: boolean; erro: string | null }
let familia: Familia = { ajudo: [], ajudamMe: [], convites: [], pedidos: [], carregado: false, erro: null }
const ouvintes = new Set<() => void>()
export async function recarregarFamilia() {
  try {
    const [f, pedidos] = await Promise.all([listarFamilia(), pedidosAbertos()])
    familia = { ...f, pedidos, carregado: true, erro: null }
  } catch (e) { familia = { ...familia, carregado: true, erro: (e as Error).message } }
  ouvintes.forEach((f) => f())
}
export function useFamilia() {
  const n = useNuvem()
  useEffect(() => { if (n.email) void recarregarFamilia() }, [n.email])
  return useSyncExternalStore((f) => { ouvintes.add(f); return () => { ouvintes.delete(f) } }, () => familia)
}

// ---------- Pedir ajuda ----------
/** Quem ajuda esta pessoa (o primeiro), para o botão dizer o nome. */
export function useAjudante() {
  const f = useFamilia(), alheia = useContaAlheia()
  return alheia ? null : f.ajudamMe[0] ?? null
}
export function BotaoPedirAjuda({ className, grande = true }: { className?: string; grande?: boolean }) {
  const a = useAjudante(), ui = useUi()
  if (!a) return null
  return <Botao tom="secundario" grande={grande} className={className} onClick={() => ui.abrir(`Pedir ajuda a ${a.nome_ajudante}`, (f) => <PedirAjuda fechar={f} />)}>
    <HeartHandshake className="size-6" />Pedir ajuda a {a.nome_ajudante}</Botao>
}

export function PedirAjuda({ fechar }: { fechar: () => void }) {
  const f = useFamilia(), ui = useUi()
  const a = f.ajudamMe[0]
  const [texto, setTexto] = useState(''), [nivel, setNivel] = useState<Nivel>(a?.nivel ?? 'configurar')
  const [erro, setErro] = useState<string | null>(null), [espera, setEspera] = useState(false)
  if (!a) return <Vazio>Ainda não tens ninguém para ajudar. Pede a alguém da família que te envie um convite pela Folga.</Vazio>
  const primeira = !a.aceite_em
  return <Formulario texto={espera ? 'A enviar…' : primeira ? 'Sim, autorizo e envio' : 'Enviar pedido'} enviar={async () => {
    if (espera) return
    if (!texto.trim()) return setErro('Escreve o que se passa, mesmo que seja só uma frase.')
    setEspera(true); setErro(null)
    try {
      if (primeira || nivel !== a.nivel) await autorizar(a.ajudante, nivel)
      await pedirAjuda(texto.trim())
      await recarregarFamilia()
      ui.avisar(`Pedido enviado a ${a.nome_ajudante}`); fechar()
    } catch (e) { setErro((e as Error).message) } finally { setEspera(false) }
  }}>
    <label className="block">
      <span className="mb-1.5 block font-semibold">O que se passa?</span>
      <textarea className="campo min-h-32 py-3" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={1000} autoFocus
        placeholder="Por exemplo: não sei quanto falta do crédito do carro." aria-invalid={!!erro} />
      <span className="mt-1 block text-sm text-tinta2">Também podes tocar no microfone do teclado e ditar.</span>
    </label>
    {primeira && <div className="space-y-2">
      <p className="font-semibold">O que pode {a.nome_ajudante} fazer na tua Folga?</p>
      {NIVEIS.map(([k, t, n]) => <Opcao key={k} ativo={nivel === k} onClick={() => setNivel(k)} nota={undefined}><span className="block">{t}</span><span className="block text-sm font-normal text-tinta2">{n}</span></Opcao>)}
      <p className="text-sm text-tinta2">Podes mudar ou retirar esta autorização quando quiseres, nas Definições. {a.nome_ajudante} nunca vê a tua palavra-passe nem pode apagar a conta.</p>
    </div>}
    {erro && <p role="alert" className="text-sai">{erro}</p>}
  </Formulario>
}

// ---------- Abrir a conta de outra pessoa ----------
export async function abrirContaDe(a: Ajuda, ui: ReturnType<typeof useUi>) {
  if (!a.nivel) return
  try {
    const autor = lerDoc()?.perfil.nome || a.nome_ajudante
    const d = await lerDocumentoDe(a.dono)
    if (!d) return ui.avisar(`${a.nome_dono} ainda não começou a configurar a Folga.`)
    await abrirConta({ userId: a.dono, nome: a.nome_dono, nivel: a.nivel, autor }, d)
    ir('inicio')
  } catch (e) { ui.avisar((e as Error).message) }
}
export async function voltarMinhaConta() {
  await abrirConta(null)
  ir('inicio')
  void sincronizar()
}

// ---------- Convidar ----------
function NovoConvite() {
  const doc = useDoc()
  const [nome, setNome] = useState(''), [email, setEmail] = useState(''), [meu, setMeu] = useState(doc.perfil.nome)
  const [erro, setErro] = useState<string | null>(null), [erroNome, setErroNome] = useState<string | null>(null), [codigo, setCodigo] = useState<string | null>(null), [espera, setEspera] = useState(false)
  if (codigo) return <PartilharConvite codigo={codigo} nome={nome} meuNome={meu} />
  return <Formulario texto={espera ? 'A criar…' : 'Criar link de convite'} enviar={async () => {
    if (espera) return
    setErroNome(null); setErro(null)
    if (!meu.trim()) return setErroNome('meu')
    if (!nome.trim()) return setErroNome('nome')
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErro('Escreve o e-mail dessa pessoa.')
    setEspera(true); setErro(null)
    try { setCodigo(await criarConvite(nome.trim(), email, meu.trim())); void recarregarFamilia() }
    catch (e) { setErro((e as Error).message) } finally { setEspera(false) }
  }}>
    <CampoTexto rotulo="O teu nome, como a pessoa te conhece" valor={meu} mudar={setMeu} autoComplete="given-name" erro={erroNome === 'meu' ? 'Escreve o teu nome.' : null} />
    <CampoTexto rotulo="Nome da pessoa que convidas" valor={nome} mudar={setNome} autoComplete="off" placeholder="Por exemplo: Mãe" erro={erroNome === 'nome' ? 'Escreve o nome da pessoa que convidas.' : null} />
    <CampoTexto rotulo="E-mail dessa pessoa" tipo="email" valor={email} mudar={setEmail} autoComplete="off" erro={erro}
      ajuda="Só esse e-mail consegue criar conta com este link. O link vale 14 dias e só se usa uma vez." />
  </Formulario>
}

export function PartilharConvite({ codigo, nome, meuNome }: { codigo: string; nome: string; meuNome: string }) {
  const ui = useUi(), link = linkConvite(codigo)
  const texto = `Olá ${nome}! Abre este link no Chrome e responde às perguntas. Se te enganares, carrega em «Pedir ajuda» e eu trato do resto. ${meuNome}\n${link}`
  return <div className="space-y-4">
    <p>Envia este link a {nome}. Quando o abrir, a Folga pede para entrar com a conta Google ou com um código enviado para esse e-mail, e explica o resto.</p>
    <p className="rounded-xl bg-suave p-3 font-mono text-sm break-all">{link}</p>
    <div className="grid gap-3 sm:grid-cols-2">
      {'share' in navigator && <Botao onClick={() => navigator.share({ title: 'Convite para a Folga', text: texto }).catch(() => {})}><Share2 className="size-5" />Partilhar</Botao>}
      <a className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-suave px-4 font-semibold hover:bg-linha" href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noreferrer"><Send className="size-5" />Enviar por WhatsApp</a>
      <Botao tom="secundario" onClick={async () => { await navigator.clipboard.writeText(texto); ui.avisar('Mensagem copiada') }}><Copy className="size-5" />Copiar mensagem</Botao>
    </div>
  </div>
}

// ---------- Ecrã ----------
const quando = (iso: string) => new Date(iso).toLocaleString('pt-PT', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

export function QuemMeAjuda() {
  const f = useFamilia(), ui = useUi()
  const mudar = useCallback(async (a: Ajuda, n: Nivel | null) => {
    try { if (n) await autorizar(a.ajudante, n); else await retirarAutorizacao(a.ajudante); await recarregarFamilia(); ui.avisar(n ? 'Autorização guardada' : 'Autorização retirada') }
    catch (e) { ui.avisar((e as Error).message) }
  }, [ui])
  if (!f.ajudamMe.length) return <Vazio>Ainda ninguém ajuda nesta conta.</Vazio>
  return <ul className="space-y-5">{f.ajudamMe.map((a) => <li key={a.ajudante} className="space-y-2">
    <p className="font-semibold">{a.nome_ajudante} · <span className="font-normal text-tinta2">{nomeNivel(a.nivel)}</span></p>
    {NIVEIS.map(([k, t]) => <Opcao key={k} ativo={a.nivel === k} onClick={() => void mudar(a, k)}>{t}</Opcao>)}
    {a.nivel && <Botao tom="secundario" className="w-full" onClick={async () => { if (await ui.confirmar({ titulo: 'Retirar a autorização?', texto: `${a.nome_ajudante} deixa de ver a tua Folga. Podes voltar a autorizar quando pedires ajuda.`, botao: 'Retirar', perigo: true })) void mudar(a, null) }}>Retirar autorização</Botao>}
  </li>)}</ul>
}

export function Alteracoes() {
  const doc = useDoc()
  const l = doc.historico.filter((h) => !h.apagado).sort((a, b) => b.data.localeCompare(a.data)).slice(0, 20)
  if (!l.length) return null
  return <Seccao titulo="O que mudaram na tua conta"><ul className="divide-y divide-linha">{l.map((h) => <li key={h.id} className="py-2.5"><p>{h.quem} {h.texto}</p><p className="text-sm text-tinta2">{quando(h.data)}</p></li>)}</ul></Seccao>
}

export default function EcraFamilia() {
  const n = useNuvem(), f = useFamilia(), ui = useUi()
  if (!n.email) return <Pagina titulo="Família"><Seccao><Aviso>Entra na tua conta (em Definições) para convidar alguém ou pedir ajuda.</Aviso></Seccao></Pagina>
  const pedidosDe = (dono: string) => f.pedidos.filter((p) => p.dono === dono)
  return <Pagina titulo="Família">
    {f.erro && <Aviso>{f.erro}</Aviso>}
    <Seccao titulo="Contas que acompanhas">
      {f.ajudo.length ? <ul className="divide-y divide-linha">{f.ajudo.map((a) => <li key={a.dono} className="space-y-3 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-semibold">{a.nome_dono}</p><p className="text-sm text-tinta2">{nomeNivel(a.nivel)}</p></div>
          {a.nivel && <Botao onClick={() => void abrirContaDe(a, ui)}>Abrir conta de {a.nome_dono}</Botao>}</div>
        {pedidosDe(a.dono).map((p) => <div key={p.id} className="rounded-xl bg-aviso-fundo p-4 text-aviso">
          <p className="font-semibold">Pediu ajuda a {quando(p.criado_em)}</p><p className="mt-1">«{p.texto}»</p>
          <Botao tom="secundario" className="mt-3" onClick={async () => { await resolverPedido(p.id); await recarregarFamilia(); ui.avisar('Pedido resolvido') }}>Marcar como resolvido</Botao>
        </div>)}
        {!a.nivel && <p className="text-tinta2">Quando {a.nome_dono} pedir ajuda pela primeira vez, escolhe o que pode fazer nessa conta.</p>}
      </li>)}</ul> : <Vazio>Ainda não acompanhas ninguém. Convida alguém aqui em baixo.</Vazio>}
    </Seccao>
    <Seccao titulo="Convidar alguém" acao={<UserRoundPlus className="size-5 text-tinta2" aria-hidden />}>
      <NovoConvite />
      {f.convites.filter((c) => !c.usado_em).length > 0 && <div className="mt-5 border-t border-linha pt-4"><h3 className="mb-2">Convites por usar</h3>
        <ul className="divide-y divide-linha">{f.convites.filter((c) => !c.usado_em).map((c) => <li key={c.codigo} className="flex flex-wrap items-center gap-3 py-2.5">
          <div className="min-w-0 flex-1"><p>{c.nome} · {c.email}</p><p className="text-sm text-tinta2">{new Date(c.expira_em) < new Date() ? 'Expirou' : `Vale até ${dataPT(c.expira_em)}`}</p></div>
          <Botao tom="texto" onClick={() => ui.abrir(`Convite para ${c.nome}`, () => <PartilharConvite codigo={c.codigo} nome={c.nome} meuNome={lerDoc()?.perfil.nome || ''} />)}>Enviar outra vez</Botao>
          <Botao tom="texto" onClick={async () => { await apagarConvite(c.codigo); await recarregarFamilia() }}><Trash2 className="size-4" />Apagar</Botao>
        </li>)}</ul></div>}
    </Seccao>
    <Seccao titulo="Quem me ajuda"><QuemMeAjuda /><div className="mt-4"><BotaoPedirAjuda grande={false} /></div></Seccao>
    <Alteracoes />
  </Pagina>
}
