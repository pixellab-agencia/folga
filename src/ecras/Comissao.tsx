import { useState } from 'react'
import { gravar, novoId, useDoc } from '../lib/armazem'
import { calcularFase, divisaoCerta } from '../lib/calculo'
import { disponiveisParaAmortizar, dividaTotal, mesCorrente, resumoMes } from '../lib/estado'
import { arred, eur, hoje, lerValor, mesDe, nomeMes } from '../lib/formato'
import { Botao, Caixa, CampoTexto, Pagina, Seccao, useUi } from '../ui/base'
import { EditorDivisao, useDivisao } from '../ui/divisao'
import { ir } from '../ui/rota'

export default function Comissao() {
  const doc = useDoc(), ui = useUi()
  const [texto, setTexto] = useState(''), [data, setData] = useState(hoje()), [cobre, setCobre] = useState(false), [tentou, setTentou] = useState(false)
  const lido = lerValor(texto), valor = lido !== null && lido > 0 ? lido : 0
  const mes = mesCorrente(doc, data || hoje()), defice = resumoMes(doc, mes).defice
  const cobrir = cobre ? Math.min(valor, defice) : 0
  const e = useDivisao(arred(valor - cobrir), doc.regras.comissoes, calcularFase(dividaTotal(doc)), disponiveisParaAmortizar(doc, mesDe(data || hoje()) < mes ? mes : mesDe(data || hoje())))
  const erro = tentou && !valor ? 'Escreve o valor que recebeste, por exemplo 250.' : null
  return <Pagina titulo="Registar comissão" acao={<Botao tom="texto" onClick={() => ir('inicio')}>Cancelar</Botao>}>
    <form noValidate className="grid gap-6 lg:grid-cols-2 lg:items-start" onSubmit={(x) => {
      x.preventDefault(); setTentou(true)
      if (!valor || !data || e.erro || !divisaoCerta(arred(valor - cobrir), e.divisao)) return
      gravar('comissoes', { id: novoId(), data, valorLiquidoRecebido: valor, fase: e.fase, divisao: e.divisao, aplicacoes: e.aplicacoes, cobertura: cobrir > 0 ? { mes, valor: cobrir } : undefined })
      ui.avisar(`Comissão de ${eur(valor)} registada`); ir('inicio')
    }}>
      <Seccao>
        <label htmlFor="valor-comissao" className="font-semibold">Valor líquido recebido</label>
        <div className="mt-1 flex items-baseline gap-2 border-b-2 border-linha pb-1 focus-within:border-acao">
          <input id="valor-comissao" autoFocus inputMode="decimal" autoComplete="off" placeholder="0,00" value={texto} onChange={(x) => setTexto(x.target.value)} aria-invalid={!!erro} aria-describedby={erro ? 'erro-comissao' : undefined}
            className="w-full bg-transparent font-titulo text-6xl font-extrabold outline-none placeholder:text-linha" />
          <span className="font-titulo text-4xl font-bold text-tinta2">€</span>
        </div>
        {erro && <p id="erro-comissao" className="mt-2 text-sai">{erro}</p>}
        <div className="mt-5"><CampoTexto rotulo="Data" tipo="date" valor={data} mudar={setData} erro={tentou && !data ? 'Escolhe a data.' : null} /></div>
        {defice > 0 && <div className="mt-4 rounded-xl bg-aviso-fundo px-4 py-2 text-aviso"><Caixa valor={cobre} mudar={setCobre} rotulo={`Cobrir primeiro os ${eur(defice)} que faltam para ${nomeMes(mes, false)}`} /></div>}
      </Seccao>
      <Seccao titulo="Como se divide">
        <EditorDivisao doc={doc} e={e} tabela={doc.regras.comissoes} cobrir={cobrir} nomeRegra="Regras das comissões" />
        <Botao type="submit" grande className="mt-5 w-full" disabled={!!e.erro}>Confirmar divisão</Botao>
      </Seccao>
    </form>
  </Pagina>
}
