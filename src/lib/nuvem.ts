import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import { useSyncExternalStore } from 'react'
import { chaveAtual, definirDoc, definirDonoLocal, esquecerDadosLocais, lerContaAlheia, lerDoc, lerDonoLocal, quandoAlterar, type Nivel } from './armazem'
import { removerPin } from './pin'
import { fundirDocumentos, validarCopia } from './fusao'
import { NUVEM_CHAVE, NUVEM_URL } from '../nuvem.config'

export type EstadoNuvem = 'desligada' | 'a_sincronizar' | 'sincronizada' | 'offline' | 'erro'
interface Info { estado: EstadoNuvem; email: string | null; ultima: number | null; erro: string | null }
let info: Info = { estado: 'desligada', email: null, ultima: null, erro: null }
const ouvintes = new Set<() => void>()
const mudar = (p: Partial<Info>) => { info = { ...info, ...p }; ouvintes.forEach((f) => f()) }
export const useNuvem = () => useSyncExternalStore((f) => { ouvintes.add(f); return () => { ouvintes.delete(f) } }, () => info)

export const nuvemConfigurada = !!(NUVEM_URL && NUVEM_CHAVE)
// PKCE: o regresso do Google vem em ?code=, para não chocar com as rotas em #/.
const cliente: SupabaseClient | null = nuvemConfigurada ? createClient(NUVEM_URL, NUVEM_CHAVE, { auth: { flowType: 'pkce' } }) : null
let sessao: Session | null = null

const traduzir = (m: string) =>
  /invalid login/i.test(m) ? 'Email ou palavra-passe errados.'
  : /not confirmed/i.test(m) ? 'Falta confirmar o email. Abre a mensagem que recebeste e carrega no link.'
  : /fetch|network/i.test(m) ? 'Sem ligação à internet. Tenta outra vez quando tiveres rede.'
  : /convite/i.test(m) ? m
  : /expired|invalid.*(otp|token)|token.*(expired|invalid)/i.test(m) ? 'Esse código não está certo ou já passou o prazo. Pede um código novo.'
  : /rate limit|security purposes|too many/i.test(m) ? 'Já pediste um código há pouco. Espera um minuto e tenta outra vez.'
  : /row-level security|permission denied/i.test(m) ? 'Não tens autorização para alterar esta conta.'
  : `Não foi possível concluir: ${m}`

export async function entrar(email: string, senha: string) {
  const { error } = await cliente!.auth.signInWithPassword({ email, password: senha })
  if (error) throw new Error(traduzir(error.message))
}
/**
 * Entrar sem Google e sem palavra-passe: a Folga envia um código para o e-mail e a pessoa escreve-o.
 * Quem ainda não tem conta só a consegue criar se houver um convite para esse e-mail (hook so_com_convite).
 */
export async function pedirCodigo(email: string) {
  const { error } = await cliente!.auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: true } })
  if (error) throw new Error(traduzir(error.message))
}
export async function confirmarCodigo(email: string, codigo: string) {
  const { error } = await cliente!.auth.verifyOtp({ email: email.trim().toLowerCase(), token: codigo.replace(/\D/g, ''), type: 'email' })
  if (error) throw new Error(traduzir(error.message))
}
/** Entrar com a conta Google do telemóvel: sem palavra-passe nova e sem e-mail para confirmar. */
export async function entrarComGoogle() {
  const volta = location.origin + location.pathname + location.search
  const { error } = await cliente!.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: volta, queryParams: { prompt: 'select_account' } } })
  if (error) throw new Error(traduzir(error.message))
}
export const meuId = () => sessao?.user.id ?? null
export const sair = async () => { await cliente?.auth.signOut({ scope: 'local' }); mudar({ estado: 'desligada', email: null }) }

