import { useState } from 'react'
import { Pencil, Plus, Trash2, Users } from 'lucide-react'
import { Download, RefreshCw } from 'lucide-react'
import { apagar, gravar, gravarConfig, gravarPerfil, gravarRegras, lerDoc, limparAparelho, novoId, useContaAlheia, useDoc } from '../lib/armazem'
import { cartaoMensal, ordenadoLiquido, validarPercentagens } from '../lib/calculo'
import { carteirasEmUso, CATEGORIAS, vivos } from '../lib/estado'
import { dataPT, eur, hoje, lerValor, paraCampo } from '../lib/formato'
import { apagarConta, nuvemConfigurada, sair, sincronizar, useNuvem } from '../lib/nuvem'
import { MODELOS, NOMES_CARTEIRA, REGRAS_PADRAO } from '../lib/padroes'
import { DESTINOS, type Destino, type Divisao, type Fonte, type Modulos, type TipoCarteira, type TipoFonte } from '../lib/tipos'
import { Aviso, Botao, BotaoIcone, Caixa, CampoEuros, CampoTexto, COR, Escolha, Formulario, NOME_DESTINO, Pagina, Seccao, useUi, Vazio } from '../ui/base'
import { FormLembrete, LigarNotificacoes, resumoLembrete } from '../ui/lembretes'
import { AspetoApp } from './Simples'
import { ir } from '../ui/rota'
import { NOME_PROJETO, NOME_TIPO } from '../ui/formularios'
import { SeccaoJuros } from '../ui/juros'
import { BotaoGoogle, BotaoImportar, Conta, EntrarComCodigo } from './Acesso'

type Coluna = `${'folga' | 'comissoes'}.${'fase1' | 'fase2'}`
const COLUNAS: [Coluna, string][] = [['folga.fase1', 'Com dívidas'], ['folga.fase2', 'Sem dívidas'], ['comissoes.fase1', 'Com dívidas'], ['comissoes.fase2', 'Sem dívidas']]

