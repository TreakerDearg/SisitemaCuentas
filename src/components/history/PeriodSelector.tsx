'use client';

import type { PeriodPreset } from '@/types';
import { getPeriodRange, formatDateRangeLabel } from '@/lib/format';

interface Preset {
  value: PeriodPreset;
  label: string;
}

const PRESETS: Preset[] = [
  { value: 'today', label: 'Hoy' },
  { value: 'yesterday', label: 'Ayer' },
  { value: 'week', label: 'Semana' },
  { value: 'prev-week', label: 'Semana pas.' },
  { value: 'month', label: 'Mes' },
  { value: 'prev-month', label: 'Mes ant.' },
  { value: 'custom', label: 'Custom' },
];

interface PeriodSelectorProps {
  preset: PeriodPreset;
  from: string;
  to: string;
  onChange: (preset: PeriodPreset, from: string, to: string) => void;
}

export default function PeriodSelector({ preset, from, to, onChange }: PeriodSelectorProps) {
  function selectPreset(p: PeriodPreset) {
    if (p === 'custom') {
      onChange('custom', from, to);
      return;
    }
    const range = getPeriodRange(p);
    onChange(p, range.from, range.to);
  }

  function handleCustomFrom(nextFrom: string) {
    if (!nextFrom) return;
    const clampedTo = to && nextFrom > to ? nextFrom : to;
    onChange('custom', nextFrom, clampedTo);
  }

  function handleCustomTo(nextTo: string) {
    if (!nextTo) return;
    const clampedFrom = from && nextTo < from ? nextTo : from;
    onChange('custom', clampedFrom, nextTo);
  }

  const rangeLabel = formatDateRangeLabel(from, to);

  return (
    <div className="flex flex-col gap-2.5">
      {/* Tabs de preset */}
      <div
        className="flex gap-1.5 overflow-x-auto pb-0.5"
        style={{ scrollbarWidth: 'none' }}
        role="tablist"
        aria-label="Período"
      >
        {PRESETS.map((p) => {
          const active = preset === p.value;
          return (
            <button
              key={p.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => selectPreset(p.value)}
              className="shrink-0 px-3.5 py-2 rounded-2xl text-xs font-bold transition-all cursor-pointer"
              style={{
                background: active ? 'var(--color-accent)' : 'var(--color-surface)',
                color: active ? '#FFFFFF' : 'var(--color-text-secondary)',
                border: active
                  ? '1px solid var(--color-accent)'
                  : '1.5px solid var(--color-border)',
                boxShadow: active ? '0 2px 8px rgba(37, 99, 235, 0.25)' : 'none',
                minHeight: '38px',
                transitionDuration: 'var(--motion-fast)',
              }}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      {/* Indicador claro del rango de fechas activo */}
      {rangeLabel && preset !== 'custom' && (
        <div className="flex items-center gap-1.5 px-1 text-xs font-semibold" style={{ color: 'var(--color-text-muted)' }}>
          <span aria-hidden="true">📅</span>
          <span>{rangeLabel}</span>
        </div>
      )}

      {/* Fechas personalizadas */}
      {preset === 'custom' && (
        <div className="flex gap-2 items-end animate-fade-in">
          <div className="flex-1 flex flex-col gap-1">
            <label htmlFor="period-from" className="section-label">Desde</label>
            <input
              id="period-from"
              type="date"
              value={from}
              max={to}
              onChange={(e) => handleCustomFrom(e.target.value)}
              className="rounded-2xl px-3 py-2 text-sm outline-none"
              style={{
                background: 'var(--color-surface)',
                border: '1px solid var(--color-border)',
                color: 'var(--color-text-primary)',
                minHeight: '44px',
              }}
            />
          </div>
          <div className="flex-1 flex flex-col gap-1">
            <label htmlFor="period-to" className="section-label">Hasta</label>
            <input
              id="period-to"
              type="date"
              value={to}
              min={from}
              onChange={(e) => handleCustomTo(e.target.value)}
              className="rounded-2xl px-3 py-2 text-sm outline-none"
              style={{
                background: 'var(--color-surface)',
                border: '1px solid var(--color-border)',
                color: 'var(--color-text-primary)',
                minHeight: '44px',
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