let emCurso: Promise<void> | null = null, repetir = false
export function sincronizar(): Promise<void> {
  if (!cliente || !sessao) return Promise.resolve()
  if (emCurso) { repetir = true; return emCurso }
  emCurso = executar().finally(() => { emCurso = null; if (repetir) { repetir = false; void sincronizar() } })
  return emCurso
}
async function executar() {
  if (!navigator.onLine) return mudar({ estado: 'offline' })
  mudar({ estado: 'a_sincronizar', erro: null })
  // A conta a sincronizar: a própria ou a de quem se está a ajudar. Se a pessoa trocar de conta a meio, pára.
  const k = chaveAtual(), outra = lerContaAlheia(), alvo = outra?.userId ?? sessao!.user.id
  const mesma = () => chaveAtual() === k
  try {
    for (let tentativa = 0; tentativa < 4; tentativa++) {
      const { data, error } = await cliente!.from('documentos').select('dados, versao').eq('user_id', alvo).maybeSingle()
      if (error) throw error
      if (!mesma()) return
      const remoto = data ? validarCopia(data.dados) : null
      if (!outra) {
        // Os dados deste aparelho são de outra conta (alguém saiu e entrou outra pessoa): não se juntam.
        const dono = lerDonoLocal(), eu = sessao!.user.id
        if (dono && dono !== eu) { await esquecerDadosLocais(); removerPin() }
        if (dono !== eu) definirDonoLocal(eu)
        if (!mesma()) return
      }
      const local = lerDoc()
      const junto = local && remoto ? fundirDocumentos(local, remoto) : local ?? remoto
      if (junto && junto !== local && JSON.stringify(junto) !== JSON.stringify(local)) await definirDoc(junto, false)
      if (!junto || (remoto && JSON.stringify(fundirDocumentos(remoto, junto)) === JSON.stringify(remoto))) break
      // Na conta de outra pessoa só se atualiza o que já existe, e só com autorização para alterar.
      if (outra && (!data || outra.nivel === 'ver')) break
      if (!mesma()) return
      // Só grava se ninguém gravou entretanto; senão volta a ler e a juntar.
      const r = data
        ? await cliente!.from('documentos').update({ dados: junto, versao: data.versao + 1 }).eq('user_id', alvo).eq('versao', data.versao).select('versao')
        : await cliente!.from('documentos').insert({ dados: junto, versao: 1 }).select('versao')
      if (r.error && r.error.code !== '23505') throw r.error
      if (r.data?.length) break
    }
    mudar({ estado: 'sincronizada', ultima: Date.now() })
  } catch (e) {
    const m = (e as Error).message ?? ''
    mudar(/fetch|network/i.test(m) ? { estado: 'offline' } : { estado: 'erro', erro: traduzir(m) })
  }
}

export function iniciarNuvem() {
  if (!cliente) return
  cliente.auth.onAuthStateChange((_e, s) => {
    const novo = s?.user.id !== sessao?.user.id
    sessao = s
    mudar({ email: s?.user.email ?? null, ...(s ? {} : { estado: 'desligada' as const }) })
    if (s && novo) setTimeout(() => void sincronizar(), 0)
  })
  let t: ReturnType<typeof setTimeout>
  quandoAlterar(() => { clearTimeout(t); t = setTimeout(() => void sincronizar(), 1200) })
  const visivel = () => document.visibilityState === 'visible' && void sincronizar()
  document.addEventListener('visibilitychange', visivel)
  addEventListener('online', visivel)
  addEventListener('offline', () => sessao && mudar({ estado: 'offline' }))
  setInterval(visivel, 60000)
}

// ---------- Família: convites, ajudantes e pedidos de ajuda ----------
const c = () => { if (!cliente || !sessao) throw new Error('Entra na tua conta primeiro.'); return cliente }
const ok = <T,>(r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error(traduzir(r.error.message)); return r.data }

export interface InfoConvite { ajudante: string; nome: string; valido: boolean }
/** Pode ser lido antes de entrar, para o ecrã de boas-vindas dizer quem convidou. */
export async function verConvite(codigo: string): Promise<InfoConvite | null> {
  if (!cliente) return null
  const r = await cliente.rpc('ver_convite', { p_codigo: codigo })
  if (r.error) return null
  const x = (r.data as InfoConvite[] | null)?.[0]
  return x ?? null
}
const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const novoCodigo = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => LETRAS[b % LETRAS.length]).join('')
export async function criarConvite(nome: string, email: string, meuNome: string) {
  const codigo = novoCodigo()
  ok(await c().from('convites').insert({ codigo, nome, email: email.trim().toLowerCase(), nome_ajudante: meuNome }))
  return codigo
}
export const linkConvite = (codigo: string) => `${location.origin}${import.meta.env.BASE_URL}?convite=${codigo}`
export async function aceitarConvite(codigo: string): Promise<string> {
  return ok(await c().rpc('aceitar_convite', { p_codigo: codigo })) as string
}

