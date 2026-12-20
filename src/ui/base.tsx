import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { ArrowDownLeft, ArrowUpRight, Check, ChevronLeft, ChevronRight, TriangleAlert, X } from 'lucide-react'
import { eur, maiuscula, nomeMes, pct, somaMeses } from '../lib/formato'
import { DESTINOS, type Destino, type Divisao } from '../lib/tipos'

const juntar = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ')

type Tom = 'principal' | 'secundario' | 'perigo' | 'texto'
const TONS: Record<Tom, string> = {
  principal: 'bg-acao text-sobre-acao hover:bg-acao-forte',
  secundario: 'bg-suave text-tinta hover:bg-linha',
  perigo: 'bg-sai text-folha hover:opacity-90',
  texto: 'text-acao hover:underline px-2',
}
export function Botao({ tom = 'principal', grande, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { tom?: Tom; grande?: boolean }) {
  return <button type="button" {...p} className={juntar('inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50',
    grande ? 'min-h-14 px-6 text-lg' : 'min-h-11 px-4', TONS[tom], className)} />
}
export function BotaoIcone({ rotulo, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { rotulo: string }) {
  return <button type="button" aria-label={rotulo} title={rotulo} {...p} className={juntar('inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-tinta2 hover:bg-suave hover:text-tinta disabled:opacity-40', className)} />
}

export function Pagina({ titulo, acao, children }: { titulo: string; acao?: ReactNode; children: ReactNode }) {
  return <>
    <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-3xl">{titulo}</h1>
      {acao}
    </header>
    <div className="space-y-6">{children}</div>
  </>
}
export function Seccao({ titulo, acao, children, className }: { titulo?: string; acao?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={juntar('rounded-2xl bg-folha p-5', className)}>
    {titulo && <div className="mb-3 flex items-center justify-between gap-3"><h2 className="text-lg">{titulo}</h2>{acao}</div>}
    {children}
  </section>
}
export const Vazio = ({ children, acao }: { children: ReactNode; acao?: ReactNode }) =>
  <div className="flex flex-col items-start gap-3 py-2 text-tinta2"><p>{children}</p>{acao}</div>

export function Aviso({ children, acao }: { children: ReactNode; acao?: ReactNode }) {
  return <div className="flex gap-3 rounded-xl bg-aviso-fundo p-4 text-aviso">
    <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
    <div className="min-w-0 flex-1">{children}{acao && <div className="mt-3">{acao}</div>}</div>
  </div>
}

/** Valor com sinal e seta, para entradas e saídas não dependerem só da cor. */
export function Valor({ v, sentido }: { v: number; sentido: 'entra' | 'sai' }) {
  const I = sentido === 'entra' ? ArrowDownLeft : ArrowUpRight
  return <span className={juntar('inline-flex items-center gap-1 font-semibold whitespace-nowrap', sentido === 'entra' ? 'text-entra' : 'text-sai')}>
    <I className="size-4" aria-hidden /><span className="sr-only">{sentido === 'entra' ? 'Entrada' : 'Saída'}</span>{v ? (sentido === 'entra' ? '+' : '−') : ''}{eur(v)}
  </span>
}

// ---------- Destinos ----------
export const NOME_DESTINO: Record<Destino, string> = { amortizar: 'Amortizar dívidas', poupanca: 'Poupança', investir: 'Investir', lazer: 'Lazer', margem: 'Reserva IRS e anulações' }
export const COR = (d: Destino | 'cobrir') => `var(--d-${d})`

/** A tira: cada euro repartido, à escala. */
export function Tira({ divisao, cobrir = 0, alta }: { divisao: Divisao; cobrir?: number; alta?: boolean }) {
  const partes = [...DESTINOS.map((k) => ({ k: k as Destino | 'cobrir', v: divisao[k] })), { k: 'cobrir' as const, v: cobrir }]
  const total = partes.reduce((s, p) => s + p.v, 0)
  return <div aria-hidden className={juntar('tira flex w-full gap-0.5 overflow-hidden rounded-lg', alta ? 'h-12' : 'h-5')} style={total > 0 ? undefined : { background: 'var(--linha)' }}>
    {partes.filter((p) => p.v > 0).map((p) => <span key={p.k} style={{ flexGrow: p.v / total, flexBasis: 0, background: COR(p.k) }} />)}
  </div>
}
export function LegendaDivisao({ divisao, percentagens, claro }: { divisao: Divisao; percentagens?: boolean; claro?: boolean }) {
  const total = DESTINOS.reduce((s, k) => s + divisao[k], 0)
  return <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
    {DESTINOS.filter((k) => divisao[k] > 0).map((k) => <li key={k} className="flex items-center gap-2">
      <span className="size-2.5 rounded-sm" style={{ background: COR(k), boxShadow: claro ? '0 0 0 1.5px rgb(255 255 255 / .55)' : undefined }} aria-hidden />
      <span>{NOME_DESTINO[k]}</span><strong className="font-semibold">{eur(divisao[k])}</strong>{percentagens && total > 0 && <span className="text-tinta2">{pct((divisao[k] / total) * 100)}</span>}
    </li>)}
  </ul>
}
export function Barra({ valor, max, cor = 'var(--acao)', rotulo }: { valor: number; max: number; cor?: string; rotulo: string }) {
  const p = max > 0 ? Math.min(100, Math.max(0, (valor / max) * 100)) : 0
  return <div role="progressbar" aria-label={rotulo} aria-valuenow={Math.round(p)} aria-valuemin={0} aria-valuemax={100} className="h-2 w-full overflow-hidden rounded-full bg-suave">
    <div className="h-full rounded-full" style={{ width: `${p}%`, background: cor }} />
  </div>
}

// ---------- Campos ----------
export function Campo({ rotulo, erro, ajuda, children }: { rotulo: string; erro?: string | null; ajuda?: ReactNode; children: (p: { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string; className: string }) => ReactNode }) {
  const id = useId()
  return <div>
    <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">{rotulo}</label>
    {children({ id, 'aria-invalid': !!erro, 'aria-describedby': erro || ajuda ? `${id}-n` : undefined, className: 'campo' })}
    {(erro || ajuda) && <p id={`${id}-n`} className={juntar('mt-1.5 text-sm', erro ? 'text-sai' : 'text-tinta2')}>{erro || ajuda}</p>}
  </div>
}
export function CampoTexto({ rotulo, valor, mudar, erro, ajuda, tipo = 'text', ...r }: { rotulo: string; valor: string; mudar: (v: string) => void; erro?: string | null; ajuda?: ReactNode; tipo?: string; autoFocus?: boolean; autoComplete?: string; placeholder?: string; min?: string }) {
  return <Campo rotulo={rotulo} erro={erro} ajuda={ajuda}>{(p) => <input {...p} {...r} type={tipo} value={valor} onChange={(e) => mudar(e.target.value)} />}</Campo>
}
export function CampoEuros({ rotulo, valor, mudar, erro, ajuda, sufixo = '€', autoFocus }: { rotulo: string; valor: string; mudar: (v: string) => void; erro?: string | null; ajuda?: ReactNode; sufixo?: string; autoFocus?: boolean }) {
  return <Campo rotulo={rotulo} erro={erro} ajuda={ajuda}>{(p) => <div className="relative">
    <input {...p} autoFocus={autoFocus} inputMode="decimal" autoComplete="off" placeholder="0,00" value={valor} onChange={(e) => mudar(e.target.value)} className="campo pr-9 font-semibold" />
    <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-tinta2">{sufixo}</span></div>}</Campo>
}
export function Escolha<T extends string>({ rotulo, valor, mudar, opcoes, erro, ajuda }: { rotulo: string; valor: T; mudar: (v: T) => void; opcoes: [T, string][]; erro?: string | null; ajuda?: ReactNode }) {
  return <Campo rotulo={rotulo} erro={erro} ajuda={ajuda}>{(p) => <select {...p} value={valor} onChange={(e) => mudar(e.target.value as T)}>{opcoes.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>}</Campo>
}
export function Caixa({ rotulo, valor, mudar }: { rotulo: ReactNode; valor: boolean; mudar: (v: boolean) => void }) {
  return <label className="flex min-h-11 cursor-pointer items-center gap-3"><input type="checkbox" className="size-5 shrink-0 accent-acao" checked={valor} onChange={(e) => mudar(e.target.checked)} /><span>{rotulo}</span></label>
}
export function Segmentos<T extends string>({ rotulo, valor, mudar, opcoes }: { rotulo: string; valor: T; mudar: (v: T) => void; opcoes: [T, string][] }) {
  return <div role="group" aria-label={rotulo} className="flex max-w-full gap-1 overflow-x-auto rounded-xl bg-suave p-1">
    {opcoes.map(([v, t]) => <button key={v} type="button" aria-pressed={v === valor} onClick={() => mudar(v)}
      className={juntar('min-h-10 flex-1 rounded-lg px-3.5 text-sm font-semibold whitespace-nowrap', v === valor ? 'bg-folha text-tinta' : 'text-tinta2 hover:text-tinta')}>{t}</button>)}
  </div>
}
export function SeletorMes({ mes, mudar }: { mes: string; mudar: (m: string) => void }) {
  return <div className="flex w-fit items-center rounded-xl bg-folha">
    <BotaoIcone rotulo="Mês anterior" onClick={() => mudar(somaMeses(mes, -1))}><ChevronLeft className="size-5" /></BotaoIcone>
    <span className="min-w-40 text-center font-semibold" aria-live="polite">{maiuscula(nomeMes(mes))}</span>
    <BotaoIcone rotulo="Mês seguinte" onClick={() => mudar(somaMeses(mes, 1))}><ChevronRight className="size-5" /></BotaoIcone>
  </div>
}

// ---------- Janelas, avisos e confirmações ----------
export function Janela({ titulo, fechar, children }: { titulo: string; fechar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal() }, [])
  return <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); fechar() }} onMouseDown={(e) => e.target === ref.current && fechar()}
    className="folheto m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-3xl bg-folha p-0 sm:m-auto sm:max-w-lg sm:rounded-3xl">
    <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6">
      <div className="mb-4 flex items-start justify-between gap-3"><h2 id={id} className="pt-1.5 text-xl">{titulo}</h2><BotaoIcone rotulo="Fechar" onClick={fechar}><X className="size-5" /></BotaoIcone></div>
      {children}
    </div>
  </dialog>
}
export function Formulario({ enviar, texto, children, extra }: { enviar: () => void; texto: string; children: ReactNode; extra?: ReactNode }) {
  return <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); enviar() }}>{children}
    <div className="flex flex-wrap items-center gap-3 pt-2"><Botao type="submit" className="flex-1">{texto}</Botao>{extra}</div></form>
}

