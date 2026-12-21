import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { apagar, gravar, lerDoc, novoId, useDoc } from '../lib/armazem'
import { calcularFase, divisaoCerta, somaDivisao } from '../lib/calculo'
import { atrasoAtual, carteirasEmUso, CATEGORIAS, disponiveisParaAmortizar, dividasAtivas, dividaTotal, mesCorrente, rendimentoPrevisto, resumoMes, saldoDivida, saldosCarteiras, vivos } from '../lib/estado'
import { arred, eur, hoje, lerValor, maiuscula, mesDe, nomeMes, paraCampo, somaMeses } from '../lib/formato'
import { ENTRADAS_BASE, type Categoria, type Comissao, type Despesa, type Divida, type Documento, type Entrada, type Frequencia, type Regular, type TipoCarteira, type TipoEntrada } from '../lib/tipos'
import { NOMES_CARTEIRA } from '../lib/padroes'
import { Aviso, Botao, Caixa, CampoEuros, CampoTexto, Escolha, Formulario, Segmentos, useUi } from './base'
import { EditorDivisao, useDivisao } from './divisao'
import { DividirExtra, ParaOndeVai } from './destino'
import { apagarRecebido, desfazerFechosSemRendimento, jaRegistado, mesQuePaga, NOME_ENTRADA, nomeRendimento, tipoBase } from '../lib/acoes'

const CARTEIRAS = Object.entries(NOMES_CARTEIRA) as [TipoCarteira, string][]
export const CATS = (Object.entries(CATEGORIAS) as [Categoria, string][]).filter(([k]) => k !== 'dividas')
const valorPositivo = (t: string) => { const v = lerValor(t); return v !== null && v > 0 ? v : null }
const ERRO_VALOR = 'Escreve um valor maior do que zero, por exemplo 12,50.'
const mesesPerto = (m: string): [string, string][] => Array.from({ length: 5 }, (_, i) => somaMeses(m, i - 2)).map((x) => [x, maiuscula(nomeMes(x))])

export function BotaoApagar({ nome, aoConfirmar, texto }: { nome: string; aoConfirmar: () => void; texto?: string }) {
  const ui = useUi()
  return <Botao tom="secundario" onClick={async () => {
    if (await ui.confirmar({ titulo: `Apagar ${nome}?`, texto: texto ?? 'Os saldos voltam a ser calculados sem este registo.', botao: 'Apagar', perigo: true })) { aoConfirmar(); ui.avisar('Apagado') }
  }}><Trash2 className="size-4" />Apagar</Botao>
}

export function FormDespesa({ fechar, editar }: { fechar: () => void; editar?: Despesa }) {
  const doc = useDoc(), ui = useUi()
  const saldos = saldosCarteiras(doc), usa = carteirasEmUso(doc, editar ? [editar.carteiraOrigem] : [])
  const origens = CARTEIRAS.filter(([k]) => usa.includes(k))
  const [valor, setValor] = useState(editar ? paraCampo(editar.valor) : '')
  const [cat, setCat] = useState<Categoria>(editar?.categoria ?? 'alimentacao')
  const [cart, setCart] = useState<TipoCarteira>(editar?.carteiraOrigem ?? (usa.includes('cartao_refeicao') && saldos.cartao_refeicao > 0 ? 'cartao_refeicao' : 'principal'))
  const [data, setData] = useState(editar?.data ?? hoje())
  const [desc, setDesc] = useState(editar?.descricao ?? '')
  const [tentou, setTentou] = useState(false)
  const v = valorPositivo(valor)
  const erroCart = cart === 'cartao_refeicao' && cat !== 'alimentacao' ? 'O cartão refeição só pode pagar alimentação.' : null
  const disponivel = saldos[cart] + (editar && editar.carteiraOrigem === cart ? editar.valor : 0)
  const mudarCategoria = (c: Categoria) => {
    setCat(c)
    if (c === 'alimentacao') { if (usa.includes('cartao_refeicao') && saldos.cartao_refeicao > 0) setCart('cartao_refeicao') }
    else if (c === 'lazer' && usa.includes('lazer') && saldos.lazer > 0) setCart('lazer')
    else if (cart === 'cartao_refeicao' || cart === 'lazer') setCart('principal')
  }
  return <Formulario texto={editar ? 'Guardar despesa' : 'Registar despesa'} enviar={() => {
    setTentou(true)
    if (v === null || erroCart || !data) return
    gravar('despesas', { ...editar, id: editar?.id ?? novoId(), valor: v, categoria: cat, carteiraOrigem: cart, data, descricao: desc.trim() })
    ui.avisar(editar ? 'Despesa guardada' : 'Despesa registada'); fechar()
  }} extra={editar && <BotaoApagar nome="a despesa" aoConfirmar={() => { apagar('despesas', editar.id); fechar() }} />}>
    <CampoEuros rotulo="Valor" valor={valor} mudar={setValor} autoFocus erro={tentou && v === null ? ERRO_VALOR : null} />
    {editar?.categoria !== 'dividas' && <Escolha rotulo="Categoria" valor={cat} opcoes={CATS} mudar={mudarCategoria} />}
    {origens.length > 1 && <Escolha rotulo="Pago com" valor={cart} mudar={setCart} opcoes={origens} erro={erroCart}
      ajuda={v !== null && v > disponivel ? `Atenção: só tens ${eur(disponivel)} registados aqui.` : `Disponível: ${eur(disponivel)}`} />}
    <CampoTexto rotulo="Data" tipo="date" valor={data} mudar={setData} erro={tentou && !data ? 'Escolhe a data.' : null} />
    <CampoTexto rotulo="Descrição (opcional)" valor={desc} mudar={setDesc} autoComplete="off" />
  </Formulario>
}

