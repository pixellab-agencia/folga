/** Todos os registos levam `upd` para a fusão entre aparelhos e `apagado` em vez de serem removidos. */
export interface Registo { id: string; upd: number; apagado?: boolean }

export type TipoCarteira = 'principal' | 'cartao_refeicao' | 'fundo_emergencia' | 'investimento' | 'lazer' | 'reserva_irs'
/** O id de cada carteira é o seu tipo: só existe uma de cada. */
export type PeriodoJuros = 'mensal' | 'trimestral' | 'semestral' | 'anual'
/** Conta poupança com juros: a app estima quanto rende e lembra quando os juros devem entrar. */
export interface Juros {
  /** Taxa anual bruta, em %. */
  taxaAnual: number
  periodicidade: PeriodoJuros
  /** IRS retido pelo banco, em % (em Portugal, 28%). */
  retencao: number
  /** Próxima data (AAAA-MM-DD) em que o banco paga os juros. */
  proximo: string
}
export interface Carteira extends Registo { id: TipoCarteira; nome: string; saldoInicial: number; juros?: Juros }

export type TipoEntrada = 'ordenado' | 'extra' | 'subsidio_refeicao' | 'outro'
  | 'subsidio_ferias' | 'subsidio_natal' | 'horas_extra' | 'comissao' | 'premio' | 'pensao' | 'recibos_verdes' | 'juros'
/** Rendimentos que pagam o mês. Os outros são extras: entram à parte e não mudam o previsto. */
export const ENTRADAS_BASE: TipoEntrada[] = ['ordenado', 'pensao', 'recibos_verdes']
/** O que fazer com um extra: guardar, pagar crédito mais depressa ou usar este mês. */
export type UsoExtra = 'guardar' | 'credito' | 'mes'
export interface Entrada extends Registo {
  data: string; tipo: TipoEntrada; descricao: string; valorBruto?: number; valorLiquido: number
  carteiraDestino: TipoCarteira; projeto?: string
  /** Mês (AAAA-MM) que este dinheiro paga. O ordenado recebido no fim de um mês paga o mês seguinte. */
  mesOrcamento: string
  /** Ainda não recebido: conta para a previsão, não para os saldos. */
  previsto?: boolean
  usoExtra?: UsoExtra
}

export type Categoria = 'renda' | 'alimentacao' | 'servicos' | 'transportes' | 'lazer' | 'saude' | 'outras' | 'dividas'
export type Frequencia = 'mensal' | 'trimestral' | 'anual'
export interface Regular extends Registo {
  nome: string; valor: number; frequencia: Frequencia; diaDoMes: number | null; categoria: Categoria
  ativo: boolean; dataInicio: string; dataFim?: string
  /** Teto de gasto do mês (ex.: alimentação), em vez de um pagamento único. */
  orcamento?: boolean
  dividaId?: string
}

export interface Despesa extends Registo {
  data: string; valor: number; categoria: Categoria; descricao: string; carteiraOrigem: TipoCarteira
  regularId?: string
  /** Mês (AAAA-MM) do pagamento regular que esta despesa liquida. */
  mesRegular?: string
  dividaId?: string
}

export interface Divida extends Registo {
  nome: string; saldoInicial: number; prestacaoMensal: number; diaDeDebito: number | null
  taxaJuros: number; prioridadeAmortizacao: number; emAtraso: number; ativa: boolean
}
export interface MovimentoDivida extends Registo {
  dividaId: string; data: string; tipo: 'extra' | 'atraso' | 'acerto'; valor: number; carteiraOrigem?: TipoCarteira
  /** Entrada que pagou esta amortização («Pagar o crédito mais depressa»): apagar a entrada apaga-a também. */
  entradaId?: string
}

export const DESTINOS = ['amortizar', 'poupanca', 'investir', 'lazer', 'margem'] as const
export type Destino = (typeof DESTINOS)[number]
export type Divisao = Record<Destino, number>
export interface TabelaRegras { fase1: Divisao; fase2: Divisao }
export interface Regras { upd: number; folga: TabelaRegras; comissoes: TabelaRegras }

