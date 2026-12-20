import type { Documento, Lembrete, Modelo, Modulos, Perfil, Regras, TipoCarteira } from './tipos'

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

export const LEMBRETE_PADRAO: Lembrete = { ativo: false, diaInicio: 26, diaFim: 1, hora: '09:00', avisoPagamentos: 2 }
const TUDO: Modulos = { comissoes: true, carteiras: true, divisao: true, cartaoRefeicao: true }

/** Modelos prontos. Só preenchem o assistente com valores habituais; a pessoa confirma ou corrige. */
export const MODELOS: Record<Modelo, { nome: string; descricao: string; modulos: Modulos; lembrete: Partial<Lembrete> }> = {
  conta_outrem: { nome: 'Trabalho por conta de outrem', descricao: 'Ordenado, subsídios de férias e de Natal, horas extra.', modulos: { comissoes: false, carteiras: false, divisao: false, cartaoRefeicao: true }, lembrete: { diaInicio: 26, diaFim: 1 } },
  reformado: { nome: 'Reformado(a)', descricao: 'Pensão num dia certo, com 13.º e 14.º meses.', modulos: { comissoes: false, carteiras: false, divisao: false, cartaoRefeicao: false }, lembrete: { diaInicio: 8, diaFim: 10 } },
  recibos_verdes: { nome: 'Recibos verdes', descricao: 'Rendimentos que variam e impostos a guardar.', modulos: { comissoes: false, carteiras: true, divisao: false, cartaoRefeicao: false }, lembrete: { diaInicio: 1, diaFim: 5 } },
  avancado: { nome: 'Configurar tudo eu', descricao: 'Carteiras, comissões e regras de divisão, como a Folga original.', modulos: TUDO, lembrete: {} },
}

export const perfilPadrao = (modelo: Modelo = 'avancado', configurado = true): Perfil => ({
  upd: 0, nome: '', modo: 'normal', modelo, modulos: { ...MODELOS[modelo].modulos }, configurado,
  lembrete: { ...LEMBRETE_PADRAO, ...MODELOS[modelo].lembrete }, extras: [],
})

/** Documento de arranque sem dados pessoais. Os dados reais entram pela importação ou pela sincronização. */
export function documentoVazio(mesInicio: string): Documento {
  return {
    versao: 1,
    perfil: perfilPadrao(),
    config: { upd: 0, salarioBruto: 970, descontoSS: 11, subsidioDia: 8, diasTrabalho: 21, metaFundo: 2000, mesInicio },
    regras: REGRAS_PADRAO,
    carteiras: (Object.keys(NOMES_CARTEIRA) as TipoCarteira[]).map((id) => ({ id, upd: 0, nome: NOMES_CARTEIRA[id], saldoInicial: 0 })),
    entradas: [], regulares: [], despesas: [], dividas: [], movimentosDivida: [], comissoes: [], fechos: [], transferencias: [], fontes: [], historico: [],
  }
}

/** Documento de quem começa pelo assistente: sem nada ligado até responder às perguntas. */
export function documentoNovo(mesInicio: string, nome = ''): Documento {
  const d = documentoVazio(mesInicio)
  return { ...d, config: { ...d.config, salarioBruto: 0, descontoSS: 0, subsidioDia: 0, diasTrabalho: 0 }, perfil: { ...perfilPadrao('conta_outrem', false), nome, upd: Date.now() } }
}

/**
 * Completa documentos gravados por versões antigas da app. Um documento sem perfil é o da Folga original:
 * fica com o modelo avançado e tudo ligado, por isso continua a funcionar exatamente como antes.
 */
export function normalizar(d: Documento): Documento {
  const p = (d as Partial<Documento>).perfil
  const perfil: Perfil = p ? { ...perfilPadrao(p.modelo ?? 'avancado'), ...p, modulos: { ...TUDO, ...p.modulos }, lembrete: { ...LEMBRETE_PADRAO, ...p.lembrete } } : perfilPadrao()
  const r = { ...d, perfil } as Documento
  for (const c of ['fontes', 'historico'] as const) if (!Array.isArray(r[c])) r[c] = []
  return r
}