export const NOME_TIPO = NOME_ENTRADA
/** Tipos de entrada que fazem sentido para esta pessoa: o rendimento principal dela, o cartão se o usa, e os extras. */
const tiposEntrada = (doc: Documento, atual?: TipoEntrada): [TipoEntrada, string][] => {
  const m = doc.perfil.modulos
  const l: TipoEntrada[] = [tipoBase(doc), 'subsidio_refeicao', 'subsidio_ferias', 'subsidio_natal', 'horas_extra', 'premio', 'comissao', 'extra', 'juros', 'outro']
  return l.filter((t) => t === atual || ((t !== 'subsidio_refeicao' || m.cartaoRefeicao) && (t !== 'comissao' || !m.comissoes) && (t !== 'juros' || !!atual)))
    .filter((t, i, a) => a.indexOf(t) === i).map((t) => [t, NOME_ENTRADA[t]])
}
const PROJETOS: [string, string][] = [['limpeza', 'Limpeza'], ['glovo', 'Sobremesas na Glovo'], ['outro', 'Outro']]
export const NOME_PROJETO = Object.fromEntries(PROJETOS) as Record<string, string>

export function FormEntrada({ fechar, editar, tipoInicial = 'extra' }: { fechar: () => void; editar?: Entrada; tipoInicial?: TipoEntrada }) {
  const ui = useUi(), doc = useDoc()
  const destinos = CARTEIRAS.filter(([k]) => k !== 'cartao_refeicao' && carteirasEmUso(doc, editar ? [editar.carteiraDestino] : []).includes(k))
  const [tipo, setTipo] = useState<TipoEntrada>(editar?.tipo ?? tipoInicial)
  const [valor, setValor] = useState(editar ? paraCampo(editar.valorLiquido) : '')
  const [bruto, setBruto] = useState(editar?.valorBruto ? paraCampo(editar.valorBruto) : '')
  const [data, setData] = useState(editar?.data ?? hoje())
  const [mes, setMes] = useState(editar?.mesOrcamento ?? mesQuePaga(tipo, data))
  const [cart, setCart] = useState<TipoCarteira>(editar && editar.carteiraDestino !== 'cartao_refeicao' ? editar.carteiraDestino : 'principal')
  const [projeto, setProjeto] = useState(editar?.projeto ?? 'limpeza')
  // Os projetos são os da Folga original; só aparecem no modelo avançado.
  const comProjeto = doc.perfil.modelo === 'avancado' || !!editar?.projeto
  const [desc, setDesc] = useState(editar?.descricao ?? '')
  const [previsto, setPrevisto] = useState(editar?.previsto ?? false)
  const [tentou, setTentou] = useState(false)
  const v = valorPositivo(valor)
  return <Formulario texto={editar ? 'Guardar entrada' : 'Registar entrada'} enviar={async () => {
    setTentou(true)
    if (v === null || !data) return
    const repetido = !editar && !previsto && (ENTRADAS_BASE.includes(tipo) || tipo === 'subsidio_refeicao') ? jaRegistado(doc, tipo, mes) : undefined
    if (repetido && !(await ui.confirmar({ titulo: `Já registaste ${NOME_ENTRADA[tipo].toLowerCase()} para ${nomeMes(mes, false)}`, texto: `Registaste ${eur(repetido.valorLiquido)} no dia ${Number(repetido.data.slice(8, 10))}. Se é o mesmo dinheiro, cancela e edita esse registo em Entradas. Se é outro, regista também.`, botao: 'Registar outro' }))) return
    // Mantém o que este formulário não mostra (por exemplo, o que a pessoa escolheu fazer com um extra).
    const id = editar?.id ?? novoId(), destino: TipoCarteira = tipo === 'subsidio_refeicao' ? 'cartao_refeicao' : cart
    await gravar('entradas', {
      ...editar, id, tipo, data, valorLiquido: v, valorBruto: valorPositivo(bruto) ?? undefined, mesOrcamento: mes,
      carteiraDestino: destino, projeto: tipo === 'extra' && comProjeto ? projeto : undefined,
      descricao: desc.trim(), previsto: previsto || undefined,
    })
    // Se o ordenado mudou de mês ou passou a previsão, a divisão da folga que ele pagava deixa de valer.
    if (editar && ENTRADAS_BASE.includes(editar.tipo)) await desfazerFechosSemRendimento([editar.mesOrcamento])
    ui.avisar(editar ? 'Entrada guardada' : 'Entrada registada'); fechar()
    // Logo a seguir, para onde vai o dinheiro: o do mês paga as contas; um extra divide-se como uma comissão.
    if (editar || previsto) return
    if (ENTRADAS_BASE.includes(tipo) || tipo === 'subsidio_refeicao') ui.abrir(`Para onde vai o dinheiro de ${nomeMes(mes, false)}`, (f) => <ParaOndeVai mes={mes} fechar={f} />)
    else if (destino === 'principal' && tipo !== 'juros') ui.abrir(`Para onde vão os ${eur(v)}`, (f) => <DividirExtra entradaId={id} fechar={f} />)
  }} extra={editar && <BotaoApagar nome="a entrada" aoConfirmar={() => { void apagarRecebido(editar.id); fechar() }} />}>
    <Escolha rotulo="Tipo" valor={tipo} opcoes={tiposEntrada(doc, editar?.tipo)} mudar={(t) => { setTipo(t); if (data) setMes(mesQuePaga(t, data)) }} />
    <CampoEuros rotulo="Valor líquido" valor={valor} mudar={setValor} autoFocus erro={tentou && v === null ? ERRO_VALOR : null} />
    {tipo === 'ordenado' && <CampoEuros rotulo="Valor bruto (opcional)" valor={bruto} mudar={setBruto} />}
    {tipo === 'extra' && comProjeto && <Escolha rotulo="Projeto" valor={projeto} mudar={setProjeto} opcoes={PROJETOS} />}
    <CampoTexto rotulo="Data" tipo="date" valor={data} mudar={(d) => { setData(d); if (d) setMes(mesQuePaga(tipo, d)) }} erro={tentou && !data ? 'Escolhe a data.' : null} />
    <Escolha rotulo="Mês que este dinheiro paga" valor={mes} mudar={setMes} opcoes={mesesPerto(mes)} />
    {tipo === 'subsidio_refeicao' ? <p className="text-sm text-tinta2">Entra no cartão refeição, que só paga alimentação.</p>
      : destinos.length > 1 && <Escolha rotulo="Entra em" valor={cart} mudar={setCart} opcoes={destinos} />}
    <CampoTexto rotulo="Descrição (opcional)" valor={desc} mudar={setDesc} autoComplete="off" />
    <Caixa rotulo="Ainda não recebi (só previsão)" valor={previsto} mudar={setPrevisto} />
  </Formulario>
}

