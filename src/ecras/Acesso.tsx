import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Delete } from 'lucide-react'
import { definirDoc, lerDoc, limparAparelho } from '../lib/armazem'
import { hoje, mesDe } from '../lib/formato'
import { substituirPor, validarCopia } from '../lib/fusao'
import { criarConta, entrar, nuvemConfigurada, useNuvem } from '../lib/nuvem'
import { documentoVazio } from '../lib/padroes'
import { definirPin, esperaPin, verificarPin } from '../lib/pin'
import { Aviso, Botao, CampoTexto, Formulario, Segmentos, useUi } from '../ui/base'

const Moldura = ({ children }: { children: ReactNode }) => <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 py-10">{children}</main>
export const Marca = ({ className = 'size-12' }: { className?: string }) => <img src={`${import.meta.env.BASE_URL}icone.svg`} alt="" className={className} />

export function Conta({ aoEntrar }: { aoEntrar?: () => void }) {
  const [modo, setModo] = useState<'entrar' | 'criar'>('entrar'), [email, setEmail] = useState(''), [senha, setSenha] = useState('')
  const [erro, setErro] = useState<string | null>(null), [espera, setEspera] = useState(false), [confirmar, setConfirmar] = useState(false)
  if (confirmar) return <p>Enviámos uma mensagem para {email}. Abre-a, carrega no link para confirmar e volta aqui para entrar. <Botao tom="texto" onClick={() => { setConfirmar(false); setModo('entrar') }}>Já confirmei</Botao></p>
  return <div className="space-y-4">
    <Segmentos rotulo="Conta" valor={modo} mudar={(m) => { setModo(m); setErro(null) }} opcoes={[['entrar', 'Já tenho conta'], ['criar', 'Criar conta']]} />
    <Formulario texto={espera ? 'Aguarda…' : modo === 'entrar' ? 'Entrar' : 'Criar conta'} enviar={async () => {
      if (espera) return
      if (!/^\S+@\S+\.\S+$/.test(email)) return setErro('Escreve um email válido.')
      if (senha.length < 8) return setErro('A palavra-passe tem pelo menos 8 caracteres.')
      setErro(null); setEspera(true)
      try { if (modo === 'entrar') { await entrar(email, senha); aoEntrar?.() } else if (await criarConta(email, senha)) aoEntrar?.(); else setConfirmar(true) }
      catch (e) { setErro((e as Error).message) } finally { setEspera(false) }
    }}>
      <CampoTexto rotulo="Email" tipo="email" valor={email} mudar={setEmail} autoComplete="email" />
      <CampoTexto rotulo="Palavra-passe" tipo="password" valor={senha} mudar={setSenha} autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'} erro={erro} />
    </Formulario>
  </div>
}

