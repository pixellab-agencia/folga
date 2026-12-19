import { useState } from 'react'
import { Download, RefreshCw } from 'lucide-react'
import { gravar, gravarConfig, gravarRegras, lerDoc, useDoc } from '../lib/armazem'
import { cartaoMensal, ordenadoLiquido, validarPercentagens } from '../lib/calculo'
import { CATEGORIAS, vivos } from '../lib/estado'
import { dataPT, eur, hoje, lerValor, paraCampo } from '../lib/formato'
import { nuvemConfigurada, sair, sincronizar, useNuvem } from '../lib/nuvem'
import { NOMES_CARTEIRA, REGRAS_PADRAO } from '../lib/padroes'
import { DESTINOS, type Destino, type Divisao, type TipoCarteira } from '../lib/tipos'
import { Botao, CampoEuros, CampoTexto, COR, Formulario, NOME_DESTINO, Pagina, Seccao, useUi } from '../ui/base'
import { NOME_PROJETO, NOME_TIPO } from '../ui/formularios'
import { BotaoImportar, Conta } from './Acesso'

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
  const mau = Object.values(f).some((x) => lerValor(x) === null)
  return <Seccao titulo="Saldos iniciais">
    <Formulario texto="Guardar saldos" enviar={async () => { if (mau) return; for (const c of lerDoc()!.carteiras) { const s = lerValor(f[c.id])!; if (s !== c.saldoInicial) await gravar('carteiras', { ...c, saldoInicial: s }) } ui.avisar('Saldos guardados') }}>
      <p className="text-tinta2">O que já tinhas em cada carteira antes de começares a registar aqui.</p>
      <div className="grid gap-4 sm:grid-cols-2">{doc.carteiras.map((c) => <CampoEuros key={c.id} rotulo={NOMES_CARTEIRA[c.id]} valor={f[c.id]} mudar={(x) => setF({ ...f, [c.id]: x })} erro={lerValor(f[c.id]) === null ? 'Escreve um valor, por exemplo 0.' : null} />)}</div>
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

const ESTADOS = { desligada: '', a_sincronizar: 'A sincronizar…', sincronizada: 'Tudo sincronizado.', offline: 'Sem internet. As alterações seguem quando houver rede.', erro: 'Não foi possível sincronizar.' }
export default function Definicoes({ mudarPin }: { mudarPin: () => void }) {
  const n = useNuvem(), ui = useUi()
  return <Pagina titulo="Definições">
    {nuvemConfigurada && <Seccao titulo="Conta e sincronização">{n.email ? <div className="space-y-3"><p>Entraste como {n.email}. {ESTADOS[n.estado]} {n.ultima && `Última vez às ${new Date(n.ultima).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}.`}</p>{n.erro && <p className="text-sai">{n.erro}</p>}
      <div className="flex flex-wrap gap-3"><Botao tom="secundario" onClick={() => void sincronizar()}><RefreshCw className="size-4" />Sincronizar agora</Botao><Botao tom="secundario" onClick={async () => { if (await ui.confirmar({ titulo: 'Sair da conta?', texto: 'Os dados ficam neste aparelho, mas deixam de sincronizar.', botao: 'Sair' })) void sair() }}>Sair da conta</Botao></div></div>
      : <div className="max-w-md"><p className="mb-4 text-tinta2">Entra na conta para teres os mesmos dados no telemóvel e no computador.</p><Conta /></div>}</Seccao>}
    <Rendimento /><Regras /><SaldosIniciais /><Copias />
    <Seccao titulo="PIN"><p className="mb-3 text-tinta2">O PIN só vale neste aparelho e é pedido quando abres a app ou voltas passado um minuto.</p><Botao tom="secundario" onClick={mudarPin}>Mudar PIN</Botao></Seccao>
  </Pagina>
}