/** Ordenado (ou pensão) e cartão refeição de uma vez, e a seguir para onde vai o dinheiro. Os valores propostos são os previstos. */
export function FormOrdenado({ fechar, mes }: { fechar: () => void; mes: string }) {
  const doc = useDoc(), ui = useUi(), tipo = tipoBase(doc), prev = rendimentoPrevisto(doc, mes), comCartao = doc.perfil.modulos.cartaoRefeicao
  const anterior = (t: TipoEntrada) => vivos(doc.entradas).find((e) => e.mesOrcamento === mes && e.tipo === t)
  const [o0] = useState(() => anterior(tipo)), [s0] = useState(() => anterior('subsidio_refeicao'))
  const [ord, setOrd] = useState(paraCampo(o0?.valorLiquido ?? prev.base))
  const [sub, setSub] = useState(paraCampo(s0?.valorLiquido ?? prev.cartao))
  const [data, setData] = useState(hoje())
  const [tentou, setTentou] = useState(false)
  const vo = valorPositivo(ord), vs = comCartao ? lerValor(sub) : 0
  const nomeTipo = NOME_ENTRADA[tipo].toLowerCase()
  return <Formulario texto={`Registar ${nomeTipo}`} enviar={async () => {
    setTentou(true)
    if (vo === null || vs === null || vs < 0 || !data) return
    await gravar('entradas', { ...o0, id: o0?.id ?? novoId(), tipo, data, valorLiquido: vo, carteiraDestino: 'principal', mesOrcamento: mes, descricao: nomeRendimento(tipo, mes), previsto: undefined })
    // Sem cartão refeição (ou a zero e sem registo anterior), não se grava uma entrada vazia.
    if (comCartao && (vs! > 0 || s0)) await gravar('entradas', { ...s0, id: s0?.id ?? novoId(), tipo: 'subsidio_refeicao', data, valorLiquido: vs!, carteiraDestino: 'cartao_refeicao', mesOrcamento: mes, descricao: `Cartão refeição para ${nomeMes(mes)}`, previsto: undefined })
    ui.avisar(`${NOME_ENTRADA[tipo]} registado`); fechar()
    ui.abrir(`Para onde vai ${tipo === 'pensao' ? 'a pensão' : 'o ordenado'} de ${nomeMes(mes, false)}`, (f) => <ParaOndeVai mes={mes} fechar={f} />)
  }}>
    <p className="text-tinta2">Este dinheiro paga {nomeMes(mes)}.</p>
    <CampoEuros rotulo={tipo === 'pensao' ? 'Pensão líquida recebida' : `${NOME_ENTRADA[tipo]} líquido recebido`} valor={ord} mudar={setOrd} autoFocus erro={tentou && vo === null ? ERRO_VALOR : null}
      ajuda={o0 ? `Já tinhas registado ${eur(o0.valorLiquido)} para ${nomeMes(mes, false)}: ao guardar, corriges esse valor.` : 'Proposta: o valor previsto nas Definições. Confirma com o que entrou na conta.'} />
    {comCartao && <CampoEuros rotulo="Cartão refeição carregado" valor={sub} mudar={setSub} erro={tentou && (vs === null || vs < 0) ? 'Escreve um valor, ou 0 se não recebeste.' : null} ajuda={s0 ? undefined : 'Proposta: o valor previsto. Confirma no cartão.'} />}
    <CampoTexto rotulo="Data" tipo="date" valor={data} mudar={setData} erro={tentou && !data ? 'Escolhe a data.' : null} />
  </Formulario>
}

