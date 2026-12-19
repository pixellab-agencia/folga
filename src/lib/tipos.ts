/** Todos os registos levam `upd` para a fusão entre aparelhos e `apagado` em vez de serem removidos. */
export interface Registo { id: string; upd: number; apagado?: boolean }

export type TipoCarteira = 'principal' | 'cartao_refeicao' | 'fundo_emergencia' | 'investimento' | 'lazer' | 'reserva_irs'
/** O id de cada carteira é o seu tipo: só existe uma de cada. */
export interface Carteira extends Registo { id: TipoCarteira; nome: string; saldoInicial: number }

export type TipoEntrada = 'ordenado' | 'extra' | 'subsidio_refeicao' | 'outro'
export interface Entrada extends Registo {
  data: string; tipo: TipoEntrada; descricao: string; valorBruto?: number; valorLiquido: number
  carteiraDestino: TipoCarteira; projeto?: string
  /** Mês (AAAA-MM) que este dinheiro paga. O ordenado recebido no fim de um mês paga o mês seguinte. */
  mesOrcamento: string
  /** Ainda não recebido: conta para a previsão, não para os saldos. */
  previsto?: boolean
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
}

export interface Config {
  upd: number; salarioBruto: number; descontoSS: number; subsidioDia: number; diasTrabalho: number
  metaFundo: number; mesInicio: string
}

export interface Documento {
  versao: 1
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
}
export const COLECOES = ['carteiras', 'entradas', 'regulares', 'despesas', 'dividas', 'movimentosDivida', 'comissoes', 'fechos', 'transferencias'] as const
export type Colecao = (typeof COLECOES)[number]
