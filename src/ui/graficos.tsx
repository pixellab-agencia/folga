import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { eur, maiuscula, mesCurto, nomeMes } from '../lib/formato'

export interface Serie { chave: string; nome: string; cor: string; tracejada?: boolean }
export type Ponto = { mes: string } & Record<string, number | string | null>

const euros = (v: number) => eur(v).replace(',00', '')

function Dica({ active, payload, label, series }: { active?: boolean; payload?: readonly { dataKey?: unknown; value?: unknown }[]; label?: unknown; series: Serie[] }) {
  if (!active || !payload?.length) return null
  return <div className="rounded-xl border border-linha bg-folha p-3 text-sm">
    <p className="mb-1 font-semibold">{maiuscula(nomeMes(String(label)))}</p>
    {series.map((s) => {
      const v = payload.find((p) => p.dataKey === s.chave)?.value
      return typeof v === 'number' && <p key={s.chave} className="flex items-center gap-2"><span className="h-0.5 w-3.5" style={{ background: s.cor }} aria-hidden /><span className="flex-1 text-tinta2">{s.nome}</span><strong className="font-semibold">{eur(v)}</strong></p>
    })}
  </div>
}

/** Linhas por mês, com legenda quando há mais do que uma série. */
export default function GraficoMeses({ dados, series, altura = 220, descricao, meta }: { dados: Ponto[]; series: Serie[]; altura?: number; descricao: string; meta?: { valor: number; nome: string } }) {
  return <figure className="m-0">
    {series.length > 1 && <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
      {series.map((s) => <li key={s.chave} className="flex items-center gap-2"><svg width="18" height="4" aria-hidden><line x1="0" x2="18" y1="2" y2="2" stroke={s.cor} strokeWidth="2.5" strokeDasharray={s.tracejada ? '4 3' : undefined} /></svg>{s.nome}</li>)}
    </ul>}
    <div role="img" aria-label={descricao}>
      <ResponsiveContainer width="100%" height={altura}>
        <LineChart data={dados} margin={{ top: 8, right: 12, bottom: 0, left: 0 }} accessibilityLayer={false}>
          <CartesianGrid vertical={false} stroke="var(--linha)" />
          <XAxis dataKey="mes" tickFormatter={mesCurto} tickLine={false} axisLine={false} tick={{ fill: 'var(--tinta2)', fontSize: 13 }} minTickGap={12} />
          <YAxis tickFormatter={euros} width={64} tickLine={false} axisLine={false} tick={{ fill: 'var(--tinta2)', fontSize: 13 }} tickCount={4} domain={[0, 'auto']} />
          <Tooltip content={(p) => <Dica active={p.active} payload={p.payload as never} label={p.label} series={series} />} cursor={{ stroke: 'var(--tinta2)', strokeWidth: 1 }} />
          {meta && <ReferenceLine y={meta.valor} stroke="var(--tinta2)" strokeDasharray="3 4" label={{ value: meta.nome, position: 'insideTopLeft', fill: 'var(--tinta2)', fontSize: 13 }} />}
          {series.map((s) => <Line key={s.chave} dataKey={s.chave} name={s.nome} stroke={s.cor} strokeWidth={2} strokeDasharray={s.tracejada ? '5 4' : undefined} dot={false} activeDot={{ r: 4, stroke: 'var(--folha)', strokeWidth: 2 }} isAnimationActive={false} />)}
        </LineChart>
      </ResponsiveContainer>
    </div>
  </figure>
}