interface Ui {
  avisar: (t: string) => void
  confirmar: (o: { titulo: string; texto: ReactNode; botao: string; perigo?: boolean }) => Promise<boolean>
  abrir: (titulo: string, conteudo: (fechar: () => void) => ReactNode) => void
}
const Ctx = createContext<Ui>(null!)
export const useUi = () => useContext(Ctx)
export function UiProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ t: string; n: number } | null>(null)
  const [jan, setJan] = useState<{ titulo: string; c: (f: () => void) => ReactNode; n: number } | null>(null)
  const [conf, setConf] = useState<{ o: Parameters<Ui['confirmar']>[0]; r: (v: boolean) => void } | null>(null)
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 3500); return () => clearTimeout(t) }, [toast])
  const n = useRef(0)
  // Avisos que vêm de fora dos ecrãs (por exemplo, uma alteração recusada na conta de outra pessoa).
  useEffect(() => { const f = (e: Event) => setToast({ t: (e as CustomEvent<string>).detail, n: ++n.current }); addEventListener('folga:aviso', f); return () => removeEventListener('folga:aviso', f) }, [])
  const ui = useMemo<Ui>(() => ({
    avisar: (t) => setToast({ t, n: ++n.current }),
    confirmar: (o) => new Promise((r) => setConf({ o, r })),
    abrir: (titulo, c) => setJan({ titulo, c, n: ++n.current }),
  }), [])
  const fechar = () => setJan(null)
  const responder = (v: boolean) => { conf?.r(v); setConf(null) }
  return <Ctx.Provider value={ui}>
    {children}
    {jan && <Janela key={jan.n} titulo={jan.titulo} fechar={fechar}>{jan.c(fechar)}</Janela>}
    {conf && <Janela titulo={conf.o.titulo} fechar={() => responder(false)}>
      <div className="mb-5 text-tinta2">{conf.o.texto}</div>
      <div className="flex gap-3"><Botao tom="secundario" className="flex-1" onClick={() => responder(false)}>Cancelar</Botao><Botao tom={conf.o.perigo ? 'perigo' : 'principal'} className="flex-1" onClick={() => responder(true)}>{conf.o.botao}</Botao></div>
    </Janela>}
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4 lg:bottom-8">
      {toast && <div key={toast.n} className="folheto flex items-center gap-2 rounded-xl bg-tinta px-4 py-3 font-medium text-fundo"><Check className="size-5" aria-hidden />{toast.t}</div>}
    </div>
  </Ctx.Provider>
}