/** De onde vem a folga, linha a linha. */
export function Conta({ r, base = 'planeadas', total = 'Folga' }: { r: ReturnType<typeof resumoMes>; base?: 'planeadas' | 'reais'; total?: string }) {
  const cartao = base === 'reais' ? r.cartaoNaFolgaReal : r.cartaoNaFolga
  const linhas: [string, string][] = [
    ['Rendimento líquido', eur(r.ordenado)], ...(cartao ? [['Cartão refeição (para comida)', `+ ${eur(cartao)}`] as [string, string]] : []),
    ...(base === 'reais' ? [['Despesas já feitas', `− ${eur(r.reais)}`], ['Contas que ainda faltam pagar', `− ${eur(r.porPagarContas)}`]] as [string, string][] : [['Despesas previstas', `− ${eur(r.planeadas)}`] as [string, string]]),
    ['Prestações das dívidas', `− ${eur(r.prestacoes)}`],
  ]
  const fica = arred(r.cartao - cartao)
  return <div><dl>
    {linhas.map(([n, v]) => <div key={n} className="flex justify-between gap-4 py-1"><dt className="text-tinta2">{n}</dt><dd className="whitespace-nowrap">{v}</dd></div>)}
    <div className="mt-1 flex justify-between gap-4 border-t border-linha pt-2 font-bold"><dt>{total}</dt><dd className="whitespace-nowrap">{eur(base === 'reais' ? r.folgaReal : r.folga)}</dd></div>
  </dl>
    {fica > 0.005 && <p className="mt-2 text-sm text-tinta2">Os outros {eur(fica)} do cartão refeição ficam no cartão: só servem para comida, por isso não se dividem.</p>}
  </div>
}