export interface Aplicacao { dividaId: string; valor: number }
export type Fase = 1 | 2

export interface Comissao extends Registo {
  data: string; valorLiquidoRecebido: number; fase: Fase; divisao: Divisao; aplicacoes: Aplicacao[]
  /** Parte que ficou na conta principal para cobrir um mês em défice. */
  cobertura?: { mes: string; valor: number }
  anulacao?: { data: string; valor: number; origens: { carteira: TipoCarteira; valor: number }[] }
}

export interface FechoFolga extends Registo {
  /** Igual ao mês: só há um fecho por mês. */
  mes: string; data: string; folga: number; fase: Fase; divisao: Divisao; aplicacoes: Aplicacao[]
  base: 'planeadas' | 'reais'
}

export interface Transferencia extends Registo {
  data: string; de: TipoCarteira; para: TipoCarteira; valor: number; nota: string; mesCoberto?: string
  /** Entrada extra que foi dividida por esta transferência: apagar a entrada apaga-a também. */
  entradaId?: string
}

export interface Config {
  upd: number; salarioBruto: number; descontoSS: number; subsidioDia: number; diasTrabalho: number
  metaFundo: number; mesInicio: string
}

export type Modo = 'normal' | 'simples'
export type Modelo = 'conta_outrem' | 'reformado' | 'recibos_verdes' | 'avancado'
/** Partes da app que cada pessoa liga ou desliga. O modelo «avancado» liga tudo. */
export interface Modulos { comissoes: boolean; carteiras: boolean; divisao: boolean; cartaoRefeicao: boolean }
/** Janela em que a app pergunta pelo ordenado. Se `diaFim` < `diaInicio`, atravessa o fim do mês (ex.: 26 a 1). */
export interface Lembrete { ativo: boolean; diaInicio: number; diaFim: number; hora: string; avisoPagamentos: number | null }
export interface Perfil {
  upd: number; nome: string; modo: Modo; modelo: Modelo; modulos: Modulos
  /** Falso enquanto o assistente inicial não acabou. */
  configurado: boolean; passo?: number
  lembrete: Lembrete
  /** Extras que a pessoa costuma receber, para aparecerem logo em «Recebi dinheiro». */
  extras: TipoEntrada[]
}
export type TipoFonte = 'ordenado' | 'pensao' | 'recibos_verdes' | 'subsidio_ferias' | 'subsidio_natal' | 'subsidio_refeicao' | 'outro'
/** Rendimento previsto. `meses` vazio quer dizer todos os meses; os subsídios têm o mês (1 a 12) em que chegam. */
export interface Fonte extends Registo {
  tipo: TipoFonte; nome: string; valor: number; dia: number | null; meses: number[]
  /** Pago às prestações com o ordenado (duodécimos). */
  duodecimos?: boolean
  /** Chega no fim do mês e paga o mês seguinte. */
  pagaMesSeguinte?: boolean
}
/** O que um ajudante alterou na conta de outra pessoa. */
export interface Alteracao extends Registo { data: string; quem: string; texto: string }

export interface Documento {
  versao: 1
  perfil: Perfil
  config: Config
  regras: Regras
  carteiras: Carteira[]
  entradas: Entrada[]
  regulares: Regular[]
  despesas: Despesa[]
  dividas: Divida[]
  movimentosDivida: MovimentoDivida[]
  comissoes: Comissao[]
  fechos: FechoFolga[]
  transferencias: Transferencia[]
  fontes: Fonte[]
  historico: Alteracao[]
}
export const COLECOES = ['carteiras', 'entradas', 'regulares', 'despesas', 'dividas', 'movimentosDivida', 'comissoes', 'fechos', 'transferencias', 'fontes', 'historico'] as const
export type Colecao = (typeof COLECOES)[number]
