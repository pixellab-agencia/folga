import { useEffect, useRef, useState, type ReactNode } from 'react'
import { erroDeEntrada, lerConvite } from '../lib/convite'
import { Delete } from 'lucide-react'
import { definirDoc, lerDoc, limparAparelho } from '../lib/armazem'
import { hoje, mesDe } from '../lib/formato'
import { substituirPor, validarCopia } from '../lib/fusao'
import { confirmarCodigo, entrar, entrarComGoogle, nuvemConfigurada, pedirCodigo, useNuvem, verConvite, type InfoConvite } from '../lib/nuvem'
import { documentoNovo } from '../lib/padroes'
import { definirPin, esperaPin, verificarPin } from '../lib/pin'
import { Aviso, Botao, CampoTexto, Formulario, useUi } from '../ui/base'

const Moldura = ({ children }: { children: ReactNode }) => <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 py-10">{children}</main>
export const Marca = ({ className = 'size-12' }: { className?: string }) => <img src={`${import.meta.env.BASE_URL}icone.svg`} alt="" className={className} />

/** Botão «Entrar com Google»: no Android a conta Google já está no telemóvel, por isso entra-se com um toque. */
export function BotaoGoogle({ texto = 'Entrar com Google' }: { texto?: string }) {
  const [erro, setErro] = useState<string | null>(null), [espera, setEspera] = useState(false)
  return <div>
    <Botao grande className="w-full" disabled={espera} onClick={async () => { setEspera(true); try { await entrarComGoogle() } catch (e) { setErro((e as Error).message); setEspera(false) } }}>
      <svg viewBox="0 0 24 24" className="size-6 rounded-full bg-white p-0.5" aria-hidden><path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2.1-1.9 3.3-4.8 3.3-8z" /><path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.8c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23z" /><path fill="#FBBC05" d="M5.8 14.1a6.6 6.6 0 0 1 0-4.2V7.1H2.1a11 11 0 0 0 0 9.8z" /><path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7.1l3.7 2.8C6.7 7.3 9.1 5.4 12 5.4z" /></svg>
      {espera ? 'A abrir o Google…' : texto}</Botao>
    {erro && <p role="alert" className="mt-2 text-sai">{erro}</p>}
  </div>
}

/** Entrar com um código enviado por e-mail, para quem não tem conta Google. Sem palavra-passe. */
export function EntrarComCodigo() {
  const [email, setEmail] = useState(''), [codigo, setCodigo] = useState(''), [enviado, setEnviado] = useState(false)
  const [erro, setErro] = useState<string | null>(null), [espera, setEspera] = useState(false)
  const pedir = async () => {
    if (espera) return
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErro('Escreve o teu e-mail.')
    setErro(null); setEspera(true)
    try { await pedirCodigo(email); setEnviado(true); setCodigo('') } catch (e) { setErro((e as Error).message) } finally { setEspera(false) }
  }
  if (!enviado) return <Formulario texto={espera ? 'A enviar…' : 'Enviar código'} enviar={pedir}>
    <CampoTexto rotulo="O seu e-mail" tipo="email" valor={email} mudar={setEmail} autoComplete="email" erro={erro}
      ajuda="Enviamos um código para este e-mail. Não precisas de palavra-passe." />
  </Formulario>
  return <Formulario texto={espera ? 'A confirmar…' : 'Entrar'} enviar={async () => {
    if (espera) return
    if (codigo.replace(/\D/g, '').length < 6) return setErro('Escreve o código que recebeste no e-mail.')
    setErro(null); setEspera(true)
    try { await confirmarCodigo(email, codigo) } catch (e) { setErro((e as Error).message) } finally { setEspera(false) }
  }} extra={<Botao tom="texto" onClick={() => void pedir()} disabled={espera}>Enviar outro código</Botao>}>
    <p>Enviámos um código para <strong className="break-all">{email}</strong>. Pode demorar um minuto; vê também no spam.</p>
    <CampoTexto rotulo="Código" valor={codigo} mudar={setCodigo} autoComplete="one-time-code" erro={erro} autoFocus />
    <button type="button" className="min-h-11 font-semibold text-acao" onClick={() => { setEnviado(false); setErro(null) }}>Mudar o e-mail</button>
  </Formulario>
}

