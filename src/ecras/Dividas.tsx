import { Pencil, Plus } from 'lucide-react'
import { apagar, useDoc } from '../lib/armazem'
import { mesDividaZero } from '../lib/calculo'
import { atrasoAtual, dividasAtivas, dividaTotal, historicoDivida, projetarDeHoje, saldoDivida } from '../lib/estado'
import { dataPT, eur, hoje, nomeMes } from '../lib/formato'
import { Aviso, Barra, Botao, BotaoIcone, COR, Pagina, Seccao, useUi, Vazio } from '../ui/base'
import { FormAmortizar, FormDivida } from '../ui/formularios'

export default function Dividas() {
  const doc = useDoc(), ui = useUi()
  const ds = dividasAtivas(doc), total = dividaTotal(doc)
  // Uma dívida com juros mais altos que vem depois na ordem de amortizar: o que se paga a mais vai primeiro para a mais barata.
  const juroMaisAlto = (d: (typeof ds)[number]) => ds.filter((o) => o.id !== d.id && saldoDivida(doc, o) > 0 && (o.taxaJuros ?? 0) > (d.taxaJuros ?? 0) && o.prioridadeAmortizacao > d.prioridadeAmortizacao)
    .sort((x, y) => (y.taxaJuros ?? 0) - (x.taxaJuros ?? 0))[0]
  // Sem dividir a folga não há amortizações extra previstas: mostra-se só a coluna das prestações.
  const extra = doc.perfil.modulos.divisao
  const sem = projetarDeHoje(doc, hoje(), 0, 120, true), com = extra ? projetarDeHoje(doc, hoje(), 0, 120) : sem
  const fim = (l: typeof com, id: string) => { const m = l.find((x) => x.dividas[id] <= 0.005)?.mes; return m ? nomeMes(m) : 'mais de 10 anos' }
  const nova = () => ui.abrir('Nova dívida', (f) => <FormDivida fechar={f} />)
  const zero = (l: typeof com) => { const m = mesDividaZero(l); return m ? nomeMes(m) : 'mais de 10 anos' }
  return <Pagina titulo="Dívidas" acao={<Botao tom="secundario" onClick={nova}><Plus className="size-5" />Nova dívida</Botao>}>
    {!ds.length ? <Seccao><Vazio acao={<Botao onClick={nova}>Adicionar dívida</Botao>}>Não tens dívidas registadas.</Vazio></Seccao> : <>
      <Seccao titulo="Quando acabas de pagar">
        <p className="mb-4 text-tinta2">Faltam {eur(total)}. Previsão a partir dos saldos de hoje, sem contar com extras que ainda não chegaram.{extra && ' «Com extra» inclui a parte da folga que vai para amortizar.'}</p>
        <div className="overflow-x-auto"><table className="w-full text-left">
          <thead className="text-sm text-tinta2"><tr><th className="py-2 pr-4 font-semibold">Dívida</th>{extra && <th className="py-2 pr-4 font-semibold">Com extra</th>}<th className="py-2 font-semibold">{extra ? 'Só prestações' : 'Acaba em'}</th></tr></thead>
          <tbody className="divide-y divide-linha">
            {ds.map((d) => <tr key={d.id}><td className="py-3 pr-4">{d.nome}</td>{saldoDivida(doc, d) > 0 ? <>{extra && <td className="py-3 pr-4">{fim(com, d.id)}</td>}<td className="py-3">{fim(sem, d.id)}</td></> : <td colSpan={extra ? 2 : 1} className="py-3 text-entra">Paga</td>}</tr>)}
            {total > 0 && ds.length > 1 && <tr className="font-bold"><td className="py-3 pr-4">Tudo pago</td>{extra && <td className="py-3 pr-4">{zero(com)}</td>}<td className="py-3">{zero(sem)}</td></tr>}
          </tbody></table></div>
      </Seccao>
      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">{ds.map((d) => {
        const s = saldoDivida(doc, d), a = atrasoAtual(doc, d), h = historicoDivida(doc, d.id)
        return <Seccao key={d.id} titulo={d.nome} acao={<BotaoIcone rotulo={`Editar ${d.nome}`} onClick={() => ui.abrir('Editar dívida', (f) => <FormDivida editar={d} fechar={f} />)}><Pencil className="size-5" /></BotaoIcone>}>
          <p className="font-titulo text-3xl font-bold">{eur(s)}</p>
          <p className="mt-1 mb-2 text-sm text-tinta2">Pagaste {eur(Math.max(0, d.saldoInicial - s))} de {eur(d.saldoInicial)}</p>
          <Barra valor={d.saldoInicial - s} max={d.saldoInicial} cor={COR('amortizar')} rotulo={`Parte paga de ${d.nome}`} />
          <dl className="my-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
            {[['Prestação', eur(d.prestacaoMensal)], ['Dia do débito', d.diaDeDebito ?? 'Por definir'], ['Ordem para pagar mais depressa', `${d.prioridadeAmortizacao}.ª`], ...(d.taxaJuros ? [['Juros por ano', `${String(d.taxaJuros).replace('.', ',')}%`]] : [])].map(([n, v]) => <div key={n}><dt className="text-sm text-tinta2">{n}</dt><dd className="font-semibold">{v}</dd></div>)}
          </dl>
          {a > 0 && <div className="mb-4"><Aviso>Tens {eur(a)} em atraso.</Aviso></div>}
          {s > 0 && juroMaisAlto(d) && <p className="mb-4 rounded-xl bg-suave p-3 text-sm">{juroMaisAlto(d)!.nome} tem juros mais altos ({String(juroMaisAlto(d)!.taxaJuros).replace('.', ',')}%) mas vem depois na ordem. Pagar primeiro a de juros mais altos costuma poupar mais.</p>}
          {s > 0 && <Botao tom="secundario" className="w-full" onClick={() => ui.abrir(`Amortizar ${d.nome}`, (f) => <FormAmortizar divida={d} fechar={f} />)}>Amortizar</Botao>}
          <details className="mt-4"><summary className="min-h-11 py-2 font-semibold">Histórico ({h.length})</summary>
            {h.length ? <ul className="divide-y divide-linha">{h.map((x) => <li key={`${x.origem}${x.id}`} className="flex items-center justify-between gap-3 py-2.5"><div><p>{x.tipo}</p><p className="text-sm text-tinta2">{dataPT(x.data)}{x.juros ? `, dos quais ${eur(x.juros)} de juros` : ''}</p></div>
              <div className="flex items-center gap-2"><span className="font-semibold whitespace-nowrap">{eur(-x.valor)}</span>{x.origem === 'manual' && <Botao tom="texto" onClick={async () => { if (await ui.confirmar({ titulo: 'Apagar este movimento?', texto: 'O saldo da dívida volta ao que era.', botao: 'Apagar', perigo: true })) { apagar('movimentosDivida', x.id); ui.avisar('Apagado') } }}>Apagar</Botao>}</div></li>)}</ul>
              : <Vazio>Ainda não há movimentos. Aparecem aqui as prestações e as amortizações.</Vazio>}
          </details>
        </Seccao>
      })}</div>
    </>}
  </Pagina>
}
