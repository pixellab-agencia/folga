import { describe, expect, it } from 'vitest'
import { carteirasEmUso, grupoEntrada, podeGastar, rendimentoPrevisto, resumoMes, subsidiosDoMes } from '../src/lib/estado'
import { fundirDocumentos, validarCopia } from '../src/lib/fusao'
import { mesPerguntado, notificacoes, perguntaOrdenado } from '../src/lib/lembretes'
import { documentoNovo, documentoVazio, normalizar } from '../src/lib/padroes'
import type { Documento, Entrada } from '../src/lib/tipos'

// Dados inventados.
const antigo = () => { const d = documentoVazio('2030-01') as Partial<Documento>; delete d.perfil; delete d.fontes; delete d.historico; return d as Documento }
const mae = (): Documento => {
  const d = documentoNovo('2030-01')
  return {
    ...d,
    perfil: { ...d.perfil, configurado: true, lembrete: { ativo: true, diaInicio: 26, diaFim: 1, hora: '09:00', avisoPagamentos: 2 } },
    fontes: [
      { id: 'b', upd: 1, tipo: 'ordenado', nome: 'Ordenado', valor: 950, dia: 28, meses: [], pagaMesSeguinte: true },
      { id: 'n', upd: 1, tipo: 'subsidio_natal', nome: 'Natal', valor: 950, dia: null, meses: [11] },
      { id: 'f', upd: 1, tipo: 'subsidio_ferias', nome: 'Férias', valor: 1200, dia: null, meses: [6], duodecimos: true },
    ],
    regulares: [{ id: 'luz', upd: 1, nome: 'Luz', valor: 34.2, frequencia: 'mensal', diaDoMes: 8, categoria: 'servicos', ativo: true, dataInicio: '2030-01-01' }],
  }
}
const entrada = (x: Partial<Entrada>): Entrada => ({ id: crypto.randomUUID(), upd: 1, data: '2030-01-05', tipo: 'ordenado', descricao: '', valorLiquido: 0, carteiraDestino: 'principal', mesOrcamento: '2030-01', ...x })

describe('documentos antigos', () => {
  it('ganham o modelo avançado com tudo ligado', () => {
    const d = normalizar(antigo())
    expect(d.perfil.modelo).toBe('avancado')
    expect(Object.values(d.perfil.modulos).every(Boolean)).toBe(true)
    expect(d.perfil.configurado).toBe(true)
    expect(d.fontes).toEqual([])
  })
  it('a cópia antiga continua a ser aceite', () => expect(validarCopia(JSON.parse(JSON.stringify(antigo()))).perfil.modelo).toBe('avancado'))
  it('as contas do mês não mudam sem fontes', () => {
    const r = resumoMes(normalizar(antigo()), '2030-01')
    expect([r.ordenado, r.cartao]).toEqual([863.3, 168])
  })
  it('o perfil mais recente ganha na fusão', () => {
    const a = documentoVazio('2030-01'), b = { ...a, perfil: { ...a.perfil, modo: 'simples' as const, upd: 5 } }
    expect(fundirDocumentos(a, b).perfil.modo).toBe('simples')
    expect(fundirDocumentos(b, a).perfil.modo).toBe('simples')
  })
})

describe('rendimentos previstos', () => {
  it('o ordenado mais os duodécimos, sem o subsídio de Natal no mês', () => {
    expect(rendimentoPrevisto(mae(), '2030-03')).toEqual({ base: 1050, cartao: 0 })
    expect(subsidiosDoMes(mae(), '2030-11').map((f) => f.id)).toEqual(['n'])
  })
  it('sem cartão refeição, o mês não fica eternamente «estimado»', () => {
    const d = mae(); d.entradas = [entrada({ valorLiquido: 950, mesOrcamento: '2030-02', data: '2030-01-28' })]
    expect(resumoMes(d, '2030-02').rendimentoEstimado).toBe(false)
  })
})

describe('pode gastar', () => {
  it('tira o que falta pagar e o que já se gastou, e soma os extras para usar no mês', () => {
    const d = mae()
    d.entradas = [entrada({ valorLiquido: 950, mesOrcamento: '2030-02', data: '2030-01-28' }), entrada({ tipo: 'horas_extra', valorLiquido: 50, mesOrcamento: '2030-02', usoExtra: 'mes' }), entrada({ tipo: 'premio', valorLiquido: 300, mesOrcamento: '2030-02', usoExtra: 'guardar', carteiraDestino: 'fundo_emergencia' })]
    d.despesas = [{ id: 'g', upd: 1, data: '2030-02-03', valor: 20, categoria: 'alimentacao', descricao: 'Mercearia', carteiraOrigem: 'principal' }]
    const p = podeGastar(d, '2030-02')
    expect(p).toMatchObject({ rendimento: 950, extras: 50, gasto: 20, faltaPagar: 34.2 })
    expect(p.valor).toBe(945.8)
  })
})