// ---------- Modo simples e assistente ----------
/** Escolha grande, para tocar com o polegar: um quadrado com o visto e o texto. */
export function Opcao({ ativo, onClick, children, nota }: { ativo: boolean; onClick: () => void; children: ReactNode; nota?: ReactNode }) {
  return <button type="button" aria-pressed={ativo} onClick={onClick} className={juntar('flex min-h-14 w-full items-center gap-3 rounded-2xl border-2 px-4 py-2 text-left font-semibold',
    ativo ? 'border-acao bg-suave' : 'border-linha bg-folha hover:bg-suave')}>
    <span aria-hidden className={juntar('flex size-7 shrink-0 items-center justify-center rounded-lg border-2', ativo ? 'border-acao bg-acao text-sobre-acao' : 'border-linha')}>{ativo && <Check className="size-5" />}</span>
    <span className="min-w-0 flex-1">{children}</span>{nota && <span className="text-sm font-normal text-tinta2">{nota}</span>}
  </button>
}
/** Grelha de dias do mês. */
export function Dias({ rotulo, valor, mudar }: { rotulo: string; valor: number | null; mudar: (d: number) => void }) {
  return <div role="group" aria-label={rotulo} className="grid grid-cols-7 gap-1.5">
    {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => <button key={d} type="button" aria-pressed={d === valor} onClick={() => mudar(d)}
      className={juntar('min-h-11 rounded-xl font-semibold', d === valor ? 'bg-acao text-sobre-acao' : 'bg-suave hover:bg-linha')}>{d}</button>)}
  </div>
}