export function Conta({ aoEntrar }: { aoEntrar?: () => void }) {
  const [email, setEmail] = useState(''), [senha, setSenha] = useState('')
  const [erro, setErro] = useState<string | null>(null), [espera, setEspera] = useState(false)
  return <div className="space-y-4">
    <Formulario texto={espera ? 'Aguarda…' : 'Entrar'} enviar={async () => {
      if (espera) return
      if (!/^\S+@\S+\.\S+$/.test(email)) return setErro('Escreve um email válido.')
      if (senha.length < 8) return setErro('A palavra-passe tem pelo menos 8 caracteres.')
      setErro(null); setEspera(true)
      try { await entrar(email, senha); aoEntrar?.() }
      catch (e) { setErro((e as Error).message) } finally { setEspera(false) }
    }}>
      <CampoTexto rotulo="Email" tipo="email" valor={email} mudar={setEmail} autoComplete="email" />
      <CampoTexto rotulo="Palavra-passe" tipo="password" valor={senha} mudar={setSenha} autoComplete="current-password" erro={erro} />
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
  const criar = () => definirDoc(documentoNovo(mesDe(hoje())))
  const convite = lerConvite(), erroEntrar = erroDeEntrada()
  // Quem entra por convite começa logo pelo assistente, assim que se sabe que a conta ainda não tem dados.
  useEffect(() => {
    if (n.email && n.estado === 'sincronizada' && !lerDoc() && (convite || localStorage.getItem('folga.convidadoPor'))) void criar()
  }, [n.email, n.estado, convite])
  if (convite && !n.email) return <BoasVindasConvite codigo={convite} erro={erroEntrar} />
  return <Moldura>
    <Marca /><h1 className="mt-5 text-4xl">Folga</h1>
    <p className="mt-2 mb-8 text-lg text-tinta2">Regista o que recebes e o que gastas, e vê logo quanto podes gastar até ao fim do mês.</p>
    {erroEntrar && <div className="mb-6"><Aviso>{erroEntrar}</Aviso></div>}
    {n.email
      ? <div className="space-y-4">
        {n.estado === 'a_sincronizar' || (n.estado === 'sincronizada' && convite) ? <p>A procurar os teus dados…</p> : n.estado === 'erro' || n.estado === 'offline' ? <Aviso>{n.erro ?? 'Sem ligação à internet. Os teus dados aparecem quando tiveres rede.'}</Aviso>
          : <><p>Entraste como {n.email}. Ainda não há dados guardados nesta conta.</p><Botao grande className="w-full" onClick={criar}>Começar a configurar</Botao><BotaoImportar>Importar ficheiro de dados</BotaoImportar></>}
      </div>
      : <div className="space-y-6">
        {nuvemConfigurada && <><BotaoGoogle />
          <details><summary className="min-h-11 py-2 font-semibold text-acao">Entrar com código por e-mail</summary><div className="pt-3"><EntrarComCodigo /></div></details>
          <details><summary className="min-h-11 py-2 font-semibold text-acao">Entrar com e-mail e palavra-passe</summary><div className="pt-3"><Conta /></div></details></>}
        <div className={nuvemConfigurada ? 'border-t border-linha pt-5' : ''}>
          <p className="mb-3 text-tinta2">{nuvemConfigurada ? 'Também podes usar só neste aparelho, sem conta.' : 'Os dados ficam guardados neste aparelho.'}</p>
          <div className="space-y-2"><BotaoImportar>Importar ficheiro de dados</BotaoImportar><Botao tom="texto" onClick={criar}>Começar do zero</Botao></div>
        </div>
      </div>}
  </Moldura>
}

/** O que a pessoa convidada vê ao abrir o link: quem a convidou e um botão grande para entrar com o Google. */
function BoasVindasConvite({ codigo, erro }: { codigo: string; erro: string | null }) {
  const [info, setInfo] = useState<InfoConvite | null | undefined>(undefined)
  useEffect(() => { void verConvite(codigo).then(setInfo) }, [codigo])
  return <Moldura>
    <Marca /><h1 className="mt-5 text-4xl">{info ? `${info.ajudante} enviou-te um convite para a Folga` : 'Convite para a Folga'}</h1>
    <p className="mt-3 mb-8 text-lg text-tinta2">A Folga mostra quanto podes gastar até ao fim do mês, já com as contas e o crédito tirados. Para começar, entra com a conta Google deste telemóvel, ou com um código enviado para o teu e-mail. Não precisas de palavra-passe nova.</p>
    {erro && <div className="mb-6"><Aviso>{erro}</Aviso></div>}
    {info === undefined ? <p>A abrir o convite…</p>
      : info && !info.valido ? <Aviso>Este convite já foi usado ou expirou. Pede um link novo a {info.ajudante}. Se já criaste a conta, entra na mesma, com o Google ou com o código por e-mail.</Aviso>
      : info === null ? <Aviso>Não encontrei este convite. Confirma que abriste o link completo, ou pede um novo.</Aviso> : null}
    <div className="mt-6 space-y-4"><BotaoGoogle texto="Entrar com Google" />
      <p className="text-sm text-tinta2">Usa o e-mail para onde foi feito o convite, com a conta Google ou com um código. {info?.ajudante ? `${info.ajudante} só vê os teus dados se o autorizares.` : ''}</p>
      <details className="border-t border-linha pt-4"><summary className="min-h-11 py-2 font-semibold text-acao">Não tens conta Google? Entrar com o e-mail</summary>
        <div className="pt-3"><EntrarComCodigo /></div></details></div>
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
