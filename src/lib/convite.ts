/** Código de convite e erros do regresso do Google, lidos do endereço ao abrir a app. */
const CHAVE = 'folga.convite'
let erro: string | null = null

/** Guarda o convite (sobrevive à ida e volta ao Google) e limpa o endereço, sem tocar no ?code= que o Supabase ainda vai ler. */
export function lerEnderecoInicial() {
  const u = new URL(location.href)
  const c = u.searchParams.get('convite')
  if (c && /^[A-Za-z0-9]{8}$/.test(c)) localStorage.setItem(CHAVE, c.toUpperCase())
  const e = u.searchParams.get('error_description') ?? new URLSearchParams(u.hash.slice(1)).get('error_description')
  if (e) erro = /convite/i.test(e) ? e : `Não foi possível entrar: ${e}`
  if (c || e) {
    for (const k of ['convite', 'error', 'error_code', 'error_description']) u.searchParams.delete(k)
    if (e) u.hash = ''
    history.replaceState(null, '', u.toString())
  }
}
export const lerConvite = () => localStorage.getItem(CHAVE)
export const esquecerConvite = () => localStorage.removeItem(CHAVE)
export const erroDeEntrada = () => erro
