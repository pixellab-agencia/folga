// Função «avisar»: envia as notificações da Folga.
// - { tipo: 'lembretes' }: chamada de hora a hora pelo pg_cron, com o cabeçalho x-folga-cron.
// - { tipo: 'pedido', id }: chamada pela app quando alguém pede ajuda; avisa quem a ajuda.
// - { tipo: 'teste' }: chamada pela app para experimentar as notificações no próprio telemóvel.
// - { tipo: 'chave' }: devolve a chave pública das notificações, para a app subscrever.
// As chaves VAPID e o segredo do cron ficam na tabela folga_segredos, que só a própria função lê.
// Na primeira chamada, a função cria as chaves VAPID sozinhas. VAPID_CONTACTO (mailto:...) é opcional.
// Publicar com: supabase functions deploy avisar --no-verify-jwt (a função verifica ela própria quem chama).
import { createClient } from 'jsr:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3'
import { emLisboa, notificacoes, type DocLembretes, type Notificacao } from '../_shared/lembretes.ts'

const env = (k: string) => Deno.env.get(k) ?? ''
const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'))

let segredos: Record<string, string> | null = null
async function lerSegredos() {
  if (segredos) return segredos
  const { data, error } = await admin.from('folga_segredos').select('nome, valor')
  if (error) throw new Error(`segredos: ${error.message}`)
  const s = Object.fromEntries((data ?? []).map((x) => [x.nome, x.valor])) as Record<string, string>
  if (!s.vapid_publica || !s.vapid_privada) {
    const k = webpush.generateVAPIDKeys()
    const { error: e1 } = await admin.from('folga_segredos').upsert([{ nome: 'vapid_publica', valor: k.publicKey }, { nome: 'vapid_privada', valor: k.privateKey }], { onConflict: 'nome', ignoreDuplicates: true })
    if (e1) throw new Error(`segredos: ${e1.message}`)
    const { data: d2 } = await admin.from('folga_segredos').select('nome, valor')
    Object.assign(s, Object.fromEntries((d2 ?? []).map((x) => [x.nome, x.valor])))
  }
  webpush.setVapidDetails(env('VAPID_CONTACTO') || 'mailto:folga@example.invalid', s.vapid_publica, s.vapid_privada)
  segredos = s
  return s
}
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' }
const resposta = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

async function enviar(userIds: string[], n: Notificacao) {
  if (!userIds.length) return 0
  const { data } = await admin.from('subscricoes_push').select('endpoint, chaves').in('user_id', userIds)
  let enviadas = 0
  for (const s of data ?? []) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: s.chaves }, JSON.stringify(n), { TTL: 6 * 3600, topic: n.tag.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) })
      enviadas++
    } catch (e) {
      // O telemóvel deixou de aceitar (app desinstalada ou permissão retirada): esquece esta subscrição.
      const c = (e as { statusCode?: number }).statusCode
      if (c === 404 || c === 410) await admin.from('subscricoes_push').delete().eq('endpoint', s.endpoint)
    }
  }
  return enviadas
}

async function quemChama(req: Request) {
  const jwt = req.headers.get('Authorization')?.replace(/^Bearer /, '')
  if (!jwt) return null
  const { data } = await admin.auth.getUser(jwt)
  return data.user?.id ?? null
}

async function atender(req: Request) {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return resposta({ erro: 'Use POST.' }, 405)
  const corpo = await req.json().catch(() => ({})) as { tipo?: string; id?: string }
  const seg = await lerSegredos()
  if (corpo.tipo === 'chave') return resposta({ chave: seg.vapid_publica })

  if (corpo.tipo === 'lembretes') {
    if (!seg.cron || req.headers.get('x-folga-cron') !== seg.cron) return resposta({ erro: 'Sem autorização.' }, 401)
    const agora = emLisboa(new Date())
    const { data, error } = await admin.from('documentos').select('user_id, dados')
    if (error) return resposta({ erro: error.message }, 500)
    let enviadas = 0
    for (const linha of data ?? []) {
      try { for (const n of notificacoes(linha.dados as DocLembretes, agora)) enviadas += await enviar([linha.user_id], n) }
      catch (e) { console.error('lembretes', linha.user_id, e) }
    }
    return resposta({ enviadas })
  }

  const eu = await quemChama(req)
  if (!eu) return resposta({ erro: 'Sem autorização.' }, 401)

  if (corpo.tipo === 'pedido' && corpo.id) {
    const { data: p } = await admin.from('pedidos_ajuda').select('dono, texto').eq('id', corpo.id).maybeSingle()
    if (!p || p.dono !== eu) return resposta({ erro: 'Pedido não encontrado.' }, 404)
    const { data: aj } = await admin.from('ajudantes').select('ajudante, nome_dono').eq('dono', eu)
    const nome = aj?.[0]?.nome_dono || 'Alguém da família'
    const enviadas = await enviar((aj ?? []).map((a) => a.ajudante), { tag: `ajuda-${corpo.id}`, titulo: `${nome} pediu ajuda`, corpo: p.texto.slice(0, 180), url: '#/familia' })
    return resposta({ enviadas })
  }

  if (corpo.tipo === 'teste') {
    const enviadas = await enviar([eu], { tag: 'teste', titulo: 'A Folga está a funcionar', corpo: 'É assim que vai receber os lembretes.', url: '#/inicio' })
    return resposta({ enviadas })
  }
  return resposta({ erro: 'Pedido desconhecido.' }, 400)
}

Deno.serve(async (req) => {
  try { return await atender(req) }
  catch (e) { console.error('avisar', e); return resposta({ erro: 'Erro interno.', detalhe: String((e as Error)?.message ?? e).slice(0, 300) }, 500) }
})
