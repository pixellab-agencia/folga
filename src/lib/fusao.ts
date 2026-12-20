import { COLECOES, type Documento, type Registo } from './tipos'
import { normalizar } from './padroes'

const fundir = <T extends Registo>(a: T[], b: T[]): T[] => {
  const m = new Map(a.map((x) => [x.id, x]))
  for (const x of b) { const y = m.get(x.id); if (!y || x.upd > y.upd) m.set(x.id, x) }
  return [...m.values()]
}
/** Junta dois documentos registo a registo: ganha a alteração mais recente de cada um. Nada se perde se os dois aparelhos mudarem coisas diferentes. */
export function fundirDocumentos(a: Documento, b: Documento): Documento {
  const r = { ...a, config: b.config.upd > a.config.upd ? b.config : a.config, regras: b.regras.upd > a.regras.upd ? b.regras : a.regras, perfil: b.perfil.upd > a.perfil.upd ? b.perfil : a.perfil }
  for (const c of COLECOES) (r as Record<string, unknown>)[c] = fundir(a[c] as Registo[], b[c] as Registo[])
  return r
}

/** Verifica um ficheiro de cópia antes de o usar. */
export function validarCopia(x: unknown): Documento {
  const o = x as Documento
  if (!o || typeof o !== 'object' || Array.isArray(o) || o.versao !== 1) throw new Error('Este ficheiro não é uma cópia de segurança desta app.')
  const d = normalizar(o)
  if (d.versao !== 1 || !d.config || !d.regras?.folga || !d.regras?.comissoes || COLECOES.some((c) => !Array.isArray(d[c])))
    throw new Error('Este ficheiro não é uma cópia de segurança desta app.')
  if (COLECOES.some((c) => (d[c] as Registo[]).some((r) => typeof r?.id !== 'string')))
    throw new Error('A cópia de segurança está danificada: há registos sem identificação.')
  return d
}

/** Substitui tudo pelo conteúdo importado, deixando marcas de apagado para a sincronização não repor o antigo. */
export function substituirPor(atual: Documento | null, novo: Documento, agora: number): Documento {
  const r = { ...novo, config: { ...novo.config, upd: agora }, regras: { ...novo.regras, upd: agora }, perfil: { ...novo.perfil, upd: agora } }
  for (const c of COLECOES) {
    const lista = (novo[c] as Registo[]).map((x) => ({ ...x, upd: agora }))
    const ids = new Set(lista.map((x) => x.id))
    const fora = ((atual?.[c] ?? []) as Registo[]).filter((x) => !ids.has(x.id)).map((x) => ({ ...x, apagado: true, upd: agora }))
    ;(r as Record<string, unknown>)[c] = [...lista, ...fora]
  }
  return r
}
