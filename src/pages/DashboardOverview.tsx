import { useDashboardData } from '@/hooks/useDashboardData';
import type { Zahleneingabe } from '@/types/app';
import { LivingAppsService } from '@/services/livingAppsService';
import { formatDate } from '@/lib/formatters';
import { useState, useMemo } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { StatCard } from '@/components/StatCard';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ZahleneingabeDialog } from '@/components/dialogs/ZahleneingabeDialog';
import { AI_PHOTO_SCAN, AI_PHOTO_LOCATION } from '@/config/ai-features';
import {
  IconAlertCircle, IconTool, IconRefresh, IconCheck,
  IconPlus, IconPencil, IconTrash, IconChartLine,
  IconSum, IconCalendar, IconHash,
} from '@tabler/icons-react';
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from 'recharts';
import { format, parseISO, startOfMonth, isValid } from 'date-fns';
import { de } from 'date-fns/locale';

const APPGROUP_ID = '6a901afbe18bbf0a511c9a01';
const REPAIR_ENDPOINT = '/claude/build/repair';

export default function DashboardOverview() {
  const { zahleneingabe, loading, error, fetchAll } = useDashboardData();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editRecord, setEditRecord] = useState<Zahleneingabe | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Zahleneingabe | null>(null);

  const sorted = useMemo(() => {
    return [...zahleneingabe].sort((a, b) => {
      const da = a.fields.datum ?? a.createdat;
      const db = b.fields.datum ?? b.createdat;
      return da.localeCompare(db);
    });
  }, [zahleneingabe]);

  const chartData = useMemo(() => {
    return sorted
      .filter(r => r.fields.wert != null)
      .map(r => ({
        datum: r.fields.datum ? (() => { try { return format(parseISO(r.fields.datum!), 'dd.MM.', { locale: de }); } catch { return r.fields.datum!; } })() : '—',
        wert: r.fields.wert ?? 0,
      }));
  }, [sorted]);

  const monthlyData = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of sorted) {
      if (r.fields.wert == null) continue;
      const d = r.fields.datum;
      if (!d) continue;
      try {
        const parsed = parseISO(d);
        if (!isValid(parsed)) continue;
        const key = format(startOfMonth(parsed), 'MMM yy', { locale: de });
        map.set(key, (map.get(key) ?? 0) + r.fields.wert);
      } catch { /* skip */ }
    }
    return Array.from(map.entries()).map(([monat, summe]) => ({ monat, summe }));
  }, [sorted]);

  const stats = useMemo(() => {
    const vals = zahleneingabe.map(r => r.fields.wert).filter((v): v is number => v != null);
    const total = vals.reduce((s, v) => s + v, 0);
    const avg = vals.length ? total / vals.length : 0;
    const max = vals.length ? Math.max(...vals) : 0;
    return { count: zahleneingabe.length, total, avg, max };
  }, [zahleneingabe]);

  const handleCreate = async (fields: Zahleneingabe['fields']) => {
    await LivingAppsService.createZahleneingabeEntry(fields);
    fetchAll();
  };

  const handleEdit = async (fields: Zahleneingabe['fields']) => {
    if (!editRecord) return;
    await LivingAppsService.updateZahleneingabeEntry(editRecord.record_id, fields);
    setEditRecord(null);
    fetchAll();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await LivingAppsService.deleteZahleneingabeEntry(deleteTarget.record_id);
    setDeleteTarget(null);
    fetchAll();
  };

  if (loading) return <DashboardSkeleton />;
  if (error) return <DashboardError error={error} onRetry={fetchAll} />;

  const recent = [...sorted].reverse().slice(0, 10);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Zahlen-Übersicht</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Alle erfassten Zahleneingaben auf einen Blick</p>
        </div>
        <Button onClick={() => { setEditRecord(null); setDialogOpen(true); }} className="shrink-0 gap-2">
          <IconPlus size={16} className="shrink-0" />
          <span>Neuer Eintrag</span>
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          title="Einträge"
          value={String(stats.count)}
          description="Gesamt erfasst"
          icon={<IconHash size={18} className="text-muted-foreground" />}
        />
        <StatCard
          title="Summe"
          value={stats.total.toLocaleString('de-DE', { maximumFractionDigits: 2 })}
          description="Aller Werte"
          icon={<IconSum size={18} className="text-muted-foreground" />}
        />
        <StatCard
          title="Durchschnitt"
          value={stats.avg.toLocaleString('de-DE', { maximumFractionDigits: 2 })}
          description="Pro Eintrag"
          icon={<IconChartLine size={18} className="text-muted-foreground" />}
        />
        <StatCard
          title="Maximum"
          value={stats.max.toLocaleString('de-DE', { maximumFractionDigits: 2 })}
          description="Höchster Wert"
          icon={<IconCalendar size={18} className="text-muted-foreground" />}
        />
      </div>

      {/* Charts */}
      {chartData.length > 1 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Verlauf */}
          <div className="rounded-2xl bg-card border p-5 shadow-sm overflow-hidden">
            <h2 className="text-sm font-semibold text-foreground mb-4">Verlauf</h2>
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={chartData} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="wertGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="var(--primary)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="datum" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} tickLine={false} axisLine={false} width={45} />
                <Tooltip
                  contentStyle={{ backgroundColor: 'var(--background)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }}
                  labelStyle={{ color: 'var(--foreground)', fontWeight: 600 }}
                />
                <Area type="monotone" dataKey="wert" stroke="var(--primary)" strokeWidth={2} fill="url(#wertGrad)" name="Wert" dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* Monatliche Summen */}
          {monthlyData.length > 1 && (
            <div className="rounded-2xl bg-card border p-5 shadow-sm overflow-hidden">
              <h2 className="text-sm font-semibold text-foreground mb-4">Monatliche Summen</h2>
              <ResponsiveContainer width="100%" height={200}>
                <AreaChart data={monthlyData} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="sumGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="var(--primary)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="monat" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} tickLine={false} axisLine={false} width={45} />
                  <Tooltip
                    contentStyle={{ backgroundColor: 'var(--background)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }}
                    labelStyle={{ color: 'var(--foreground)', fontWeight: 600 }}
                  />
                  <Area type="monotone" dataKey="summe" stroke="var(--primary)" strokeWidth={2} fill="url(#sumGrad)" name="Summe" dot={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}

      {/* Entries List */}
      <div className="rounded-2xl bg-card border shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-foreground">Letzte Einträge</h2>
          <span className="text-xs text-muted-foreground">{zahleneingabe.length} Einträge gesamt</span>
        </div>

        {recent.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <IconChartLine size={48} className="text-muted-foreground" stroke={1.5} />
            <p className="text-sm text-muted-foreground">Noch keine Einträge vorhanden</p>
            <Button size="sm" variant="outline" onClick={() => { setEditRecord(null); setDialogOpen(true); }} className="gap-2">
              <IconPlus size={14} className="shrink-0" />
              Ersten Eintrag erstellen
            </Button>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {recent.map(record => (
              <li key={record.record_id} className="flex items-center gap-3 px-5 py-3 hover:bg-muted/40 transition-colors">
                {/* Value bubble */}
                <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
                  <span className="text-xs font-bold text-primary leading-tight text-center break-all px-1 truncate max-w-[44px]">
                    {record.fields.wert?.toLocaleString('de-DE', { maximumFractionDigits: 1 }) ?? '—'}
                  </span>
                </div>
                {/* Content */}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground truncate">
                    {record.fields.beschreibung || <span className="text-muted-foreground italic">Ohne Beschreibung</span>}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {record.fields.datum ? formatDate(record.fields.datum) : '—'}
                  </p>
                </div>
                {/* Actions */}
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => { setEditRecord(record); setDialogOpen(true); }}
                  >
                    <IconPencil size={15} className="shrink-0" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                    onClick={() => setDeleteTarget(record)}
                  >
                    <IconTrash size={15} className="shrink-0" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Dialogs */}
      <ZahleneingabeDialog
        open={dialogOpen}
        onClose={() => { setDialogOpen(false); setEditRecord(null); }}
        onSubmit={editRecord ? handleEdit : handleCreate}
        defaultValues={editRecord?.fields}
        enablePhotoScan={AI_PHOTO_SCAN['Zahleneingabe']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Zahleneingabe']}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="Eintrag löschen"
        description={`Soll der Eintrag "${deleteTarget?.fields.beschreibung || 'dieser Eintrag'}" wirklich gelöscht werden?`}
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-9 w-36" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}
      </div>
      <Skeleton className="h-64 rounded-2xl" />
    </div>
  );
}

function DashboardError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const [repairing, setRepairing] = useState(false);
  const [repairStatus, setRepairStatus] = useState('');
  const [repairDone, setRepairDone] = useState(false);
  const [repairFailed, setRepairFailed] = useState(false);

  const handleRepair = async () => {
    setRepairing(true);
    setRepairStatus('Reparatur wird gestartet...');
    setRepairFailed(false);

    const errorContext = JSON.stringify({
      type: 'data_loading',
      message: error.message,
      stack: (error.stack ?? '').split('\n').slice(0, 10).join('\n'),
      url: window.location.href,
    });

    try {
      const resp = await fetch(REPAIR_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ appgroup_id: APPGROUP_ID, error_context: errorContext }),
      });

      if (!resp.ok || !resp.body) {
        setRepairing(false);
        setRepairFailed(true);
        return;
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const raw of lines) {
          const line = raw.trim();
          if (!line.startsWith('data: ')) continue;
          const content = line.slice(6);
          if (content.startsWith('[STATUS]')) {
            setRepairStatus(content.replace(/^\[STATUS]\s*/, ''));
          }
          if (content.startsWith('[DONE]')) {
            setRepairDone(true);
            setRepairing(false);
          }
          if (content.startsWith('[ERROR]') && !content.includes('Dashboard-Links')) {
            setRepairFailed(true);
          }
        }
      }
    } catch {
      setRepairing(false);
      setRepairFailed(true);
    }
  };

  if (repairDone) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-4">
        <div className="w-12 h-12 rounded-2xl bg-green-500/10 flex items-center justify-center">
          <IconCheck size={22} className="text-green-500" />
        </div>
        <div className="text-center">
          <h3 className="font-semibold text-foreground mb-1">Dashboard repariert</h3>
          <p className="text-sm text-muted-foreground max-w-xs">Das Problem wurde behoben. Bitte laden Sie die Seite neu.</p>
        </div>
        <Button size="sm" onClick={() => window.location.reload()}>
          <IconRefresh size={14} className="mr-1" />Neu laden
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center py-24 gap-4">
      <div className="w-12 h-12 rounded-2xl bg-destructive/10 flex items-center justify-center">
        <IconAlertCircle size={22} className="text-destructive" />
      </div>
      <div className="text-center">
        <h3 className="font-semibold text-foreground mb-1">Fehler beim Laden</h3>
        <p className="text-sm text-muted-foreground max-w-xs">
          {repairing ? repairStatus : error.message}
        </p>
      </div>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={onRetry} disabled={repairing}>Erneut versuchen</Button>
        <Button size="sm" onClick={handleRepair} disabled={repairing}>
          {repairing
            ? <span className="inline-block w-3.5 h-3.5 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin mr-1" />
            : <IconTool size={14} className="mr-1" />}
          {repairing ? 'Reparatur läuft...' : 'Dashboard reparieren'}
        </Button>
      </div>
      {repairFailed && <p className="text-sm text-destructive">Automatische Reparatur fehlgeschlagen. Bitte kontaktieren Sie den Support.</p>}
    </div>
  );
}
