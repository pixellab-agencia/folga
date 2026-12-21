import { useState } from 'react'
import { BellRing } from 'lucide-react'
import { gravarPerfil, useDoc } from '../lib/armazem'
import { NOME_ENTRADA, registarRecebido, tipoBase } from '../lib/acoes'
import { ativarNotificacoes, permissao } from '../lib/avisos'
import { rendimentoPrevisto, subsidiosDoMes, vivos } from '../lib/estado'
import { eur, hoje, lerValor, nomeMes, paraCampo } from '../lib/formato'
import { perguntaOrdenado } from '../lib/lembretes'
import { experimentarNotificacao, useNuvem } from '../lib/nuvem'
import type { Lembrete } from '../lib/tipos'
import { Botao, Caixa, CampoEuros, Dias, Escolha, useUi } from './base'
import { ParaOndeVai } from './destino'

const HORAS: [string, string][] = Array.from({ length: 16 }, (_, i) => { const h = `${String(i + 7).padStart(2, '0')}:00`; return [h, h] })
const AVISOS: [string, string][] = [['-1', 'Não avisar'], ['0', 'No próprio dia'], ['1', 'Na véspera'], ['2', '2 dias antes'], ['3', '3 dias antes']]
export const resumoLembrete = (l: Lembrete) => l.ativo ? `Todos os dias, do dia ${l.diaInicio} ao dia ${l.diaFim}, às ${l.hora}` : 'Desligados'

/** Ligar as notificações neste telemóvel. Funciona com sessão iniciada, porque a subscrição fica guardada na conta. */
export function LigarNotificacoes() {
  const n = useNuvem(), ui = useUi()
  const [estado, setEstado] = useState(permissao()), [erro, setErro] = useState<string | null>(null)
  if (!n.email) return <p className="text-sm text-tinta2">Para receber notificações, entra na tua conta. Sem conta, a pergunta aparece quando abrires a app.</p>
  if (estado === 'sem_suporte') return <p className="text-sm text-tinta2">Este navegador não mostra notificações. A pergunta aparece quando abrires a app.</p>
  return <div className="space-y-3">
    {estado === 'granted'
      ? <Botao tom="secundario" className="w-full" onClick={async () => {
        const e = await ativarNotificacoes(); if (e) return setErro(e)
        try { const k = await experimentarNotificacao(); ui.avisar(k ? 'Notificação enviada' : 'Ainda não está pronto. Tenta daqui a pouco.') } catch (x) { setErro((x as Error).message) }
      }}><BellRing className="size-5" />Experimentar notificação</Botao>
      : <Botao grande className="w-full" onClick={async () => { const e = await ativarNotificacoes(); setErro(e); setEstado(permissao()); if (!e) ui.avisar('Notificações ligadas') }}><BellRing className="size-6" />Permitir notificações</Botao>}
    {estado !== 'granted' && <p className="text-sm text-tinta2">Sem isto, a Folga não consegue avisar. O Android pergunta uma vez: toca em «Permitir».</p>}
    {estado === 'granted' && <p className="text-sm text-tinta2">Se os avisos não chegarem, tira o Chrome da poupança de bateria: Definições do telemóvel › Aplicações › Chrome › Bateria › Sem restrições.</p>}
    {erro && <p role="alert" className="text-sai">{erro}</p>}
  </div>
}

export function FormLembrete({ depois, textoBotao = 'Guardar lembretes' }: { depois?: () => void; textoBotao?: string }) {
  const doc = useDoc(), ui = useUi(), l = doc.perfil.lembrete
  const [ativo, setAtivo] = useState(l.ativo || !doc.perfil.configurado), [ini, setIni] = useState(l.diaInicio), [fim, setFim] = useState(l.diaFim)
  const [hora, setHora] = useState(l.hora), [aviso, setAviso] = useState(String(l.avisoPagamentos ?? -1))
  const o = doc.perfil.modelo === 'reformado' ? 'a pensão' : 'o ordenado'
  return <div className="space-y-5">
    <Caixa rotulo={`Perguntar se já recebi ${o}`} valor={ativo} mudar={setAtivo} />
    {ativo && <>
      <div><p className="mb-2 font-semibold">Começar a perguntar no dia</p><Dias rotulo="Dia em que começa" valor={ini} mudar={setIni} /></div>
      <div><p className="mb-2 font-semibold">Parar no dia</p><Dias rotulo="Dia em que para" valor={fim} mudar={setFim} />
        <p className="mt-2 text-sm text-tinta2">{fim < ini ? `Pergunta do dia ${ini} até ao dia ${fim} do mês seguinte.` : `Pergunta do dia ${ini} ao dia ${fim}.`} Quando responderes que já recebeste, para até ao mês seguinte.</p></div>
      <Escolha rotulo="A que horas" valor={hora} mudar={setHora} opcoes={HORAS} />
      <Escolha rotulo="Avisar antes de cada conta fixa" valor={aviso} mudar={setAviso} opcoes={AVISOS} />
    </>}
    <Botao grande className="w-full" onClick={async () => {
      await gravarPerfil({ lembrete: { ativo, diaInicio: ini, diaFim: fim, hora, avisoPagamentos: Number(aviso) < 0 ? null : Number(aviso) } })
      ui.avisar('Lembretes guardados'); depois?.()
    }}>{textoBotao}</Botao>
  </div>
}