describe('lembretes', () => {
  const l = { diaInicio: 26, diaFim: 1 }
  it('a janela atravessa o fim do mês e pergunta pelo mês seguinte', () => {
    expect(mesPerguntado(l, { ano: 2030, mes: 1, dia: 25 })).toBeNull()
    expect(mesPerguntado(l, { ano: 2030, mes: 1, dia: 26 })).toBe('2030-02')
    expect(mesPerguntado(l, { ano: 2030, mes: 2, dia: 1 })).toBe('2030-02')
    expect(mesPerguntado(l, { ano: 2031, mes: 1, dia: 1 })).toBe('2031-01')
    expect(mesPerguntado(l, { ano: 2030, mes: 2, dia: 2 })).toBeNull()
    expect(mesPerguntado({ diaInicio: 31, diaFim: 2 }, { ano: 2030, mes: 2, dia: 28 })).toBe('2030-03')
    expect(mesPerguntado({ diaInicio: 8, diaFim: 10 }, { ano: 2030, mes: 2, dia: 9 })).toBe('2030-02')
  })
  it('para de perguntar quando o ordenado é registado', () => {
    const d = mae()
    expect(perguntaOrdenado(d, { ano: 2030, mes: 1, dia: 28 })).toBe('2030-02')
    d.entradas = [entrada({ valorLiquido: 950, mesOrcamento: '2030-02', data: '2030-01-28' })]
    expect(perguntaOrdenado(d, { ano: 2030, mes: 1, dia: 29 })).toBeNull()
  })
  it('só envia à hora escolhida, e avisa das contas com antecedência', () => {
    const d = mae()
    expect(notificacoes(d, { ano: 2030, mes: 1, dia: 27, hora: 8 })).toEqual([])
    expect(notificacoes(d, { ano: 2030, mes: 1, dia: 27, hora: 9 }).map((n) => n.tag)).toEqual(['ordenado-2030-02'])
    expect(notificacoes(d, { ano: 2030, mes: 2, dia: 6, hora: 9 }).map((n) => n.titulo)).toEqual(['Luz daqui a 2 dias'])
    expect(notificacoes(d, { ano: 2030, mes: 11, dia: 15, hora: 9 }).map((n) => n.tag)).toEqual(['subsidio_natal-2030'])
  })
})

describe('revisão', () => {
  it('com cartão refeição, registar o ordenado chega para o mês deixar de estar por registar', () => {
    const d = mae()
    d.perfil.modulos.cartaoRefeicao = true
    d.fontes = [...d.fontes, { id: 'r', upd: 1, tipo: 'subsidio_refeicao', nome: 'Refeição', valor: 150, dia: 28, meses: [], pagaMesSeguinte: true }]
    expect(podeGastar(d, '2030-02').estimado).toBe(true)
    d.entradas = [entrada({ valorLiquido: 950, mesOrcamento: '2030-02', data: '2030-01-28' })]
    const p = podeGastar(d, '2030-02')
    expect(p.estimado).toBe(false)
    expect(p.rendimento).toBe(1100)
  })
  it('as carteiras mostradas seguem as partes da app que a pessoa usa', () => {
    const d = mae()
    d.perfil.modulos = { comissoes: false, carteiras: false, divisao: false, cartaoRefeicao: false }
    expect(carteirasEmUso(d)).toEqual(['principal'])
    d.perfil.modulos.cartaoRefeicao = true
    expect(carteirasEmUso(d)).toEqual(['principal', 'cartao_refeicao'])
    expect(carteirasEmUso(d, ['lazer'])).toEqual(['principal', 'cartao_refeicao', 'lazer'])
    expect(carteirasEmUso(normalizar(antigo()))).toHaveLength(6)
  })
  it('os filtros das entradas incluem a pensão e os extras novos', () => {
    expect(['pensao', 'recibos_verdes', 'subsidio_refeicao'].map((t) => grupoEntrada(t as Entrada['tipo']))).toEqual(['ordenado', 'ordenado', 'ordenado'])
    expect(['horas_extra', 'premio', 'subsidio_natal', 'juros'].map((t) => grupoEntrada(t as Entrada['tipo']))).toEqual(['extra', 'extra', 'extra', 'extra'])
    expect(grupoEntrada('comissao')).toBe('comissao')
  })
  it('a pergunta fecha quando o ordenado chega fora dos dias habituais', () => {
    const d = mae()
    d.perfil.lembrete = { ...d.perfil.lembrete, diaInicio: 5, diaFim: 15 }
    expect(perguntaOrdenado(d, { ano: 2030, mes: 3, dia: 12 })).toBe('2030-03')
    // A resposta é gravada no mês perguntado (não no seguinte, como faria a regra do dia 10).
    d.entradas = [entrada({ valorLiquido: 950, mesOrcamento: '2030-03', data: '2030-03-12' })]
    expect(perguntaOrdenado(d, { ano: 2030, mes: 3, dia: 13 })).toBeNull()
  })
})

describe('prestações em falta', () => {
  it('sem juros é a divisão arredondada para cima', async () => {
    const { prestacoesEmFalta } = await import('../src/lib/acoes')
    expect(prestacoesEmFalta(1000, 100)).toBe(10)
  })
  it('com juros demora mais do que a divisão simples', async () => {
    const { prestacoesEmFalta } = await import('../src/lib/acoes')
    expect(prestacoesEmFalta(10000, 200, 12)).toBeGreaterThan(50)
    expect(prestacoesEmFalta(1000, 5, 12)).toBe(Infinity)
  })
})