export function DividirFolga({ fechar, mes }: { fechar: () => void; mes: string }) {
  const doc = useDoc(), ui = useUi()
  const r = resumoMes(doc, mes)
  const [base, setBase] = useState<'planeadas' | 'reais'>(mes < mesDe(hoje()) ? 'reais' : 'planeadas')
  const folga = base === 'reais' ? r.folgaReal : r.folga
  const e = useDivisao(Math.max(0, folga), doc.regras.folga, calcularFase(dividaTotal(doc)), disponiveisParaAmortizar(doc, mes))
  const principal = saldosCarteiras(doc).principal
  return <div className="space-y-4">
    <Segmentos rotulo="Despesas a usar" valor={base} mudar={setBase} opcoes={[['planeadas', 'Pelo previsto'], ['reais', 'Pelo que já gastaste']]} />
    <Conta r={r} base={base} />
    {folga <= 0 ? <Aviso>Este mês não há folga para dividir.</Aviso> : <>
      <EditorDivisao doc={doc} e={e} tabela={doc.regras.folga} nomeRegra="Regras da folga" />
      {folga > principal + 0.005 && <Aviso>A conta principal só tem {eur(principal)} registados. Confirma se falta registar dinheiro que já recebeste.</Aviso>}
      <Botao grande className="w-full" disabled={!!e.erro || !divisaoCerta(folga, e.divisao)} onClick={() => {
        gravar('fechos', { id: `folga-${mes}`, mes, data: hoje(), folga: arred(somaDivisao(e.divisao)), fase: e.fase, divisao: e.divisao, aplicacoes: e.aplicacoes, base })
        ui.avisar('Folga dividida'); fechar()
      }}>Confirmar divisão</Botao>
    </>}
  </div>
}

export function FormTransferencia({ fechar, de: de0 = 'principal', para: para0, valor: v0, mesCoberto }: { fechar: () => void; de?: TipoCarteira; para?: TipoCarteira; valor?: number; mesCoberto?: string }) {
  const doc = useDoc(), ui = useUi(), s = saldosCarteiras(doc)
  const [de, setDe] = useState(de0), [para, setPara] = useState<TipoCarteira>(para0 ?? (mesCoberto ? 'principal' : 'fundo_emergencia')), [valor, setValor] = useState(v0 ? paraCampo(v0) : ''), [tentou, setTentou] = useState(false)
  const v = valorPositivo(valor)
  const erro = v === null ? ERRO_VALOR : v > s[de] + 0.005 ? `Só tens ${eur(s[de])} em ${NOMES_CARTEIRA[de]}.` : null
  const semCartao = CARTEIRAS.filter(([k]) => k !== 'cartao_refeicao')
  return <Formulario texto="Transferir" enviar={() => {
    setTentou(true)
    if (erro || de === para) return
    gravar('transferencias', { id: novoId(), data: hoje(), de, para, valor: v!, nota: mesCoberto ? `Cobrir ${nomeMes(mesCoberto)}` : '', mesCoberto })
    ui.avisar('Transferência registada'); fechar()
  }}>
    <Escolha rotulo="De" valor={de} mudar={setDe} opcoes={semCartao.filter(([k]) => !mesCoberto || k !== 'principal').map(([k, n]) => [k, `${n} (${eur(s[k])})`])} />
    {!mesCoberto && <Escolha rotulo="Para" valor={para} mudar={setPara} opcoes={semCartao} erro={tentou && de === para ? 'Escolhe duas carteiras diferentes.' : null} />}
    <CampoEuros rotulo="Valor" valor={valor} mudar={setValor} autoFocus erro={tentou ? erro : null} />
  </Formulario>
}

