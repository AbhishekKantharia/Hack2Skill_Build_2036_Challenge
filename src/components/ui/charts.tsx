import { useId } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { cn } from '@/lib/utils';

interface TooltipRow {
  name?: string;
  value?: number | string;
  color?: string;
  dataKey?: string;
  payload?: Record<string, unknown>;
}

export function ChartTooltip({
  active,
  payload,
  label,
  suffix = '',
}: {
  active?: boolean;
  payload?: TooltipRow[];
  label?: string | number;
  suffix?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-white/10 bg-[#0B1126]/95 px-3 py-2 shadow-2xl backdrop-blur-xl">
      {label !== undefined && (
        <p className="mb-1.5 text-[10px] font-medium uppercase tracking-[0.12em] text-slate-500">{label}</p>
      )}
      <div className="space-y-1">
        {payload.map((row, i) => (
          <div key={`${row.dataKey ?? i}`} className="flex items-center justify-between gap-4 text-[11px]">
            <span className="flex items-center gap-1.5 text-slate-400">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: row.color ?? '#60A5FA' }} />
              {row.name}
            </span>
            <span className="font-mono font-medium text-slate-100">
              {typeof row.value === 'number' ? row.value.toLocaleString('en-IN') : row.value}
              {suffix}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Sparkline({
  values,
  color = '#60A5FA',
  height = 36,
  className,
}: {
  values: number[];
  color?: string;
  height?: number;
  className?: string;
}) {
  const id = useId().replace(/:/g, '');
  if (!values.length) return null;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = Math.max(1, max - min);
  const width = 120;
  const pts = values.map((v, i) => {
    const x = (i / Math.max(1, values.length - 1)) * width;
    const y = height - 4 - ((v - min) / range) * (height - 8);
    return `${x},${y}`;
  });
  const line = `M ${pts.join(' L ')}`;
  const area = `${line} L ${width},${height} L 0,${height} Z`;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className={cn('w-full', className)} style={{ height }} preserveAspectRatio="none">
      <defs>
        <linearGradient id={`spark-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.35" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#spark-${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle
        cx={width}
        cy={height - 4 - ((values[values.length - 1] - min) / range) * (height - 8)}
        r="2"
        fill={color}
      />
    </svg>
  );
}

export function RiskDonut({
  data,
  centerValue,
  centerLabel,
}: {
  data: Array<{ name: string; value: number; color: string }>;
  centerValue: string | number;
  centerLabel: string;
}) {
  const total = data.reduce((sum, d) => sum + d.value, 0);
  return (
    <div className="relative h-[180px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            innerRadius={54}
            outerRadius={74}
            paddingAngle={3}
            stroke="none"
            startAngle={90}
            endAngle={-270}
          >
            {data.map((entry) => (
              <Cell key={entry.name} fill={entry.color} fillOpacity={total ? 0.9 : 0.18} />
            ))}
          </Pie>
          <Tooltip content={<ChartTooltip />} />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-2xl font-semibold tracking-tight text-slate-100">{centerValue}</span>
        <span className="mt-0.5 text-[9px] uppercase tracking-[0.16em] text-slate-500">{centerLabel}</span>
      </div>
    </div>
  );
}

export function VolumeArea({
  data,
  height = 220,
}: {
  data: Array<{ day: string; submitted: number; decided: number; agentRuns: number }>;
  height?: number;
}) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 10, left: -22, bottom: 0 }}>
          <defs>
            <linearGradient id="grad-submitted" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3B82F6" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#3B82F6" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="grad-decided" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#8B5CF6" stopOpacity={0.3} />
              <stop offset="100%" stopColor="#8B5CF6" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 5" vertical={false} />
          <XAxis dataKey="day" axisLine={false} tickLine={false} dy={6} />
          <YAxis axisLine={false} tickLine={false} allowDecimals={false} width={38} />
          <Tooltip content={<ChartTooltip />} cursor={{ stroke: 'rgba(148,163,184,0.25)', strokeDasharray: '4 4' }} />
          <Area
            type="monotone"
            dataKey="submitted"
            name="Submitted"
            stroke="#60A5FA"
            strokeWidth={1.8}
            fill="url(#grad-submitted)"
          />
          <Area
            type="monotone"
            dataKey="decided"
            name="Decided"
            stroke="#A78BFA"
            strokeWidth={1.8}
            fill="url(#grad-decided)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function WorkloadBars({
  data,
  height = 208,
}: {
  data: Array<{ name: string; open: number; total: number }>;
  height?: number;
}) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 18, left: 8, bottom: 0 }} barCategoryGap={12}>
          <CartesianGrid strokeDasharray="3 5" horizontal={false} />
          <XAxis type="number" axisLine={false} tickLine={false} allowDecimals={false} />
          <YAxis
            type="category"
            dataKey="name"
            axisLine={false}
            tickLine={false}
            width={106}
            tick={{ fontSize: 10 }}
          />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(255,255,255,0.025)' }} />
          <Bar dataKey="open" name="Open cases" fill="#60A5FA" fillOpacity={0.75} radius={[0, 5, 5, 0]} barSize={13} isAnimationActive={false} />
          <Bar dataKey="total" name="All cases" fill="#334155" fillOpacity={0.55} radius={[0, 5, 5, 0]} barSize={13} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CoverageChart({
  data,
  height = 244,
}: {
  data: Array<{ label: string; refFull?: string; coverage: number; confidence: number; contradictions: number; type: string }>;
  height?: number;
}) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
          <defs>
            <linearGradient id="grad-coverage" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3B82F6" stopOpacity={0.95} />
              <stop offset="100%" stopColor="#3B82F6" stopOpacity={0.35} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 5" vertical={false} />
          <XAxis dataKey="label" axisLine={false} tickLine={false} dy={6} tick={{ fontSize: 9 }} />
          <YAxis domain={[0, 100]} axisLine={false} tickLine={false} width={38} tickFormatter={(v) => `${v}%`} />
          <Tooltip content={<ChartTooltip suffix="%" />} cursor={{ fill: 'rgba(255,255,255,0.02)' }} />
          <Bar dataKey="coverage" name="Evidence coverage" fill="url(#grad-coverage)" radius={[4, 4, 0, 0]} barSize={20} isAnimationActive={false} />
          <Line
            type="monotone"
            dataKey="confidence"
            name="Confidence"
            stroke="#A78BFA"
            strokeWidth={1.8}
            dot={{ r: 2.5, fill: '#A78BFA', strokeWidth: 0 }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ProcessingBars({
  data,
  height = 220,
}: {
  data: Array<{ name: string; hours: number; cases: number }>;
  height?: number;
}) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id="grad-hours" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#A78BFA" stopOpacity={0.95} />
              <stop offset="100%" stopColor="#7C3AED" stopOpacity={0.4} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 5" vertical={false} />
          <XAxis dataKey="name" axisLine={false} tickLine={false} dy={6} tick={{ fontSize: 9 }} />
          <YAxis axisLine={false} tickLine={false} width={40} tickFormatter={(v) => `${v}h`} />
          <Tooltip content={<ChartTooltip suffix="h" />} cursor={{ fill: 'rgba(255,255,255,0.025)' }} />
          <Bar dataKey="hours" name="Median hours" fill="url(#grad-hours)" radius={[5, 5, 0, 0]} barSize={34} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function AgentLatencyBars({
  data,
  height = 220,
}: {
  data: Array<{ name: string; latency: number; success: number; runs: number; source: string }>;
  height?: number;
}) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 5" vertical={false} />
          <XAxis dataKey="name" axisLine={false} tickLine={false} dy={6} tick={{ fontSize: 10 }} />
          <YAxis axisLine={false} tickLine={false} width={44} tickFormatter={(v) => `${v}ms`} />
          <Tooltip content={<ChartTooltip suffix="ms" />} cursor={{ fill: 'rgba(255,255,255,0.025)' }} />
          <Bar dataKey="latency" name="Avg latency" radius={[5, 5, 0, 0]} barSize={26} isAnimationActive={false}>
            {data.map((entry, i) => (
              <Cell key={entry.name} fill={['#60A5FA', '#A78BFA', '#22D3EE', '#FBBF24', '#34D399'][i % 5]} fillOpacity={0.8} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