export interface Ajuda { dono: string; ajudante: string; nome_dono: string; nome_ajudante: string; nivel: Nivel | null; aceite_em: string | null }
export interface Convite { codigo: string; nome: string; email: string; expira_em: string; usado_em: string | null }
export async function listarFamilia(): Promise<{ ajudo: Ajuda[]; ajudamMe: Ajuda[]; convites: Convite[] }> {
  const eu = sessao?.user.id
  if (!cliente || !eu) return { ajudo: [], ajudamMe: [], convites: [] }
  const [a, cv] = await Promise.all([cliente.from('ajudantes').select('*'), cliente.from('convites').select('codigo, nome, email, expira_em, usado_em').order('criado_em', { ascending: false })])
  const l = (ok(a) ?? []) as Ajuda[]
  return { ajudo: l.filter((x) => x.ajudante === eu), ajudamMe: l.filter((x) => x.dono === eu), convites: (ok(cv) ?? []) as Convite[] }
}
export async function autorizar(ajudante: string, nivel: Nivel) {
  ok(await c().from('ajudantes').update({ nivel, aceite_em: new Date().toISOString() }).eq('dono', sessao!.user.id).eq('ajudante', ajudante))
}
export async function retirarAutorizacao(ajudante: string) {
  ok(await c().from('ajudantes').update({ nivel: null, aceite_em: null }).eq('dono', sessao!.user.id).eq('ajudante', ajudante))
}
export async function apagarConvite(codigo: string) { ok(await c().from('convites').delete().eq('codigo', codigo)) }

export interface Pedido { id: string; dono: string; texto: string; criado_em: string; resolvido_em: string | null }
export async function pedirAjuda(texto: string) {
  const r = ok(await c().from('pedidos_ajuda').insert({ texto }).select('id')) as { id: string }[]
  // A notificação ao ajudante é um extra: se falhar, o pedido fica na mesma à espera dele na app.
  await c().functions.invoke('avisar', { body: { tipo: 'pedido', id: r[0].id } }).catch(() => {})
}
export async function pedidosAbertos(): Promise<Pedido[]> {
  if (!cliente || !sessao) return []
  return (ok(await cliente.from('pedidos_ajuda').select('*').is('resolvido_em', null).order('criado_em', { ascending: false })) ?? []) as Pedido[]
}
export async function resolverPedido(id: string) { ok(await c().from('pedidos_ajuda').update({ resolvido_em: new Date().toISOString() }).eq('id', id)) }

export async function lerDocumentoDe(userId: string) {
  const d = ok(await c().from('documentos').select('dados').eq('user_id', userId).maybeSingle()) as { dados: unknown } | null
  return d ? validarCopia(d.dados) : null
}

// ---------- Notificações e conta ----------
export async function guardarSubscricao(s: PushSubscription) {
  const j = s.toJSON()
  ok(await c().from('subscricoes_push').upsert({ endpoint: j.endpoint, chaves: j.keys }))
}
/** Apaga a conta e todos os dados na nuvem. Os dados deste aparelho são apagados a seguir por quem chama. */
export async function apagarConta() {
  ok(await c().rpc('apagar_conta'))
  await sair()
}
/** Chave pública das notificações (VAPID). Fica no servidor, que a cria na primeira vez. */
export async function chaveNotificacoes(): Promise<string> {
  const r = await c().functions.invoke('avisar', { body: { tipo: 'chave' } })
  const k = (r.data as { chave?: string } | null)?.chave
  if (r.error || !k) throw new Error('o servidor das notificações ainda não está pronto')
  return k
}
/** Envia uma notificação de experiência para os aparelhos desta conta. Devolve quantas saíram. */
export async function experimentarNotificacao(): Promise<number> {
  const r = await c().functions.invoke('avisar', { body: { tipo: 'teste' } })
  if (r.error) throw new Error('Não foi possível enviar. Tenta outra vez mais tarde.')
  return (r.data as { enviadas?: number })?.enviadas ?? 0
}