export function DetalheComissao({ c, fechar }: { c: Comissao; fechar: () => void }) {
  const doc = useDoc(), ui = useUi(), s = saldosCarteiras(doc)
  const [valor, setValor] = useState(paraCampo(c.valorLiquidoRecebido)), [outra, setOutra] = useState<TipoCarteira>('fundo_emergencia')
  const [tentou, setTentou] = useState(false), [anular, setAnular] = useState(false)
  const v = valorPositivo(valor)
  const reserva = Math.min(v ?? 0, Math.max(0, s.reserva_irs)), falta = arred((v ?? 0) - reserva)
  const erro = v === null ? ERRO_VALOR : v > c.valorLiquidoRecebido ? `A comissão foi de ${eur(c.valorLiquidoRecebido)}.` : null
  const botaoApagar = <BotaoApagar nome="a comissão" texto="A divisão é desfeita: as dívidas e as carteiras voltam ao que eram." aoConfirmar={() => { apagar('comissoes', c.id); fechar() }} />
  if (c.anulacao) return <div className="space-y-4">
    <p>Anulados {eur(c.anulacao.valor)}, cobertos por {c.anulacao.origens.map((o) => `${NOMES_CARTEIRA[o.carteira]} (${eur(o.valor)})`).join(' e ')}.</p>
    <div className="flex flex-wrap gap-3"><Botao tom="secundario" onClick={() => { gravar('comissoes', { ...c, anulacao: undefined }); ui.avisar('Anulação retirada'); fechar() }}>Retirar anulação</Botao>{botaoApagar}</div>
  </div>
  if (!anular) return <div className="space-y-4">
    <p>Recebeste {eur(c.valorLiquidoRecebido)}. Se o cliente cancelou, regista a anulação. Se foi um engano ao registar, apaga.</p>
    <div className="flex flex-wrap gap-3"><Botao onClick={() => setAnular(true)}>Registar anulação</Botao>{botaoApagar}</div>
  </div>
  return <Formulario texto="Registar anulação" enviar={async () => {
    setTentou(true)
    if (erro) return
    if (!(await ui.confirmar({ titulo: 'Anular esta comissão?', texto: `Saem ${eur(v!)} das tuas carteiras. As dívidas já amortizadas não mudam.`, botao: 'Anular comissão', perigo: true }))) return
    gravar('comissoes', { ...c, anulacao: { data: hoje(), valor: v!, origens: [{ carteira: 'reserva_irs' as const, valor: reserva }, { carteira: outra, valor: falta }].filter((o) => o.valor > 0) } })
    ui.avisar('Anulação registada'); fechar()
  }}>
    <CampoEuros rotulo="Valor anulado" valor={valor} mudar={setValor} erro={tentou ? erro : null} ajuda={`A reserva cobre ${eur(reserva)}.`} />
    {falta > 0 && !erro && <>
      <Aviso>A reserva não chega. Faltam {eur(falta)}.</Aviso>
      <Escolha rotulo="Cobrir o resto com" valor={outra} mudar={setOutra} opcoes={CARTEIRAS.filter(([k]) => k !== 'reserva_irs' && k !== 'cartao_refeicao').map(([k, n]) => [k, `${n} (${eur(s[k])})`])} />
    </>}
  </Formulario>
}

/** null = por definir, undefined = inválido */
const lerDia = (t: string) => { const n = Number(t); return t.trim() === '' ? null : Number.isInteger(n) && n >= 1 && n <= 31 ? n : undefined }
const ERRO_DIA = 'Escreve um dia entre 1 e 31, ou deixa vazio.'

export const FREQUENCIAS: [Frequencia, string][] = [['mensal', 'Mensal'], ['trimestral', 'Trimestral'], ['anual', 'Anual']]
export const AVISO_APAGAR_REGULAR = 'Deixa de contar em todos os meses. Se só acabou agora, edita e escolhe a data em que acaba. As despesas já registadas mantêm-se.'

