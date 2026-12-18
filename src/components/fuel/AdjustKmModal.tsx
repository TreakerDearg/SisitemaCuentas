'use client';

import { useState } from 'react';
import type { Transaction, WorkSession } from '@/types';
import { adjustSession, updateTransaction } from '@/lib/api';
import { formatCurrency, formatKm, parseKm } from '@/lib/format';
import Button from '@/components/ui/Button';

interface AdjustKmModalProps {
  session: WorkSession;
  latestFuelTx?: Transaction | null;
  onSessionKmUpdated: (updatedSession: WorkSession) => void;
  onTransactionKmUpdated: (updatedTx: Transaction) => void;
  onCancel: () => void;
}

type TargetMode = 'fuel' | 'initial';

export default function AdjustKmModal({
  session,
  latestFuelTx,
  onSessionKmUpdated,
  onTransactionKmUpdated,
  onCancel,
}: AdjustKmModalProps) {
  const hasFuelTx = Boolean(latestFuelTx);
  const [target, setTarget] = useState<TargetMode>(hasFuelTx ? 'fuel' : 'initial');

  const currentReferenceKm =
    target === 'fuel' && latestFuelTx
      ? (latestFuelTx.km ?? session.initialKm)
      : session.initialKm;

  const [kmInput, setKmInput] = useState(String(currentReferenceKm));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  function switchTarget(next: TargetMode) {
    setTarget(next);
    setError('');
    if (next === 'fuel' && latestFuelTx) {
      setKmInput(String(latestFuelTx.km ?? session.initialKm));
    } else {
      setKmInput(String(session.initialKm));
    }
  }

  const parsedKm = parseKm(kmInput);
  const diff = !isNaN(parsedKm) ? Math.abs(parsedKm - currentReferenceKm) : 0;
  const isLargeJump = !isNaN(parsedKm) && diff > 1500;

  async function handleSave() {
    if (isNaN(parsedKm) || parsedKm < 0) {
      setError('Ingresá un kilometraje válido (0 o mayor).');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      if (target === 'fuel' && latestFuelTx) {
        const updatedTx = await updateTransaction(latestFuelTx._id, { km: parsedKm });
        onTransactionKmUpdated(updatedTx);
      } else {
        const updatedSession = await adjustSession(session._id, { initialKm: parsedKm });
        onSessionKmUpdated(updatedSession);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo ajustar el odómetro. Intentá nuevamente.');
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-5 px-5 py-5 animate-fade-in">
      <div>
        <div className="flex items-center gap-2 mb-1">
          <span className="text-xl">✏️</span>
          <h2 className="text-xl font-extrabold" style={{ color: 'var(--color-text-primary)' }}>
            Ajustar odómetro
          </h2>
        </div>
        <p className="text-xs font-medium" style={{ color: 'var(--color-text-secondary)' }}>
          Corregí un kilometraje mal cargado sin tener que borrar tus movimientos.
        </p>
      </div>

      {/* Selector de qué KM corregir */}
      {hasFuelTx && latestFuelTx && (
        <div className="flex flex-col gap-1.5">
          <span className="section-label">¿Qué kilometraje querés corregir?</span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => switchTarget('fuel')}
              className="rounded-2xl p-3 text-left transition-all cursor-pointer"
              style={{
                background: target === 'fuel' ? 'var(--color-accent-soft)' : 'var(--color-surface)',
                border: target === 'fuel' ? '1.5px solid var(--color-accent)' : '1.5px solid var(--color-border)',
              }}
            >
              <p className="text-xs font-bold" style={{ color: target === 'fuel' ? 'var(--color-accent)' : 'var(--color-text-primary)' }}>
                ⛽ Última carga
              </p>
              <p className="text-xs mt-0.5 tabular" style={{ color: 'var(--color-text-muted)' }}>
                {formatCurrency(latestFuelTx.amount)} · {latestFuelTx.km ? `${formatKm(latestFuelTx.km)} km` : 'Sin KM'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => switchTarget('initial')}
              className="rounded-2xl p-3 text-left transition-all cursor-pointer"
              style={{
                background: target === 'initial' ? 'var(--color-accent-soft)' : 'var(--color-surface)',
                border: target === 'initial' ? '1.5px solid var(--color-accent)' : '1.5px solid var(--color-border)',
              }}
            >
              <p className="text-xs font-bold" style={{ color: target === 'initial' ? 'var(--color-accent)' : 'var(--color-text-primary)' }}>
                🚗 KM inicial
              </p>
              <p className="text-xs mt-0.5 tabular" style={{ color: 'var(--color-text-muted)' }}>
                Actual: {formatKm(session.initialKm)} km
              </p>
            </button>
          </div>
        </div>
      )}

      {/* Input KM corregido */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <label htmlFor="adjust-km-input" className="section-label">
            {target === 'fuel' ? 'Odómetro corregido de la carga' : 'Odómetro inicial corregido'}
          </label>
          <span className="text-xs font-semibold tabular" style={{ color: 'var(--color-text-muted)' }}>
            Antes: {formatKm(currentReferenceKm)} km
          </span>
        </div>

        <div
          className="flex items-center rounded-2xl px-4 gap-2"
          style={{
            background: 'var(--color-surface)',
            border: '1.5px solid var(--color-border)',
            minHeight: '62px',
          }}
        >
          <input
            id="adjust-km-input"
            type="text"
            inputMode="numeric"
            placeholder={String(currentReferenceKm)}
            value={kmInput}
            onChange={(e) => {
              setKmInput(e.target.value);
              setError('');
            }}
            className="flex-1 bg-transparent text-3xl font-extrabold outline-none tabular"
            style={{ color: 'var(--color-text-primary)' }}
            autoFocus
          />
          <span className="text-base font-bold select-none" style={{ color: 'var(--color-text-tertiary)' }}>
            km
          </span>
        </div>

        {isLargeJump && (
          <p
            className="text-xs rounded-xl px-3 py-2 font-semibold"
            style={{
              background: 'var(--color-warning-softer)',
              color: 'var(--color-warning)',
              border: '1px solid var(--color-warning-border)',
            }}
          >
            ⚠ La diferencia respecto al valor anterior es de {formatKm(diff)} km. Verificá que no falte o sobre un dígito.
          </p>
        )}
      </div>

      {error && (
        <p
          className="text-xs rounded-xl p-3 font-semibold"
          style={{
            background: 'var(--color-expense-soft)',
            color: 'var(--color-expense)',
            border: '1px solid var(--color-expense-border)',
          }}
          role="alert"
        >
          {error}
        </p>
      )}

      <div className="flex flex-col gap-2.5 pt-1">
        <Button
          variant="primary"
          size="xl"
          fullWidth
          loading={submitting}
          onClick={handleSave}
          className="font-bold"
        >
          Guardar odómetro →
        </Button>
        <Button
          variant="ghost"
          size="md"
          fullWidth
          disabled={submitting}
          onClick={onCancel}
        >
          Cancelar
        </Button>
      </div>
    </div>
  );
}
