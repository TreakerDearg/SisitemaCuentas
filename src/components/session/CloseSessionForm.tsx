'use client';

import { useState, useRef } from 'react';
import type { ActiveSessionData, WorkSession } from '@/types';
import { closeSession } from '@/lib/api';
import { clearDraft } from '@/lib/offline';
import { formatCurrency } from '@/lib/format';
import Button from '@/components/ui/Button';

interface CloseSessionFormProps {
  data: ActiveSessionData;
  onClosed: (session: WorkSession, actualCash: number) => void;
  onCancel: () => void;
}

export default function CloseSessionForm({ data, onClosed, onCancel }: CloseSessionFormProps) {
  const { session, summary } = data;

  const [notes, setNotes] = useState(session.notes ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const submittingRef = useRef(false);

  async function handleClose() {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setError('');
    try {
      const closed = await closeSession(session._id, {
        notes: notes.trim() || undefined,
      });
      await clearDraft(`close-session:${session._id}`);
      await clearDraft(`close-session:${session._id}:finalKm`);
      await clearDraft(`close-session:${session._id}:actualCash`);
      onClosed(closed, summary.expectedCash);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cerrar la jornada. Intentá nuevamente.');
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-5 px-5 py-6">
      <div>
        <p className="section-label mb-1">Cierre de jornada</p>
        <h2 className="text-xl font-bold" style={{ color: 'var(--color-text-primary)' }}>
          Resumen de la jornada
        </h2>
      </div>

      {/* Resumen read-only */}
      <div
        className="rounded-3xl overflow-hidden"
        style={{ border: '1px solid var(--color-border-subtle)' }}
      >
        {/* Ingresos */}
        <div
          className="flex items-center justify-between px-5 py-3.5"
          style={{
            background: 'var(--color-surface)',
            borderBottom: '1px solid var(--color-border-subtle)',
          }}
        >
          <span className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Ingresos</span>
          <span className="text-sm font-bold tabular" style={{ color: 'var(--color-income)' }}>
            +{formatCurrency(summary.totalIncome)}
          </span>
        </div>

        {/* Gastos */}
        <div
          className="flex items-center justify-between px-5 py-3.5"
          style={{
            background: 'var(--color-surface)',
            borderBottom: '1px solid var(--color-border-subtle)',
          }}
        >
          <span className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Gastos</span>
          <span className="text-sm font-bold tabular" style={{ color: 'var(--color-expense)' }}>
            −{formatCurrency(summary.totalExpense)}
          </span>
        </div>

        {/* Neto */}
        <div
          className="flex items-center justify-between px-5 py-3.5"
          style={{ background: 'var(--color-surface-elevated)' }}
        >
          <span className="text-sm font-bold" style={{ color: 'var(--color-text-primary)' }}>Neto</span>
          <span
            className="text-base font-extrabold tabular"
            style={{
              color:
                summary.netResult > 0
                  ? 'var(--color-income)'
                  : summary.netResult < 0
                  ? 'var(--color-expense)'
                  : 'var(--color-text-primary)',
            }}
          >
            {summary.netResult >= 0 ? '+' : '−'}{formatCurrency(Math.abs(summary.netResult))}
          </span>
        </div>
      </div>

      {/* Nota opcional */}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="close-notes" className="section-label">
          Nota{' '}
          <span
            style={{
              color: 'var(--color-text-disabled)',
              fontWeight: 400,
              textTransform: 'none',
              letterSpacing: 0,
            }}
          >
            (opcional)
          </span>
        </label>
        <textarea
          id="close-notes"
          rows={2}
          placeholder="Anotá algo sobre la jornada..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="w-full rounded-2xl px-4 py-3 text-base resize-none outline-none"
          style={{
            background: 'var(--color-surface)',
            border: '1px solid var(--color-border)',
            color: 'var(--color-text-primary)',
          }}
        />
      </div>

      {error && (
        <p
          className="text-sm rounded-2xl px-4 py-3"
          style={{
            color: 'var(--color-expense)',
            background: 'var(--color-expense-soft)',
            border: '1px solid var(--color-expense-border)',
          }}
          role="alert"
        >
          {error}
        </p>
      )}

      <div className="flex flex-col gap-3 pt-1 pb-2">
        <Button variant="primary" size="xl" fullWidth onClick={handleClose} loading={submitting}>
          Cerrar jornada
        </Button>
        <Button variant="ghost" size="md" fullWidth onClick={onCancel} disabled={submitting}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}