function Regras() {
  const doc = useDoc(), ui = useUi()
  const deRegras = (r: typeof REGRAS_PADRAO) => Object.fromEntries(COLUNAS.map(([c]) => { const [t, f] = c.split('.') as ['folga', 'fase1']; return [c, Object.fromEntries(DESTINOS.map((d) => [d, String(r[t][f][d]).replace('.', ',')]))] })) as Record<Coluna, Record<Destino, string>>
  const [v, setV] = useState(() => deRegras(doc.regras))
  const num = (c: Coluna) => Object.fromEntries(DESTINOS.map((d) => [d, lerValor(v[c][d] || '0') ?? NaN])) as Divisao
  const erros = COLUNAS.map(([c]) => validarPercentagens(num(c)))
  const tabela = (t: 'folga' | 'comissoes', titulo: string) => <div className="min-w-0"><h3 className="mb-2">{titulo}</h3>
    <table className="w-full"><thead className="text-sm text-tinta2"><tr><th className="text-left font-semibold">Destino</th>{COLUNAS.filter(([c]) => c.startsWith(t)).map(([c, n]) => <th key={c} className="pb-1 pl-2 text-right font-semibold">{n}</th>)}</tr></thead>
      <tbody>{DESTINOS.map((d) => <tr key={d}><td className="py-1.5 pr-2"><span className="flex items-center gap-2"><span className="size-2.5 shrink-0 rounded-sm" style={{ background: COR(d) }} aria-hidden />{NOME_DESTINO[d]}</span></td>
        {COLUNAS.filter(([c]) => c.startsWith(t)).map(([c, n]) => <td key={c} className="w-22 py-1.5 pl-2"><div className="relative"><input aria-label={`${titulo}, ${n.toLowerCase()}: ${NOME_DESTINO[d]}`} inputMode="decimal" className="campo !min-h-11 !px-2 !pr-7 text-right" value={v[c][d]} onChange={(e) => setV({ ...v, [c]: { ...v[c], [d]: e.target.value } })} /><span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-sm text-tinta2">%</span></div></td>)}</tr>)}
      </tbody></table>
    {COLUNAS.map(([c, n], i) => c.startsWith(t) && erros[i] && <p key={c} role="alert" className="mt-1 text-sm text-sai">{n}: {erros[i]}</p>)}
  </div>
  return <Seccao titulo="Regras de divisão">
    <div className="grid gap-8 lg:grid-cols-2">{tabela('folga', 'Folga do ordenado')}{tabela('comissoes', 'Comissões')}</div>
    <div className="mt-5 flex flex-wrap gap-3"><Botao disabled={erros.some(Boolean)} onClick={() => { gravarRegras({ folga: { fase1: num('folga.fase1'), fase2: num('folga.fase2') }, comissoes: { fase1: num('comissoes.fase1'), fase2: num('comissoes.fase2') } }); ui.avisar('Regras guardadas') }}>Guardar regras</Botao>
      <Botao tom="secundario" onClick={() => setV(deRegras(REGRAS_PADRAO))}>Repor originais</Botao></div>
    <p className="mt-3 text-sm text-tinta2">As novas regras valem para as próximas divisões. As já confirmadas não mudam.</p>
  </Seccao>
}

function Rendimento() {
  const doc = useDoc(), ui = useUi(), c = doc.config
  const [f, setF] = useState({ salarioBruto: paraCampo(c.salarioBruto), descontoSS: paraCampo(c.descontoSS), subsidioDia: paraCampo(c.subsidioDia), diasTrabalho: String(c.diasTrabalho), metaFundo: paraCampo(c.metaFundo) })
  const [mesInicio, setMesInicio] = useState(c.mesInicio)
  const n = Object.fromEntries(Object.entries(f).map(([k, x]) => [k, lerValor(x)])) as Record<keyof typeof f, number | null>
  const erro = (k: keyof typeof f, max = Infinity) => (n[k] === null || n[k]! < 0 || n[k]! > max ? `Escreve um valor entre 0 e ${max === Infinity ? 'o que precisares' : max}.` : null)
  const campo = (k: keyof typeof f) => ({ valor: f[k], mudar: (x: string) => setF({ ...f, [k]: x }) })
  const mau = erro('salarioBruto') || erro('descontoSS', 100) || erro('subsidioDia') || erro('diasTrabalho', 31) || erro('metaFundo') || !/^\d{4}-\d{2}$/.test(mesInicio)
  return <Seccao titulo="Rendimento e metas">
    <Formulario texto="Guardar" enviar={() => { if (mau) return; gravarConfig({ ...(n as Record<keyof typeof f, number>), mesInicio }); ui.avisar('Definições guardadas') }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoEuros rotulo="Ordenado bruto" {...campo('salarioBruto')} erro={erro('salarioBruto')} />
        <CampoEuros rotulo="Desconto para a Segurança Social" sufixo="%" {...campo('descontoSS')} erro={erro('descontoSS', 100)} />
        <CampoEuros rotulo="Subsídio de refeição por dia" {...campo('subsidioDia')} erro={erro('subsidioDia')} />
        <CampoEuros rotulo="Dias de trabalho por mês" sufixo="" {...campo('diasTrabalho')} erro={erro('diasTrabalho', 31)} />
        <CampoEuros rotulo="Meta do fundo de emergência" {...campo('metaFundo')} erro={erro('metaFundo')} />
        <CampoTexto rotulo="Primeiro mês do plano" tipo="month" valor={mesInicio} mudar={setMesInicio} />
      </div>
      {!mau && <p className="text-sm text-tinta2">Dá {eur(ordenadoLiquido(n as never))} de ordenado líquido e {eur(cartaoMensal(n as never))} de cartão refeição por mês.</p>}
    </Formulario>
  </Seccao>
}

function SaldosIniciais() {
  const doc = useDoc(), ui = useUi()
  const [f, setF] = useState(() => Object.fromEntries(doc.carteiras.map((c) => [c.id, paraCampo(c.saldoInicial)])) as Record<TipoCarteira, string>)
  // A meta do fundo está em «Rendimento e metas», que só aparece sem rendimentos previstos. Com eles, fica aqui.
  const comMeta = vivos(doc.fontes).length > 0, [meta, setMeta] = useState(paraCampo(doc.config.metaFundo)), vm = lerValor(meta)
  const mau = Object.values(f).some((x) => lerValor(x) === null) || (comMeta && (vm === null || vm < 0))
  return <Seccao titulo={comMeta ? 'Saldos iniciais e meta' : 'Saldos iniciais'}>
    <Formulario texto="Guardar" enviar={async () => {
      if (mau) return
      for (const c of lerDoc()!.carteiras) { const s = lerValor(f[c.id])!; if (s !== c.saldoInicial) await gravar('carteiras', { ...c, saldoInicial: s }) }
      if (comMeta && vm !== doc.config.metaFundo) await gravarConfig({ metaFundo: vm! })
      ui.avisar('Guardado')
    }}>
      <p className="text-tinta2">O que já tinhas em cada carteira antes de começares a registar aqui.</p>
      <div className="grid gap-4 sm:grid-cols-2">{doc.carteiras.filter((c) => carteirasEmUso(doc).includes(c.id)).map((c) => <CampoEuros key={c.id} rotulo={NOMES_CARTEIRA[c.id]} valor={f[c.id]} mudar={(x) => setF({ ...f, [c.id]: x })} erro={lerValor(f[c.id]) === null ? 'Escreve um valor, por exemplo 0.' : null} />)}
        {comMeta && <CampoEuros rotulo="Meta do fundo de emergência" valor={meta} mudar={setMeta} erro={vm === null || vm < 0 ? 'Escreve um valor, ou 0 para não ter meta.' : null} />}</div>
    </Formulario>
  </Seccao>
}

function descarregar(nome: string, conteudo: string, tipo: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo })); a.download = nome; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
/** Ponto e vírgula e BOM, para abrir bem no Excel português. As fórmulas ficam desativadas. */
const csv = (l: (string | number)[][]) => '\ufeff' + l.map((r) => r.map((x) => { const s = typeof x === 'number' ? paraCampo(x) : x.replace(/^[=+\-@]/, "'$&"); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }).join(';')).join('\r\n')

function Copias() {
  const doc = useDoc(), ui = useUi()
  return <Seccao titulo="Cópias e exportação"><div className="grid gap-3 sm:grid-cols-2">
    <Botao tom="secundario" onClick={() => descarregar(`folga-copia-${hoje()}.json`, JSON.stringify(doc, null, 2), 'application/json')}><Download className="size-4" />Exportar cópia de segurança</Botao>
    <BotaoImportar antes={() => ui.confirmar({ titulo: 'Substituir os dados atuais?', texto: 'O ficheiro que escolheres substitui tudo o que está na app, em todos os aparelhos ligados à tua conta.', botao: 'Escolher ficheiro', perigo: true })}>Importar cópia de segurança</BotaoImportar>
    <Botao tom="secundario" onClick={() => descarregar(`folga-despesas-${hoje()}.csv`, csv([['Data', 'Valor', 'Categoria', 'Descrição', 'Carteira'], ...vivos(doc.despesas).sort((a, b) => a.data.localeCompare(b.data)).map((d) => [dataPT(d.data), d.valor, CATEGORIAS[d.categoria], d.descricao, NOMES_CARTEIRA[d.carteiraOrigem]])]), 'text/csv')}><Download className="size-4" />Exportar despesas (CSV)</Botao>
    <Botao tom="secundario" onClick={() => descarregar(`folga-entradas-${hoje()}.csv`, csv([['Data', 'Valor líquido', 'Tipo', 'Projeto', 'Descrição'],
      ...[...vivos(doc.entradas).filter((e) => !e.previsto).map((e) => [e.data, e.valorLiquido, NOME_TIPO[e.tipo], e.projeto ? NOME_PROJETO[e.projeto] : '', e.descricao] as const), ...vivos(doc.comissoes).map((c) => [c.data, c.valorLiquidoRecebido, 'Comissão', '', c.anulacao ? `Anulados ${eur(c.anulacao.valor)}` : ''] as const)].sort((a, b) => a[0].localeCompare(b[0])).map(([d, ...r]) => [dataPT(d), ...r])]), 'text/csv')}><Download className="size-4" />Exportar entradas (CSV)</Botao>
  </div></Seccao>
}

const NOMES_MODULO: [keyof Modulos, string, string][] = [
  ['carteiras', 'Carteiras', 'Fundo de emergência, investimento, lazer e reserva de IRS, com saldos próprios.'],
  ['divisao', 'Dividir a folga', 'Repartir o que sobra do mês por percentagens.'],
  ['comissoes', 'Comissões', 'Registar comissões e dividi-las pelas regras.'],
  ['cartaoRefeicao', 'Cartão refeição', 'O subsídio de refeição fica numa carteira própria.'],
]
function Perfil() {
  const doc = useDoc(), ui = useUi(), p = doc.perfil
  const [nome, setNome] = useState(p.nome)
  return <Seccao titulo="Perfil e partes da app">
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3"><div className="min-w-48 flex-1"><CampoTexto rotulo="Nome" valor={nome} mudar={setNome} autoComplete="given-name" /></div>
        <Botao tom="secundario" onClick={() => { gravarPerfil({ nome: nome.trim() }); ui.avisar('Nome guardado') }}>Guardar nome</Botao></div>
      <p className="text-tinta2">Modelo: {MODELOS[p.modelo].nome}. Liga só o que usas; os dados não se perdem ao desligar.</p>
      <div className="grid gap-1 sm:grid-cols-2">{NOMES_MODULO.map(([k, t, n]) => <Caixa key={k} valor={p.modulos[k]} mudar={(v) => gravarPerfil({ modulos: { ...p.modulos, [k]: v } })} rotulo={<><span className="font-semibold">{t}</span><span className="block text-sm text-tinta2">{n}</span></>} />)}</div>
      {p.modelo !== 'avancado' && <Botao tom="texto" onClick={async () => { if (await ui.confirmar({ titulo: 'Refazer a configuração inicial?', texto: 'Volta às seis perguntas, com as respostas que já deste preenchidas. Os gastos e o dinheiro registado não mudam.', botao: 'Refazer' })) gravarPerfil({ configurado: false, passo: 1 }) }}>Refazer a configuração inicial</Botao>}
    </div>
  </Seccao>
}

const TIPOS_FONTE: [TipoFonte, string][] = [['ordenado', 'Ordenado'], ['pensao', 'Pensão'], ['recibos_verdes', 'Recibos verdes'], ['subsidio_ferias', 'Subsídio de férias'], ['subsidio_natal', 'Subsídio de Natal'], ['subsidio_refeicao', 'Subsídio de refeição'], ['outro', 'Outro rendimento']]
const MESES_ANO: [string, string][] = [['0', 'Todos os meses'], ...['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'].map((m, i) => [String(i + 1), `Só em ${m}`] as [string, string])]
function FormFonte({ fechar, editar }: { fechar: () => void; editar?: Fonte }) {
  const ui = useUi()
  const [tipo, setTipo] = useState<TipoFonte>(editar?.tipo ?? 'ordenado'), [valor, setValor] = useState(editar ? paraCampo(editar.valor) : ''), [dia, setDia] = useState(editar?.dia ? String(editar.dia) : '')
  const [mes, setMes] = useState(String(editar?.meses[0] ?? 0)), [duo, setDuo] = useState(!!editar?.duodecimos), [tentou, setTentou] = useState(false)
  const v = lerValor(valor), d = Number(dia), sub = tipo === 'subsidio_ferias' || tipo === 'subsidio_natal'
  return <Formulario texto={editar ? 'Guardar' : 'Adicionar'} enviar={() => {
    setTentou(true)
    if (!v || v <= 0 || (dia && !(d >= 1 && d <= 31))) return
    gravar('fontes', { ...editar, id: editar?.id ?? novoId(), tipo, nome: TIPOS_FONTE.find(([k]) => k === tipo)![1], valor: v, dia: dia ? d : null, meses: mes === '0' ? [] : [Number(mes)], duodecimos: (sub && duo) || undefined, pagaMesSeguinte: !!dia && d > 10 && !sub })
    ui.avisar('Rendimento guardado'); fechar()
  }} extra={editar && <Botao tom="secundario" onClick={() => { apagar('fontes', editar.id); fechar() }}><Trash2 className="size-4" />Apagar</Botao>}>
    <Escolha rotulo="Tipo" valor={tipo} mudar={setTipo} opcoes={TIPOS_FONTE} />
    <CampoEuros rotulo="Valor líquido" valor={valor} mudar={setValor} erro={tentou && !(v && v > 0) ? 'Escreve um valor maior do que zero.' : null} />
    <div className="grid grid-cols-2 gap-3"><CampoTexto rotulo="Dia em que chega" valor={dia} mudar={setDia} placeholder="1 a 31" erro={tentou && dia && !(d >= 1 && d <= 31) ? 'Escreve um dia entre 1 e 31.' : null} />
      <Escolha rotulo="Quando" valor={mes} mudar={setMes} opcoes={MESES_ANO} /></div>
    {sub && <Caixa rotulo="Recebo em duodécimos, com o ordenado" valor={duo} mudar={setDuo} />}
  </Formulario>
}
function Rendimentos() {
  const doc = useDoc(), ui = useUi(), l = vivos(doc.fontes)
  const nova = () => ui.abrir('Novo rendimento', (f) => <FormFonte fechar={f} />)
  return <Seccao titulo="Rendimentos previstos" acao={<Botao tom="texto" onClick={nova}><Plus className="size-4" />Adicionar</Botao>}>
    {l.length ? <ul className="divide-y divide-linha">{l.map((f) => <li key={f.id} className="flex items-center gap-3 py-2.5">
      <div className="min-w-0 flex-1"><p>{f.nome}</p><p className="text-sm text-tinta2">{[f.dia ? `dia ${f.dia}` : null, f.duodecimos ? 'em duodécimos' : f.meses.length ? MESES_ANO[f.meses[0]][1].toLowerCase() : 'todos os meses'].filter(Boolean).join(', ')}</p></div>
      <strong className="font-semibold">{eur(f.valor)}</strong><BotaoIcone rotulo={`Editar ${f.nome}`} onClick={() => ui.abrir('Editar rendimento', (x) => <FormFonte fechar={x} editar={f} />)}><Pencil className="size-5" /></BotaoIcone></li>)}</ul>
      : <Vazio>Sem rendimentos previstos. Usa o ordenado bruto e o subsídio das definições abaixo.</Vazio>}
  </Seccao>
}

function Lembretes() {
  const doc = useDoc(), [editar, setEditar] = useState(false)
  return <Seccao titulo="Lembretes">
    {editar ? <FormLembrete depois={() => setEditar(false)} /> : <div className="flex flex-wrap items-center justify-between gap-3"><p>{resumoLembrete(doc.perfil.lembrete)}.</p><Botao tom="secundario" onClick={() => setEditar(true)}>Mudar</Botao></div>}
    <div className="mt-4 max-w-md"><LigarNotificacoes /></div>
  </Seccao>
}

function Privacidade() {
  const n = useNuvem(), ui = useUi()
  return <Seccao titulo="Privacidade">
    <p className="mb-3 text-tinta2">Os dados ficam neste aparelho e, com conta, num servidor Supabase na União Europeia (Irlanda). Só os vê quem autorizares em Família. A cópia de segurança, mais acima, exporta tudo. <a className="text-acao underline" href={`${import.meta.env.BASE_URL}privacidade.html`} target="_blank" rel="noreferrer">Ler a política de privacidade</a>.</p>
    <Botao tom="perigo" onClick={async () => {
      if (!(await ui.confirmar({ titulo: n.email ? 'Apagar a conta e todos os dados?' : 'Apagar os dados deste aparelho?', texto: n.email ? 'A conta, os dados na nuvem e as autorizações de família são apagados para sempre. Exporta uma cópia antes, se a quiseres guardar.' : 'Tudo o que está neste aparelho é apagado. Exporta uma cópia antes, se a quiseres guardar.', botao: 'Apagar tudo', perigo: true }))) return
      try { if (n.email) await apagarConta(); await limparAparelho() } catch (e) { ui.avisar((e as Error).message) }
    }}><Trash2 className="size-4" />{n.email ? 'Apagar a conta' : 'Apagar os dados'}</Botao>
  </Seccao>
}

const ESTADOS = { desligada: '', a_sincronizar: 'A sincronizar…', sincronizada: 'Tudo sincronizado.', offline: 'Sem internet. As alterações seguem quando houver rede.', erro: 'Não foi possível sincronizar.' }
export default function Definicoes({ mudarPin }: { mudarPin: () => void }) {
  const n = useNuvem(), ui = useUi(), doc = useDoc(), alheia = useContaAlheia()
  return <Pagina titulo="Definições">
    {nuvemConfigurada && <Seccao titulo="Conta e sincronização">{n.email ? <div className="space-y-3"><p>Entraste como {n.email}. {ESTADOS[n.estado]} {n.ultima && `Última vez às ${new Date(n.ultima).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}.`}</p>{n.erro && <p className="text-sai">{n.erro}</p>}
      <div className="flex flex-wrap gap-3"><Botao tom="secundario" onClick={() => void sincronizar()}><RefreshCw className="size-4" />Sincronizar agora</Botao><Botao tom="secundario" onClick={async () => { if (await ui.confirmar({ titulo: 'Sair da conta?', texto: 'Os dados ficam neste aparelho, mas deixam de sincronizar. Se depois entrar outra conta aqui, estes dados saem do aparelho e ficam só guardados na nuvem desta conta.', botao: 'Sair' })) void sair() }}>Sair da conta</Botao></div></div>
      : <div className="max-w-md space-y-4"><p className="text-tinta2">Entra na conta para teres os mesmos dados no telemóvel e no computador.</p><BotaoGoogle /><details><summary className="min-h-11 py-2 font-semibold text-acao">Entrar com código por e-mail</summary><div className="pt-3"><EntrarComCodigo /></div></details><Conta /></div>}</Seccao>}
    <Seccao titulo="Aspeto da app"><div className="max-w-md"><AspetoApp /></div></Seccao>
    {!alheia && <Seccao titulo="Família" acao={<Users className="size-5 text-tinta2" aria-hidden />}><div className="flex flex-wrap items-center justify-between gap-3"><p className="text-tinta2">Convida alguém, pede ajuda ou vê quem pode ver a tua conta.</p><Botao tom="secundario" onClick={() => ir('familia')}>Abrir Família</Botao></div></Seccao>}
    <Perfil /><Lembretes />
    {(doc.perfil.modelo !== 'avancado' || vivos(doc.fontes).length > 0) && <Rendimentos />}
    {!vivos(doc.fontes).length && <Rendimento />}
    {doc.perfil.modulos.divisao && <Regras />}
    {doc.perfil.modulos.carteiras && <SaldosIniciais />}
    {!alheia && <SeccaoJuros />}
    <Copias />
    {alheia ? <Aviso>Estás na conta de {alheia.nome}. A conta e o PIN só se mudam no telemóvel dessa pessoa.</Aviso> : <Privacidade />}
    <Seccao titulo="PIN"><p className="mb-3 text-tinta2">O PIN só vale neste aparelho e é pedido quando abres a app ou voltas passado um minuto.</p><Botao tom="secundario" onClick={mudarPin}>Mudar PIN</Botao></Seccao>
  </Pagina>
}