/** Lê um ficheiro de cópia e substitui os dados deste aparelho. */
export async function importarCopia(f: File) {
  let x: unknown
  try { x = JSON.parse(await f.text()) } catch { throw new Error('Não consegui ler o ficheiro. Escolhe um ficheiro .json exportado por esta app.') }
  await definirDoc(substituirPor(lerDoc(), validarCopia(x), Date.now()))
}
export function BotaoImportar({ antes, children, className }: { antes?: () => Promise<boolean>; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLInputElement>(null), ui = useUi(), [erro, setErro] = useState<string | null>(null)
  return <div className={className}>
    <Botao tom="secundario" className="w-full" onClick={async () => { if (!antes || (await antes())) ref.current?.click() }}>{children}</Botao>
    <input ref={ref} type="file" accept="application/json,.json" className="sr-only" tabIndex={-1} aria-label="Ficheiro de cópia de segurança" onChange={async (e) => {
      const f = e.target.files?.[0]; e.target.value = ''
      if (!f) return
      try { await importarCopia(f); setErro(null); ui.avisar('Dados importados') } catch (x) { setErro((x as Error).message) }
    }} />
    {erro && <p role="alert" className="mt-2 text-sai">{erro}</p>}
  </div>
}

export function BoasVindas() {
  const n = useNuvem()
  const criar = () => definirDoc(documentoVazio(mesDe(hoje())))
  return <Moldura>
    <Marca /><h1 className="mt-5 text-4xl">Folga</h1>
    <p className="mt-2 mb-8 text-lg text-tinta2">Regista o que recebes e vê logo quanto vai para dívidas, poupança, investimento e lazer.</p>
    {n.email
      ? <div className="space-y-4">
        {n.estado === 'a_sincronizar' ? <p>A procurar os teus dados…</p> : n.estado === 'erro' || n.estado === 'offline' ? <Aviso>{n.erro ?? 'Sem ligação à internet. Os teus dados aparecem quando tiveres rede.'}</Aviso>
          : <><p>Entraste como {n.email}. Ainda não há dados guardados nesta conta.</p><BotaoImportar>Importar ficheiro de dados</BotaoImportar><Botao tom="texto" onClick={criar}>Começar do zero</Botao></>}
      </div>
      : <div className="space-y-6">
        {nuvemConfigurada && <Conta />}
        <div className={nuvemConfigurada ? 'border-t border-linha pt-5' : ''}>
          <p className="mb-3 text-tinta2">{nuvemConfigurada ? 'Também podes usar só neste aparelho, sem conta.' : 'Os dados ficam guardados neste aparelho.'}</p>
          <div className="space-y-2"><BotaoImportar>Importar ficheiro de dados</BotaoImportar><Botao tom="texto" onClick={criar}>Começar do zero</Botao></div>
        </div>
      </div>}
  </Moldura>
}

function Teclado({ titulo, nota, completo }: { titulo: string; nota: ReactNode; completo: (pin: string) => Promise<void> | void }) {
  const [pin, setPin] = useState(''), [ocupado, setOcupado] = useState(false)
  const carregar = async (t: string) => {
    if (ocupado) return
    if (t === 'x') return setPin((p) => p.slice(0, -1))
    const novo = (pin + t).slice(0, 4)
    setPin(novo)
    if (novo.length === 4) { setOcupado(true); await completo(novo); setPin(''); setOcupado(false) }
  }
  const atual = useRef(carregar)
  atual.current = carregar
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (/^\d$/.test(e.key)) void atual.current(e.key); else if (e.key === 'Backspace') void atual.current('x') }
    addEventListener('keydown', f); return () => removeEventListener('keydown', f)
  }, [])
  return <div className="flex flex-col items-center text-center">
    <Marca /><h1 className="mt-5 text-2xl">{titulo}</h1><div className="mt-2 min-h-12 text-tinta2" role="status">{nota}</div>
    <div className="my-6 flex gap-4" role="img" aria-label={`${pin.length} de 4 dígitos`}>{[0, 1, 2, 3].map((i) => <span key={i} className={`size-4 rounded-full border-2 border-acao ${i < pin.length ? 'bg-acao' : ''}`} />)}</div>
    <div className="grid grid-cols-3 gap-3">{['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'x'].map((t) => t === '' ? <span key="vazio" /> :
      <button key={t} type="button" aria-label={t === 'x' ? 'Apagar dígito' : t} onClick={() => carregar(t)} className="flex size-18 items-center justify-center rounded-2xl bg-folha font-titulo text-2xl font-bold hover:bg-suave active:bg-linha">{t === 'x' ? <Delete className="size-6" /> : t}</button>)}</div>
  </div>
}

export function CriarPin({ feito, saltar }: { feito: () => void; saltar?: () => void }) {
  const [primeiro, setPrimeiro] = useState<string | null>(null), [nota, setNota] = useState('Vais usá-lo para abrir a app neste aparelho.')
  return <Moldura><Teclado titulo={primeiro ? 'Repete o PIN' : 'Escolhe um PIN de 4 dígitos'} nota={nota} completo={async (p) => {
    if (!primeiro) { setPrimeiro(p); setNota('Escreve outra vez para confirmar.') }
    else if (p === primeiro) { await definirPin(p); feito() }
    else { setPrimeiro(null); setNota('Os PIN não são iguais. Escolhe outra vez.') }
  }} />{saltar && <Botao tom="texto" className="mx-auto mt-6" onClick={saltar}>Cancelar</Botao>}</Moldura>
}

export function Bloqueio({ abrir }: { abrir: () => void }) {
  const ui = useUi()
  const [nota, setNota] = useState<string>(''), [espera, setEspera] = useState(esperaPin())
  useEffect(() => { if (espera <= 0) return; const t = setTimeout(() => setEspera(esperaPin()), 1000); return () => clearTimeout(t) }, [espera])
  return <Moldura>
    <Teclado titulo="Escreve o teu PIN" nota={espera > 0 ? `Demasiadas tentativas. Espera ${espera} segundos.` : nota} completo={async (p) => {
      if (esperaPin() > 0) return setEspera(esperaPin())
      if (await verificarPin(p)) abrir(); else { setNota('PIN errado. Tenta outra vez.'); setEspera(esperaPin()) }
    }} />
    <Botao tom="texto" className="mx-auto mt-6" onClick={async () => {
      if (await ui.confirmar({ titulo: 'Esqueceste-te do PIN?', texto: 'Os dados deste aparelho são apagados. Se tens conta, voltam quando entrares outra vez. Se não tens, precisas de uma cópia de segurança.', botao: 'Apagar e recomeçar', perigo: true })) await limparAparelho()
    }}>Esqueci-me do PIN</Botao>
  </Moldura>
}
