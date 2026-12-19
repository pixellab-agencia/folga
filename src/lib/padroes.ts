import type { Documento, Regras, TipoCarteira } from './tipos'

export const REGRAS_PADRAO: Regras = {
  upd: 0,
  folga: {
    fase1: { amortizar: 60, poupanca: 40, investir: 0, lazer: 0, margem: 0 },
    fase2: { amortizar: 0, poupanca: 50, investir: 50, lazer: 0, margem: 0 },
  },
  comissoes: {
    fase1: { amortizar: 45, poupanca: 25, investir: 0, lazer: 15, margem: 15 },
    fase2: { amortizar: 0, poupanca: 35, investir: 35, lazer: 20, margem: 10 },
  },
}

export const NOMES_CARTEIRA: Record<TipoCarteira, string> = {
  principal: 'Conta principal', cartao_refeicao: 'Cartão refeição', fundo_emergencia: 'Fundo de emergência',
  investimento: 'Investimento', lazer: 'Lazer', reserva_irs: 'Reserva IRS',
}

/** Documento de arranque sem dados pessoais. Os dados reais entram pela importação ou pela sincronização. */
export function documentoVazio(mesInicio: string): Documento {
  return {
    versao: 1,
    config: { upd: 0, salarioBruto: 970, descontoSS: 11, subsidioDia: 8, diasTrabalho: 21, metaFundo: 2000, mesInicio },
    regras: REGRAS_PADRAO,
    carteiras: (Object.keys(NOMES_CARTEIRA) as TipoCarteira[]).map((id) => ({ id, upd: 0, nome: NOMES_CARTEIRA[id], saldoInicial: 0 })),
    entradas: [], regulares: [], despesas: [], dividas: [], movimentosDivida: [], comissoes: [], fechos: [], transferencias: [],
  }
}