export function FormRegular({ fechar, editar }: { fechar: () => void; editar?: Regular }) {
  const ui = useUi(), doc = useDoc()
  const [nome, setNome] = useState(editar?.nome ?? ''), [valor, setValor] = useState(editar ? paraCampo(editar.valor) : '')
  const [freq, setFreq] = useState<Frequencia>(editar?.frequencia ?? 'mensal'), [d, setD] = useState(editar?.diaDoMes ? String(editar.diaDoMes) : '')
  const [cat, setCat] = useState<Categoria>(editar?.categoria ?? 'servicos'), [ativo, setAtivo] = useState(editar?.ativo ?? true)
  const [orc, setOrc] = useState(editar?.orcamento ?? false), [ini, setIni] = useState(editar?.dataInicio ?? `${mesCorrente(doc, hoje())}-01`), [fim, setFim] = useState(editar?.dataFim ?? '')
  const [tentou, setTentou] = useState(false)
  const v = valorPositivo(valor), dd = lerDia(d), fimMau = !!fim && fim < ini
  return <Formulario texto={editar ? 'Guardar alterações' : 'Criar pagamento'} enviar={() => {
    setTentou(true)
    if (!nome.trim() || v === null || dd === undefined || !ini || fimMau) return
    gravar('regulares', { ...editar, id: editar?.id ?? novoId(), nome: nome.trim(), valor: v, frequencia: freq, diaDoMes: dd, categoria: cat, ativo, orcamento: orc || undefined, dataInicio: ini, dataFim: fim || undefined })
    ui.avisar(editar ? 'Pagamento guardado' : 'Pagamento criado'); fechar()
  }} extra={editar && <BotaoApagar nome={editar.nome} texto={AVISO_APAGAR_REGULAR} aoConfirmar={() => { apagar('regulares', editar.id); fechar() }} />}>
    <CampoTexto rotulo="Nome" valor={nome} mudar={setNome} autoFocus={!editar} erro={tentou && !nome.trim() ? 'Dá um nome ao pagamento.' : null} />
    <CampoEuros rotulo="Valor" valor={valor} mudar={setValor} erro={tentou && v === null ? ERRO_VALOR : null} />
    <Escolha rotulo="Categoria" valor={cat} mudar={setCat} opcoes={CATS} />
    <Caixa rotulo="É um limite para o mês, não um pagamento único" valor={orc} mudar={setOrc} />
    <div className="grid grid-cols-2 gap-3">
      <Escolha rotulo="Frequência" valor={freq} mudar={setFreq} opcoes={FREQUENCIAS} />
      <CampoTexto rotulo="Dia do mês" valor={d} mudar={setD} placeholder="Por definir" erro={tentou && dd === undefined ? ERRO_DIA : null} />
      <CampoTexto rotulo="Começa em" tipo="date" valor={ini} mudar={setIni} erro={tentou && !ini ? 'Escolhe a data.' : null} ajuda={freq !== 'mensal' && ini ? `Paga-se em ${nomeMes(mesDe(ini), false)} e depois de ${freq === 'anual' ? 12 : 3} em ${freq === 'anual' ? 12 : 3} meses.` : null} />
      <CampoTexto rotulo="Acaba em (opcional)" tipo="date" valor={fim} mudar={setFim} erro={tentou && fimMau ? 'Escolhe uma data depois do início.' : null} />
    </div>
    <Caixa rotulo="Ativo" valor={ativo} mudar={setAtivo} />
  </Formulario>
}

export const AVISO_APAGAR_DIVIDA = 'A dívida e a sua prestação deixam de aparecer. O dinheiro já pago continua descontado das carteiras.'
export async function apagarDivida(id: string) {
  const reg = vivos(lerDoc()!.regulares).find((r) => r.dividaId === id)
  await apagar('dividas', id)
  if (reg) await apagar('regulares', reg.id)
}

