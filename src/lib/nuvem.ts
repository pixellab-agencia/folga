import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import { useSyncExternalStore } from 'react'
import { definirDoc, lerDoc, quandoAlterar } from './armazem'
import { fundirDocumentos, validarCopia } from './fusao'
import { NUVEM_CHAVE, NUVEM_URL } from '../nuvem.config'

export type EstadoNuvem = 'desligada' | 'a_sincronizar' | 'sincronizada' | 'offline' | 'erro'
interface Info { estado: EstadoNuvem; email: string | null; ultima: number | null; erro: string | null }
let info: Info = { estado: 'desligada', email: null, ultima: null, erro: null }
const ouvintes = new Set<() => void>()
const mudar = (p: Partial<Info>) => { info = { ...info, ...p }; ouvintes.forEach((f) => f()) }
export const useNuvem = () => useSyncExternalStore((f) => { ouvintes.add(f); return () => { ouvintes.delete(f) } }, () => info)

export const nuvemConfigurada = !!(NUVEM_URL && NUVEM_CHAVE)
const cliente: SupabaseClient | null = nuvemConfigurada ? createClient(NUVEM_URL, NUVEM_CHAVE) : null
let sessao: Session | null = null

const traduzir = (m: string) =>
  /invalid login/i.test(m) ? 'Email ou palavra-passe errados.'
  : /not confirmed/i.test(m) ? 'Falta confirmar o email. Abre a mensagem que recebeste e carrega no link.'
  : /signups? not allowed|disabled/i.test(m) ? 'Não é possível criar contas novas nesta app.'
  : /already registered/i.test(m) ? 'Já existe uma conta com este email. Entra com a palavra-passe.'
  : /password/i.test(m) ? 'A palavra-passe é demasiado fraca. Usa pelo menos 8 caracteres.'
  : /fetch|network/i.test(m) ? 'Sem ligação à internet. Tenta outra vez quando tiveres rede.'
  : `Não foi possível concluir: ${m}`

export async function entrar(email: string, senha: string) {
  const { error } = await cliente!.auth.signInWithPassword({ email, password: senha })
  if (error) throw new Error(traduzir(error.message))
}
/** Devolve true se já ficou com sessão, false se falta confirmar o email. */
export async function criarConta(email: string, senha: string) {
  const { data, error } = await cliente!.auth.signUp({ email, password: senha, options: { emailRedirectTo: location.href.split('#')[0] } })
  if (error) throw new Error(traduzir(error.message))
  return !!data.session
}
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
  try {
    for (let tentativa = 0; tentativa < 4; tentativa++) {
      const { data, error } = await cliente!.from('documentos').select('dados, versao').maybeSingle()
      if (error) throw error
      const remoto = data ? validarCopia(data.dados) : null
      const local = lerDoc()
      const junto = local && remoto ? fundirDocumentos(local, remoto) : local ?? remoto
      if (junto && junto !== local && JSON.stringify(junto) !== JSON.stringify(local)) await definirDoc(junto, false)
      if (!junto || (remoto && JSON.stringify(fundirDocumentos(remoto, junto)) === JSON.stringify(remoto))) break
      // Só grava se ninguém gravou entretanto; senão volta a ler e a juntar.
      const r = data
        ? await cliente!.from('documentos').update({ dados: junto, versao: data.versao + 1 }).eq('versao', data.versao).select('versao')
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