/** A pergunta do ordenado dentro da app, durante a janela escolhida, até haver resposta. */
export function PerguntaOrdenado() {
  const doc = useDoc(), ui = useUi()
  const [d] = useState(() => { const [a, m, x] = hoje().split('-').map(Number); return { ano: a, mes: m, dia: x } })
  const mes = perguntaOrdenado(doc, d)
  const [outro, setOutro] = useState(false), [valor, setValor] = useState('')
  const [adiado, setAdiado] = useState(() => sessionStorage.getItem('folga.adiado') === hoje())
  if (!mes || adiado) return null
  const tipo = tipoBase(doc), previsto = rendimentoPrevisto(doc, mes).base
  const registar = async (v: number) => {
    // Fica no mês perguntado: assim a pergunta desaparece mesmo quando o dinheiro chega noutro dia que não o habitual.
    await registarRecebido(tipo, v, undefined, hoje(), mes); ui.avisar(`${NOME_ENTRADA[tipo]} registado`)
    ui.abrir(`Para onde vai ${tipo === 'pensao' ? 'a pensão' : tipo === 'ordenado' ? 'o ordenado' : 'o dinheiro'} de ${nomeMes(mes, false)}`, (f) => <ParaOndeVai mes={mes} fechar={f} />)
  }
  return <section className="rounded-3xl border-2 border-acao bg-folha p-5" aria-live="polite">
    <h2 className="text-xl">Já recebeste {tipo === 'pensao' ? 'a pensão' : 'o ordenado'} de {nomeMes(mes, false)}?</h2>
    {previsto > 0 && <p className="mt-1 text-tinta2">Previsto: {eur(previsto)}</p>}
    {outro ? <div className="mt-4 space-y-3">
      <CampoEuros rotulo="Quanto recebeste?" valor={valor} mudar={setValor} autoFocus />
      <Botao grande className="w-full" onClick={() => { const v = lerValor(valor); if (v && v > 0) void registar(v) }}>Guardar</Botao>
    </div> : <div className="mt-4 grid gap-3">
      {previsto > 0 && <Botao grande onClick={() => void registar(previsto)}>Sim, recebi {eur(previsto)}</Botao>}
      <Botao grande tom={previsto > 0 ? 'secundario' : 'principal'} onClick={() => { setOutro(true); setValor(previsto > 0 ? paraCampo(previsto) : '') }}>{previsto > 0 ? 'Recebi outro valor' : 'Sim, já recebi'}</Botao>
      <Botao grande tom="secundario" onClick={() => { sessionStorage.setItem('folga.adiado', hoje()); setAdiado(true) }}>Ainda não</Botao>
    </div>}
  </section>
}

/** Subsídio de férias ou de Natal previsto para este mês e ainda não registado. */
export function AvisoSubsidio({ mes }: { mes: string }) {
  const doc = useDoc()
  const s = subsidiosDoMes(doc, mes).filter((f) => !vivos(doc.entradas).some((e) => e.tipo === f.tipo && e.mesOrcamento.slice(0, 4) === mes.slice(0, 4)))
  if (!s.length) return null
  return <section className="rounded-2xl bg-suave p-5">
    <p className="font-semibold">Este mês chega o {s.map((f) => NOME_ENTRADA[f.tipo as 'subsidio_ferias'].toLowerCase()).join(' e o ')}.</p>
    <p className="text-tinta2">Quando chegar, toca em «Recebi dinheiro». A app pergunta o que queres fazer com ele: guardar, pagar o crédito mais depressa ou usar este mês.</p>
  </section>
}