export function FormDivida({ fechar, editar }: { fechar: () => void; editar?: Divida }) {
  const doc = useDoc(), ui = useUi()
  const saldoHoje = editar ? saldoDivida(doc, editar) : 0
  const [nome, setNome] = useState(editar?.nome ?? ''), [saldo, setSaldo] = useState(editar ? paraCampo(saldoHoje) : ''), [prest, setPrest] = useState(editar ? paraCampo(editar.prestacaoMensal) : '')
  const [d, setD] = useState(editar?.diaDeDebito ? String(editar.diaDeDebito) : ''), [juros, setJuros] = useState(paraCampo(editar?.taxaJuros ?? 0))
  const [prio, setPrio] = useState(String(editar?.prioridadeAmortizacao ?? dividasAtivas(doc).length + 1)), [atraso, setAtraso] = useState(paraCampo(editar ? atrasoAtual(doc, editar) : 0))
  const [tentou, setTentou] = useState(false)
  const vs = lerValor(saldo), vp = lerValor(prest), vj = lerValor(juros), va = lerValor(atraso), dd = lerDia(d), pr = Number(prio)
  const mau = (x: number | null) => (tentou && (x === null || x < 0) ? 'Escreve zero ou mais.' : null)
  return <Formulario texto={editar ? 'Guardar dívida' : 'Criar dívida'} enviar={async () => {
    setTentou(true)
    if (!nome.trim() || [vs, vp, vj, va].some((x) => x === null || x < 0) || dd === undefined || !(pr > 0)) return
    const id = editar?.id ?? novoId()
    const atrasoPago = editar ? arred(editar.emAtraso - atrasoAtual(doc, editar)) : 0
    await gravar('dividas', { id, nome: nome.trim(), saldoInicial: editar?.saldoInicial ?? vs!, prestacaoMensal: vp!, diaDeDebito: dd, taxaJuros: vj!, prioridadeAmortizacao: pr, emAtraso: arred(va! + atrasoPago), ativa: true })
    if (editar && arred(vs! - saldoHoje) !== 0) await gravar('movimentosDivida', { id: novoId(), dividaId: id, data: hoje(), tipo: 'acerto', valor: arred(saldoHoje - vs!) })
    const reg = vivos(doc.regulares).find((r) => r.dividaId === id)
    await gravar('regulares', { frequencia: 'mensal', dataInicio: `${mesCorrente(doc, hoje())}-01`, ...reg, id: reg?.id ?? novoId(), nome: nome.trim(), valor: vp!, diaDoMes: dd, categoria: 'dividas', ativo: true, dividaId: id })
    ui.avisar('Dívida guardada'); fechar()
  }} extra={editar && <BotaoApagar nome={editar.nome} texto={AVISO_APAGAR_DIVIDA} aoConfirmar={() => { void apagarDivida(editar.id); fechar() }} />}>
    <CampoTexto rotulo="Nome" valor={nome} mudar={setNome} autoFocus={!editar} erro={tentou && !nome.trim() ? 'Dá um nome à dívida.' : null} />
    <div className="grid grid-cols-2 gap-3">
      <CampoEuros rotulo="Saldo em dívida" valor={saldo} mudar={setSaldo} erro={mau(vs)} ajuda={editar && vs !== null && arred(vs - saldoHoje) !== 0 ? 'Fica no histórico como acerto.' : null} />
      <CampoEuros rotulo="Prestação mensal" valor={prest} mudar={setPrest} erro={mau(vp)} />
      <CampoTexto rotulo="Dia do débito" valor={d} mudar={setD} placeholder="Por definir" erro={tentou && dd === undefined ? ERRO_DIA : null} />
      <CampoEuros rotulo="Juros por ano" sufixo="%" valor={juros} mudar={setJuros} erro={mau(vj)} />
      <CampoTexto rotulo="Ordem para pagar mais depressa" valor={prio} mudar={setPrio} erro={tentou && !(pr > 0) ? 'Escreve 1, 2, 3…' : null} ajuda="A 1 recebe primeiro o dinheiro extra. Costuma compensar pôr primeiro a de juros mais altos." />
      <CampoEuros rotulo="Em atraso" valor={atraso} mudar={setAtraso} erro={mau(va)} />
    </div>
  </Formulario>
}

export function FormAmortizar({ fechar, divida }: { fechar: () => void; divida: Divida }) {
  const doc = useDoc(), ui = useUi(), s = saldosCarteiras(doc), saldo = saldoDivida(doc, divida), atr = atrasoAtual(doc, divida)
  const [tipo, setTipo] = useState<'extra' | 'atraso'>(atr > 0 ? 'atraso' : 'extra'), [valor, setValor] = useState(atr > 0 ? paraCampo(atr) : '')
  const [cart, setCart] = useState<TipoCarteira>('principal'), [tentou, setTentou] = useState(false)
  const v = valorPositivo(valor), max = tipo === 'atraso' ? atr : saldo
  const erro = v === null ? ERRO_VALOR : v > max + 0.005 ? `O máximo é ${eur(max)}.` : null
  return <Formulario texto="Registar amortização" enviar={() => {
    setTentou(true)
    if (erro) return
    gravar('movimentosDivida', { id: novoId(), dividaId: divida.id, data: hoje(), tipo, valor: v!, carteiraOrigem: cart })
    ui.avisar('Amortização registada'); fechar()
  }}>
    {atr > 0 && <Segmentos rotulo="Tipo" valor={tipo} mudar={setTipo} opcoes={[['atraso', 'Regularizar atraso'], ['extra', 'Amortização extra']]} />}
    <CampoEuros rotulo="Valor" valor={valor} mudar={setValor} autoFocus erro={tentou ? erro : null} ajuda={v !== null && !erro ? `${divida.nome} passa de ${eur(saldo)} para ${eur(saldo - v)}.` : null} />
    {doc.perfil.modulos.carteiras && <Escolha rotulo="Pago com" valor={cart} mudar={setCart} opcoes={CARTEIRAS.filter(([k]) => k !== 'cartao_refeicao').map(([k, n]) => [k, `${n} (${eur(s[k])})`])} />}
  </Formulario>
}
