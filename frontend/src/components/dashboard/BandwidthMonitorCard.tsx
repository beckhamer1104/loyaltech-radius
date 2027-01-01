'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Activity, ArrowDown, ArrowUp } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { SectionCard, StatusPill } from '@/components/ao';
import { useApiQuery } from '@/lib/api/hooks';
import { appendBandwidth, bandwidthStats, POLL_MS, type BandwidthPoint, type BandwidthSample } from '@/lib/utils/bandwidthHistory.mjs';

const API = '/api/dashboard/bandwidth';
const RX = '#10b981';
const TX = '#818cf8';
const selectClass = 'ao-focus min-w-0 max-w-full rounded-lg border border-border bg-card px-2 py-1.5 text-xs text-foreground';
const queryOptions = { retry: false as const, refetchIntervalInBackground: false, refetchOnWindowFocus: false };
type Router = { id: string; name: string };
type RouterInterface = { name: string; type: string; running: boolean; disabled: boolean };
type Sample = BandwidthSample & { success: boolean; routerId: string; interface: string };
const format = (n: number | null | undefined) => n == null ? '—' : n.toLocaleString('id-ID', { maximumFractionDigits: 2 });
const timeLabel = (t: number) => new Date(t).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Makassar' });

function LiveSeries({ routerId, interfaceName }: { routerId: string; interfaceName: string }) {
  const [history, setHistory] = useState<BandwidthPoint[]>([]);
  const [minutes, setMinutes] = useState(5);
  const [now, setNow] = useState(() => Date.now());
  const query = useApiQuery<Sample>(API, {
    params: { routerId, interface: interfaceName }, staleTime: 0, refetchInterval: POLL_MS,
    queryOptions: { ...queryOptions, gcTime: 0 },
  });
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), POLL_MS);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => {
    const data = query.data;
    if (data?.success && data.routerId === routerId && data.interface === interfaceName) {
      const t = Date.now();
      setNow(t);
      setHistory(previous => appendBandwidth(previous, data, t));
    }
  }, [query.data, routerId, interfaceName]);
  const last = history.at(-1);
  const end = Math.max(now, last?.time ?? 0);
  const visible = history.filter(p => p.time >= end - minutes * 60000);
  const stats = bandwidthStats(visible);
  const live = Boolean(last && !query.isError && end - last.time <= POLL_MS * 3);
  return (
    <div className="lt-bandwidth-wide min-w-0 space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <ArrowDown className="h-4 w-4" style={{ color: RX }} /> RX
            <strong className="text-base tabular-nums text-foreground">{format(live ? last?.rxMbps : null)}</strong> Mbps
          </div>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <ArrowUp className="h-4 w-4" style={{ color: TX }} /> TX
            <strong className="text-base tabular-nums text-foreground">{format(live ? last?.txMbps : null)}</strong> Mbps
          </div>
          <StatusPill tone={live ? 'emerald' : query.isError ? 'amber' : 'slate'}>{live ? 'Live' : query.isError ? 'Tidak tersedia' : 'Menunggu sampel'}</StatusPill>
        </div>
        <div className="flex gap-1 rounded-lg border border-border p-0.5">
          {[5, 15, 30].map(m => <button key={m} type="button" aria-pressed={minutes === m} onClick={() => setMinutes(m)} className={`ao-focus rounded-md px-2 py-1 text-xs font-medium ${minutes === m ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}>{m} mnt</button>)}
        </div>
      </div>
      <div className="lt-bandwidth-plot relative min-w-0">
        {visible.length === 0 ? (
          <div className="flex h-full items-center justify-center text-center text-xs text-muted-foreground">{query.isError ? 'Tidak dapat membaca trafik MikroTik. Periksa koneksi API.' : 'Menunggu sampel trafik pertama…'}</div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={visible} margin={{ top: 6, right: 6, bottom: 0, left: -8 }}>
              <CartesianGrid stroke="currentColor" strokeOpacity={0.10} strokeDasharray="4 4" />
              <XAxis dataKey="time" type="number" domain={[end - minutes * 60000, end]} allowDataOverflow tickFormatter={timeLabel} tick={{ fontSize: 10, fill: 'currentColor', opacity: 0.65 }} axisLine={false} tickLine={false} minTickGap={25} />
              <YAxis width={48} tickCount={4} domain={[0, 'auto']} tickFormatter={format} tick={{ fontSize: 10, fill: 'currentColor', opacity: 0.65 }} axisLine={false} tickLine={false} />
              <Tooltip labelFormatter={v => timeLabel(Number(v))} formatter={(v) => typeof v === 'number' ? format(v) + ' Mbps' : '—'} contentStyle={{ background: 'var(--card)', color: 'var(--foreground)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }} />
              <Line type="linear" dataKey="rxMbps" name="RX" stroke={RX} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" dot={visible.length === 1} isAnimationActive={false} connectNulls={false} />
              <Line type="linear" dataKey="txMbps" name="TX" stroke={TX} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" dot={visible.length === 1} isAnimationActive={false} connectNulls={false} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
      <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span><span style={{ color: RX }}>RX</span> Avg {format(stats?.rxAvg)} · Peak {format(stats?.rxPeak)} Mbps</span>
        <span><span style={{ color: TX }}>TX</span> Avg {format(stats?.txAvg)} · Peak {format(stats?.txPeak)} Mbps</span>
        {last && <span>Sampel {new Date(last.time).toLocaleTimeString('id-ID', { timeZone: 'Asia/Makassar' }) + ' WITA'}</span>}
      </div>
      {query.isError && last && <p className="text-xs text-amber-500">Sampel baru tidak tersedia; grafik menampilkan riwayat yang sudah diterima.</p>}
    </div>
  );
}

// Put selectors in SectionCard's native header action. The keyed router child
// still resets interface choice and live history when the selected router changes.
function BandwidthFrame({ className, controls, children }: { className?: string; controls: ReactNode; children: ReactNode }) {
  return (
    <SectionCard compact className={`lt-dashboard-bandwidth ${className ?? ''}`} title="Bandwidth TX/RX" description="RX masuk · TX keluar pada interface MikroTik" icon={<Activity />} tone="sky" action={<div className="lt-bandwidth-controls min-w-0">{controls}</div>}>
      {children}
    </SectionCard>
  );
}

function RouterBandwidth({ routerId, routerControls, className }: { routerId: string; routerControls: ReactNode; className?: string }) {
  const [selected, setSelected] = useState('');
  const query = useApiQuery<{ success: boolean; interfaces: RouterInterface[] }>(API, {
    params: { routerId }, staleTime: 60000, refetchInterval: 60000, queryOptions,
  });
  const interfaces = query.data?.interfaces ?? [];
  const enabled = interfaces.filter(i => !i.disabled);
  const active = enabled.find(i => i.name === selected) ?? enabled.find(i => i.running) ?? enabled[0];
  return (
    <BandwidthFrame className={className} controls={<>
      {routerControls}
      <label className="flex items-center gap-2 text-xs text-muted-foreground">
        Interface
        <select className={selectClass} aria-label="Interface MikroTik" value={active?.name ?? ''} onChange={e => setSelected(e.target.value)} disabled={!enabled.length}>
          {!enabled.length && <option value="">Belum tersedia</option>}
          {interfaces.map(i => <option key={i.name} value={i.name} disabled={i.disabled}>{i.name}{i.disabled ? ' (nonaktif)' : !i.running ? ' (down)' : ''}</option>)}
        </select>
      </label>
      {query.isError && <button type="button" className="lt-bandwidth-wide ao-focus text-xs text-primary underline" onClick={() => query.refetch()}>Gagal membaca interface · Coba lagi</button>}
    </>}>
      {active ? <LiveSeries key={active.name} routerId={routerId} interfaceName={active.name} /> : <div className="lt-bandwidth-plot flex items-center justify-center text-center text-xs text-muted-foreground">{query.isError ? 'Gagal membaca interface MikroTik.' : query.isPending ? 'Membaca interface…' : 'Tidak ada interface yang dapat dipantau.'}</div>}
    </BandwidthFrame>
  );
}

export default function BandwidthMonitorCard({ className }: { className?: string }) {
  const [selected, setSelected] = useState('');
  const query = useApiQuery<{ success: boolean; routers: Router[] }>(API, {
    staleTime: 60000, refetchInterval: 60000, queryOptions,
  });
  const routers = query.data?.routers ?? [];
  const router = routers.find(r => r.id === selected) ?? routers[0];
  const routerControls = <>
    <label className="flex items-center gap-2 text-xs text-muted-foreground">
      Router
      <select className={selectClass} aria-label="Router MikroTik" value={router?.id ?? ''} onChange={e => setSelected(e.target.value)} disabled={!routers.length}>
        {!routers.length && <option value="">Belum tersedia</option>}
        {routers.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
      </select>
    </label>
    {query.isError && <button type="button" className="lt-bandwidth-wide ao-focus text-xs text-primary underline" onClick={() => query.refetch()}>Gagal membaca router · Coba lagi</button>}
  </>;
  if (router) return <RouterBandwidth key={router.id} routerId={router.id} routerControls={routerControls} className={className} />;
  return (
    <BandwidthFrame className={className} controls={<>
      {routerControls}
      <label className="flex items-center gap-2 text-xs text-muted-foreground">
        Interface
        <select className={selectClass} aria-label="Interface MikroTik" disabled><option>Belum tersedia</option></select>
      </label>
    </>}>
      <div className="lt-bandwidth-plot flex items-center justify-center text-center text-xs text-muted-foreground">{query.isPending ? 'Memuat router…' : 'Belum ada router MikroTik aktif dengan konfigurasi API.'}</div>
    </BandwidthFrame>
  );
}
