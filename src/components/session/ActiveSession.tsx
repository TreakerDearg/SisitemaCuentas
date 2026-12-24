'use client';

import { useState, useEffect, useCallback } from 'react';
import type { ActiveSessionData, Transaction, WorkSession } from '@/types';
import { formatCurrency, formatKm, formatTime, formatDateShort } from '@/lib/format';
import Button from '@/components/ui/Button';
import BottomSheet from '@/components/ui/BottomSheet';
import IncomeForm from '@/components/transactions/IncomeForm';
import ExpenseForm from '@/components/transactions/ExpenseForm';
import TransactionList from '@/components/transactions/TransactionList';
import TransactionDetail from '@/components/transactions/TransactionDetail';
import CloseSessionForm from './CloseSessionForm';
import FuelKmModal from '@/components/fuel/FuelKmModal';
import AdjustKmModal from '@/components/fuel/AdjustKmModal';
import Toast, { ToastType } from '@/components/ui/Toast';
import ThemeToggle from '@/components/ui/ThemeToggle';
import Link from 'next/link';
import { adjustSessionCash, closeSession } from '@/lib/api';

interface ActiveSessionProps {
  data: ActiveSessionData;
  onDataChange: (data: ActiveSessionData) => void;
  onSessionClosed: (session: WorkSession, actualCash: number) => void;
}

type Sheet = 'income' | 'expense' | 'fuel' | 'adjust-km' | 'close' | 'detail' | 'adjustCash' | null;
interface ToastState { message: string; type: ToastType; }

export default function ActiveSession({ data, onDataChange, onSessionClosed }: ActiveSessionProps) {
  const { session, transactions, summary } = data;
  const [activeSheet, setActiveSheet] = useState<Sheet>(null);
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [txFilter, setTxFilter] = useState<'all' | 'fuel'>('all');
  const [toast, setToast] = useState<ToastState | null>(null);
  const [cashAdjustedAt, setCashAdjustedAt] = useState<Date | null>(null);

  const vehicleName =
    typeof session.vehicleId === 'object' && session.vehicleId !== null
      ? (session.vehicleId as { name?: string }).name ?? ''
      : '';

  // Midnight auto-close timer
  const handleAutomaticClose = useCallback(async () => {
    try {
      const closed = await closeSession(session._id, { notes: 'Cierre automático' });
      onSessionClosed(closed, summary.expectedCash);
    } catch {
      // If the cron already closed the session, closeSession returns 200 (idempotent) — no error to handle
    }
  }, [session._id, summary.expectedCash, onSessionClosed]);

  useEffect(() => {
    const msUntilMidnight = new Date().setHours(24, 0, 0, 0) - Date.now();
    const timer = setTimeout(handleAutomaticClose, msUntilMidnight);
    return () => clearTimeout(timer);
  }, [handleAutomaticClose]);

  // Odómetro más reciente: última transacción con KM o KM inicial
  const latestKm =
    transactions.find((t) => t.km && t.km > 0)?.km ??
    session.finalKm ??
    session.initialKm;

  const currentDistance = latestKm > session.initialKm ? latestKm - session.initialKm : 0;

  function showToast(message: string, type: ToastType = 'success') {
    setToast({ message, type });
  }

  function closeAllSheets() {
    setActiveSheet(null);
    setSelectedTx(null);
  }

  function handleTransactionSaved(tx: Transaction) {
    const next = [tx, ...transactions];
    onDataChange(recalculate(data, next));
    closeAllSheets();
    showToast(tx.type === 'income' ? 'Ingreso registrado' : 'Gasto registrado',
      tx.type === 'income' ? 'success' : 'info');
  }

  function handleFuelSaved(tx: Transaction, newKm: number) {
    const next = [tx, ...transactions];
    const updated = recalculate(data, next);
    updated.session.finalKm = newKm;
    onDataChange(updated);
    closeAllSheets();
    showToast(`Carga registrada · Odómetro: ${formatKm(newKm)} km`, 'success');
  }

  function handleTransactionUpdated(updated: Transaction) {
    const next = transactions.map((t) => (t._id === updated._id ? updated : t));
    const recalculated = recalculate(data, next);
    if (updated.km !== undefined) {
      const topFuelWithKm = next.find((t) => t.km && t.km > 0);
      recalculated.session = {
        ...recalculated.session,
        finalKm: topFuelWithKm?.km ?? recalculated.session.initialKm,
      };
    }
    onDataChange(recalculated);
    closeAllSheets();
    showToast('Movimiento actualizado');
  }

  function handleSessionKmUpdated(updatedSession: WorkSession) {
    const nextData: ActiveSessionData = {
      ...data,
      session: { ...data.session, ...updatedSession },
    };
    onDataChange(recalculate(nextData, transactions));
    closeAllSheets();
    showToast(`KM inicial ajustado a ${formatKm(updatedSession.initialKm)} km`, 'success');
  }

  function handleTransactionDeleted(id: string) {
    const next = transactions.filter((t) => t._id !== id);
    const recalculated = recalculate(data, next);
    const topFuelWithKm = next.find((t) => t.km && t.km > 0);
    recalculated.session = {
      ...recalculated.session,
      finalKm: topFuelWithKm?.km ?? recalculated.session.initialKm,
    };
    onDataChange(recalculated);
    closeAllSheets();
    showToast('Movimiento eliminado', 'info');
  }

  const netColor =
    summary.netResult > 0
      ? 'var(--color-income)'
      : summary.netResult < 0
        ? 'var(--color-expense)'
        : 'var(--color-text-primary)';

  // Filtrado de movimientos
  const fuelTransactions = transactions.filter((t) => {
    const catName = t.category?.name ?? '';
    return /combustible|nafta|gnc|gas/i.test(catName) || /combustible/i.test(t.description ?? '');
  });

  const displayedTransactions = txFilter === 'fuel' ? fuelTransactions : transactions;

  return (
    <div className="min-h-screen pb-20" style={{ background: 'var(--color-background)' }}>

      {/* ── HEADER SUPERIOR COMPACTO ── */}
      <header
        className="sticky top-0 z-20 px-4 backdrop-blur-md"
        style={{
          background: 'var(--color-surface)',
          borderBottom: '1px solid var(--color-border)',
          boxShadow: 'var(--shadow-sm)',
        }}
      >
        <div className="max-w-md mx-auto flex items-center justify-between py-2.5">
          <div className="flex items-center gap-2">
            <span className="badge-active">
              <span
                className="w-2 h-2 rounded-full animate-pulse-soft"
                style={{ background: 'var(--color-income)' }}
                aria-hidden="true"
              />
              En jornada
            </span>
            <span className="text-xs font-semibold" style={{ color: 'var(--color-text-muted)' }}>
              {formatTime(session.startTime)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {vehicleName && (
              <span
                className="text-xs font-bold px-2 py-1 rounded-xl max-w-[90px] truncate"
                style={{
                  background: 'var(--color-surface-elevated)',
                  color: 'var(--color-text-secondary)',
                  border: '1px solid var(--color-border)',
                }}
              >
                🚗 {vehicleName}
              </span>
            )}

            <button
              type="button"
              onClick={() => setActiveSheet('close')}
              className="text-xs font-bold px-2.5 py-1.5 rounded-xl transition-all cursor-pointer flex items-center gap-1 active:scale-95"
              style={{
                background: 'var(--color-surface-elevated)',
                border: '1px solid var(--color-border)',
                color: 'var(--color-text-primary)',
              }}
              title="Cerrar jornada"
            >
              <span>🔒</span>
              <span>Cerrar</span>
            </button>

            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* ── CUERPO PRINCIPAL DEL COCKPIT ── */}
      <main className="max-w-md mx-auto px-4 py-4 flex flex-col gap-4">

        {/* ── 1. COCKPIT UNIFICADO DE CAJA & RESULTADO (Todo visible en 1 vistazo) ── */}
        <section
          className="rounded-3xl p-5 flex flex-col gap-3.5 shadow-md"
          style={{
            background: 'var(--color-surface)',
            border: '1.5px solid var(--color-border)',
          }}
          aria-label="Panel de Control de Caja"
        >
          {/* ── MÉTRICA HERO: Dinero total en caja ── */}
          <div className="flex flex-col gap-1">
            <p className="section-label">💵 Dinero total</p>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                {!cashAdjustedAt && (
                  <span className="text-xs font-medium tabular" style={{ color: 'var(--color-text-muted)' }}>~</span>
                )}
                <p className="text-4xl font-extrabold tabular tracking-tight" style={{ color: 'var(--color-text-primary)' }}>
                  {formatCurrency(summary.expectedCash)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSheet('adjustCash')}
                className="flex items-center justify-center w-8 h-8 rounded-xl transition-all active:scale-95 cursor-pointer flex-shrink-0"
                style={{
                  background: 'var(--color-surface-elevated)',
                  border: '1px solid var(--color-border)',
                  color: 'var(--color-accent)',
                }}
                title="Ajustar dinero en caja"
                aria-label="Ajustar dinero en caja"
              >
                <PencilIcon size={14} />
              </button>
            </div>
            <p className="text-xs font-medium" style={{ color: 'var(--color-text-muted)' }}>
              {cashAdjustedAt
                ? `ajustado ${formatTime(cashAdjustedAt.toISOString())} · inicio: ${formatCurrency(session.initialCash)}`
                : `~estimado · inicio: ${formatCurrency(session.initialCash)}`}
            </p>
          </div>

          {/* ── FILA SECUNDARIA: Generado hoy ── */}
          <div
            className="flex items-center justify-between px-3.5 py-2.5 rounded-2xl"
            style={{
              background: 'var(--color-surface-elevated)',
              border: '1px solid var(--color-border-subtle)',
            }}
          >
            <span className="text-sm font-semibold" style={{ color: 'var(--color-text-secondary)' }}>
              Generado hoy
            </span>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5">
                {(() => {
                  const cashNet = summary.cashIncome - summary.cashExpense;
                  return (
                    <span className="text-xs font-bold tabular" style={{ color: 'var(--color-text-muted)' }}>
                      💵 <span style={{ color: cashNet >= 0 ? 'var(--color-income)' : 'var(--color-expense)' }}>
                        {cashNet >= 0 ? '+' : '−'}{formatCurrency(Math.abs(cashNet))}
                      </span>
                    </span>
                  );
                })()}
                {(() => {
                  const transferNet = summary.transferIncome - summary.transferExpense;
                  return (
                    <span className="text-xs font-bold tabular" style={{ color: 'var(--color-text-muted)' }}>
                      📱 <span style={{ color: transferNet >= 0 ? 'var(--color-income)' : 'var(--color-expense)' }}>
                        {transferNet >= 0 ? '+' : '−'}{formatCurrency(Math.abs(transferNet))}
                      </span>
                    </span>
                  );
                })()}
              </div>
              <span className="text-base font-extrabold tabular" style={{ color: netColor }}>
                {summary.netResult >= 0 ? '+' : '−'}{formatCurrency(Math.abs(summary.netResult))}
              </span>
            </div>
          </div>

          {/* ── Sub-barra de Resumen Rápido ── */}
          <div
            className="flex items-center justify-between px-3.5 py-2 rounded-2xl text-xs font-bold"
            style={{
              background: 'var(--color-surface-elevated)',
              border: '1px solid var(--color-border-subtle)',
            }}
          >
            <div className="flex items-center gap-1.5">
              <span style={{ color: 'var(--color-income)' }}>▲</span>
              <span style={{ color: 'var(--color-text-secondary)' }}>Ingresos:</span>
              <span className="tabular font-extrabold" style={{ color: 'var(--color-income)' }}>
                +{formatCurrency(summary.totalIncome)}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <span style={{ color: 'var(--color-expense)' }}>▼</span>
              <span style={{ color: 'var(--color-text-secondary)' }}>Gastos:</span>
              <span className="tabular font-extrabold" style={{ color: 'var(--color-expense)' }}>
                −{formatCurrency(summary.totalExpense)}
              </span>
            </div>
          </div>

          {/* Desglose por método de pago: Efectivo vs Transferencia */}
          <div className="grid grid-cols-2 gap-2.5">
            <MethodBreakdownBox
              icon="💵"
              label="Efectivo"
              income={summary.cashIncome}
              expense={summary.cashExpense}
              accentColor="var(--color-text-primary)"
            />
            <MethodBreakdownBox
              icon="📱"
              label="Transferencia"
              income={summary.transferIncome}
              expense={summary.transferExpense}
              accentColor="var(--color-transfer)"
            />
          </div>

          {(summary.totalIncome - summary.cashIncome - summary.transferIncome > 0 ||
            summary.totalExpense - summary.cashExpense - summary.transferExpense > 0) && (
            <MethodBreakdownBox
              icon="💳"
              label="Otro método"
              income={summary.totalIncome - summary.cashIncome - summary.transferIncome}
              expense={summary.totalExpense - summary.cashExpense - summary.transferExpense}
              accentColor="var(--color-text-secondary)"
            />
          )}
        </section>

        {/* ── 2. BOTONERA DE ACCIÓN ERGONÓMICA (3 Botones principales) ── */}
        <div className="grid grid-cols-3 gap-2.5">
          {/* Ingreso */}
          <button
            type="button"
            onClick={() => setActiveSheet('income')}
            className="flex flex-col items-center justify-center gap-1.5 rounded-2xl py-3.5 px-2 cursor-pointer active:scale-95 transition-all text-white font-extrabold shadow-sm"
            style={{
              background: 'var(--color-income-solid)',
              boxShadow: 'var(--shadow-income)',
            }}
          >
            <div className="w-8 h-8 rounded-full flex items-center justify-center bg-white/20">
              <ArrowUpIcon color="#FFFFFF" size={18} />
            </div>
            <span className="text-sm">+ Ingreso</span>
          </button>

          {/* Gasto */}
          <button
            type="button"
            onClick={() => setActiveSheet('expense')}
            className="flex flex-col items-center justify-center gap-1.5 rounded-2xl py-3.5 px-2 cursor-pointer active:scale-95 transition-all text-white font-extrabold shadow-sm"
            style={{
              background: 'var(--color-expense-solid)',
              boxShadow: 'var(--shadow-expense)',
            }}
          >
            <div className="w-8 h-8 rounded-full flex items-center justify-center bg-white/20">
              <ArrowDownIcon color="#FFFFFF" size={18} />
            </div>
            <span className="text-sm">− Gasto</span>
          </button>

          {/* Cargar Combustible & KM */}
          <button
            type="button"
            onClick={() => setActiveSheet('fuel')}
            className="flex flex-col items-center justify-center gap-1.5 rounded-2xl py-3.5 px-2 cursor-pointer active:scale-95 transition-all text-white font-extrabold shadow-sm"
            style={{
              background: '#D97706', // Ámbar combustible
              boxShadow: '0 4px 12px rgba(217, 119, 6, 0.35)',
            }}
          >
            <div className="w-8 h-8 rounded-full flex items-center justify-center bg-white/20 text-base">
              ⛽
            </div>
            <span className="text-sm">Cargar KM</span>
          </button>
        </div>

        {/* ── 3. TIRA DE ODÓMETRO & AVANCE DEL TURNO ── */}
        <div
          className="rounded-2xl px-4 py-3 flex items-center justify-between"
          style={{
            background: 'var(--color-surface)',
            border: '1px solid var(--color-border)',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          <div className="flex items-center gap-2.5">
            <span className="text-lg">🚗</span>
            <div>
              <p className="text-xs font-semibold" style={{ color: 'var(--color-text-muted)' }}>
                Odómetro del vehículo
              </p>
              <p className="text-base font-extrabold tabular" style={{ color: 'var(--color-text-primary)' }}>
                {formatKm(latestKm)} km
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {currentDistance > 0 ? (
              <span
                className="text-xs font-extrabold px-2.5 py-1 rounded-xl tabular"
                style={{
                  background: 'var(--color-income-soft)',
                  color: 'var(--color-income)',
                }}
              >
                +{formatKm(currentDistance)} km hoy
              </span>
            ) : (
              <span className="text-xs font-medium" style={{ color: 'var(--color-text-muted)' }}>
                Inicio: {formatKm(session.initialKm)} km
              </span>
            )}

            <button
              type="button"
              onClick={() => setActiveSheet('adjust-km')}
              className="text-xs font-bold px-2.5 py-1.5 rounded-xl transition-all cursor-pointer active:scale-95"
              style={{
                background: 'var(--color-surface-elevated)',
                color: 'var(--color-accent)',
                border: '1px solid var(--color-border)',
              }}
              title="Corregir kilometraje"
            >
              ✏️ Ajustar
            </button>
          </div>
        </div>

        {/* ── 4. MOVIMIENTOS Y CARGAS DE LA JORNADA ── */}
        <section className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTxFilter('all')}
                className="text-xs font-bold px-3 py-1.5 rounded-xl transition-all cursor-pointer"
                style={{
                  background: txFilter === 'all' ? 'var(--color-accent)' : 'var(--color-surface)',
                  color: txFilter === 'all' ? '#FFFFFF' : 'var(--color-text-secondary)',
                  border: '1px solid var(--color-border)',
                }}
              >
                Todos ({transactions.length})
              </button>

              <button
                type="button"
                onClick={() => setTxFilter('fuel')}
                className="text-xs font-bold px-3 py-1.5 rounded-xl transition-all cursor-pointer flex items-center gap-1"
                style={{
                  background: txFilter === 'fuel' ? 'var(--color-accent)' : 'var(--color-surface)',
                  color: txFilter === 'fuel' ? '#FFFFFF' : 'var(--color-text-secondary)',
                  border: '1px solid var(--color-border)',
                }}
              >
                <span>⛽ Combustible</span>
                <span>({fuelTransactions.length})</span>
              </button>
            </div>

            <Link
              href="/combustible"
              className="text-xs font-semibold hover:underline"
              style={{ color: 'var(--color-accent)' }}
            >
              Ver rendimiento →
            </Link>
          </div>

          <TransactionList
            transactions={displayedTransactions}
            sessionOpen
            onSelect={(tx) => {
              setSelectedTx(tx);
              setActiveSheet('detail');
            }}
          />
        </section>

        {/* ── 5. CIERRE DE JORNADA AL FINAL NATURAL DEL CONTENIDO ── */}
        <section className="pt-2 pb-6">
          <Button
            variant="outline"
            size="xl"
            fullWidth
            onClick={() => setActiveSheet('close')}
            className="font-bold py-4 text-base shadow-sm"
            style={{
              borderColor: 'var(--color-border)',
              background: 'var(--color-surface)',
              color: 'var(--color-text-primary)',
            }}
          >
            🔒 Finalizar jornada de trabajo
          </Button>
          <p className="text-xs text-center mt-2 font-medium" style={{ color: 'var(--color-text-muted)' }}>
            Completá el odómetro final y efectivo real para ver tu balance
          </p>
        </section>

      </main>

      {/* ── BOTTOM SHEETS ── */}
      <BottomSheet open={activeSheet === 'income'} onClose={closeAllSheets} title="Nuevo ingreso">
        <IncomeForm sessionId={session._id} onSaved={handleTransactionSaved} onCancel={closeAllSheets} />
      </BottomSheet>

      <BottomSheet open={activeSheet === 'expense'} onClose={closeAllSheets} title="Nuevo gasto">
        <ExpenseForm sessionId={session._id} onSaved={handleTransactionSaved} onCancel={closeAllSheets} />
      </BottomSheet>

      <BottomSheet open={activeSheet === 'fuel'} onClose={closeAllSheets} title="Cargar combustible & KM">
        <FuelKmModal
          session={session}
          lastKm={latestKm}
          onSaved={handleFuelSaved}
          onCancel={closeAllSheets}
        />
      </BottomSheet>

      <BottomSheet open={activeSheet === 'adjust-km'} onClose={closeAllSheets} title="Ajustar odómetro">
        <AdjustKmModal
          session={session}
          latestFuelTx={fuelTransactions[0] ?? null}
          onSessionKmUpdated={handleSessionKmUpdated}
          onTransactionKmUpdated={handleTransactionUpdated}
          onCancel={closeAllSheets}
        />
      </BottomSheet>

      <BottomSheet
        open={activeSheet === 'detail'}
        onClose={closeAllSheets}
        title={selectedTx ? (selectedTx.type === 'income' ? 'Detalle · Ingreso' : 'Detalle · Gasto') : 'Detalle'}
      >
        {selectedTx && (
          <TransactionDetail
            transaction={selectedTx}
            sessionOpen
            onUpdated={handleTransactionUpdated}
            onDeleted={handleTransactionDeleted}
            onClose={closeAllSheets}
          />
        )}
      </BottomSheet>

      <BottomSheet open={activeSheet === 'close'} onClose={closeAllSheets} title="Cerrar jornada">
        <CloseSessionForm
          data={data}
          onClosed={(closed, actualCash) => {
            closeAllSheets();
            onSessionClosed(closed, actualCash);
          }}
          onCancel={closeAllSheets}
        />
      </BottomSheet>

      <BottomSheet open={activeSheet === 'adjustCash'} onClose={closeAllSheets} title="Ajustar efectivo en caja">
        <AdjustCashSheet
          data={data}
          onAdjusted={(updatedSession, declaredCash) => {
            const updated: ActiveSessionData = {
              ...data,
              session: { ...data.session, initialCash: updatedSession.initialCash },
            };
            onDataChange(recalculate(updated, data.transactions));
            setCashAdjustedAt(new Date());
            closeAllSheets();
            showToast(`✓ Caja ajustada a ${formatCurrency(declaredCash)}`, 'success');
          }}
          onCancel={closeAllSheets}
        />
      </BottomSheet>

      {toast && (
        <Toast message={toast.message} type={toast.type} onDismiss={() => setToast(null)} />
      )}
    </div>
  );
}

function MethodBreakdownBox({
  icon,
  label,
  income,
  expense,
  accentColor,
}: {
  icon: string;
  label: string;
  income: number;
  expense: number;
  accentColor: string;
}) {
  const net = income - expense;
  const netDisplayColor =
    net > 0 ? 'var(--color-income)' : net < 0 ? 'var(--color-expense)' : 'var(--color-text-primary)';

  return (
    <div
      className="rounded-2xl p-3 flex flex-col gap-1.5"
      style={{
        background: 'var(--color-surface-elevated)',
        border: '1px solid var(--color-border-subtle)',
      }}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="text-xs font-bold flex items-center gap-1" style={{ color: accentColor }}>
          <span aria-hidden="true">{icon}</span>
          <span>{label}</span>
        </span>
        <span className="text-sm font-extrabold tabular" style={{ color: netDisplayColor }}>
          {net > 0 ? '+' : net < 0 ? '−' : ''}{formatCurrency(Math.abs(net))}
        </span>
      </div>

      <div className="flex items-center justify-between text-xs pt-1 border-t" style={{ borderColor: 'var(--color-border-subtle)' }}>
        <span style={{ color: 'var(--color-text-muted)' }}>Ingresos</span>
        <span className="tabular font-bold" style={{ color: 'var(--color-income)' }}>
          +{formatCurrency(income)}
        </span>
      </div>

      <div className="flex items-center justify-between text-xs">
        <span style={{ color: 'var(--color-text-muted)' }}>Gastos</span>
        <span className="tabular font-bold" style={{ color: 'var(--color-expense)' }}>
          −{formatCurrency(expense)}
        </span>
      </div>
    </div>
  );
}

function recalculate(data: ActiveSessionData, transactions: Transaction[]): ActiveSessionData {
  const totalIncome = transactions.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const totalExpense = transactions.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  const cashIncome = transactions.filter((t) => t.type === 'income' && t.paymentMethod === 'cash').reduce((s, t) => s + t.amount, 0);
  const cashExpense = transactions.filter((t) => t.type === 'expense' && t.paymentMethod === 'cash').reduce((s, t) => s + t.amount, 0);
  const transferIncome = transactions.filter((t) => t.type === 'income' && t.paymentMethod === 'transfer').reduce((s, t) => s + t.amount, 0);
  const transferExpense = transactions.filter((t) => t.type === 'expense' && t.paymentMethod === 'transfer').reduce((s, t) => s + t.amount, 0);
  return {
    ...data,
    transactions,
    summary: {
      totalIncome,
      totalExpense,
      netResult: totalIncome - totalExpense,
      cashIncome,
      cashExpense,
      expectedCash: data.session.initialCash + cashIncome - cashExpense,
      transferIncome,
      transferExpense,
      distance: data.summary.distance,
    },
  };
}

function ArrowUpIcon({ color = 'currentColor', size = 18 }: { color?: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 19V5M5 12l7-7 7 7" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ArrowDownIcon({ color = 'currentColor', size = 18 }: { color?: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 5v14M19 12l-7 7-7-7" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// ── AdjustCashSheet ────────────────────────────────────────────────────────────
// Formulario para declarar cuánto efectivo hay realmente en caja.
// Ajusta initialCash en la BD para que expectedCash coincida con lo declarado.

interface AdjustCashSheetProps {
  data: ActiveSessionData;
  onAdjusted: (updatedSession: WorkSession, declaredCash: number) => void;
  onCancel: () => void;
}

function AdjustCashSheet({ data, onAdjusted, onCancel }: AdjustCashSheetProps) {
  const { session, summary } = data;
  const [value, setValue] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const parsed = value !== '' ? parseFloat(value.replace(',', '.')) : null;
  const diff = parsed !== null && !isNaN(parsed) ? parsed - summary.expectedCash : null;

  const diffColor =
    diff === null
      ? 'var(--color-text-muted)'
      : diff === 0
      ? 'var(--color-income)'
      : diff > 0
      ? 'var(--color-income)'
      : 'var(--color-warning)';

  async function handleConfirm() {
    if (parsed === null || isNaN(parsed) || parsed < 0) {
      setError('Ingresá un monto válido.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const updated = await adjustSessionCash(session._id, parsed);
      onAdjusted(updated, parsed);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo ajustar la caja. Intentá nuevamente.');
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-5 px-5 py-6">
      {/* Contexto: qué tiene el sistema ahora */}
      <div
        className="flex items-center justify-between px-4 py-3 rounded-2xl"
        style={{
          background: 'var(--color-surface-elevated)',
          border: '1px solid var(--color-border-subtle)',
        }}
      >
        <span className="text-sm font-medium" style={{ color: 'var(--color-text-secondary)' }}>
          Dinero total estimado por el sistema
        </span>
        <span className="text-sm font-extrabold tabular" style={{ color: 'var(--color-text-primary)' }}>
          {formatCurrency(summary.expectedCash)}
        </span>
      </div>

      {/* Input del monto real */}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="adjust-cash-input" className="section-label">
          ¿Cuánto tenés en total ahora?
        </label>
        <div
          className="flex items-center rounded-2xl px-4 gap-2"
          style={{
            background: 'var(--color-surface)',
            border: error ? '1px solid var(--color-expense)' : '1px solid var(--color-border)',
            minHeight: '64px',
          }}
        >
          <span className="text-2xl font-light" style={{ color: 'var(--color-text-muted)' }}>$</span>
          <input
            id="adjust-cash-input"
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            placeholder={String(Math.round(summary.expectedCash))}
            value={value}
            onChange={(e) => { setValue(e.target.value); setError(''); }}
            className="flex-1 bg-transparent text-3xl font-bold outline-none tabular"
            style={{ color: 'var(--color-text-primary)' }}
            autoFocus
            aria-label="Efectivo real en caja"
          />
        </div>
        {error && (
          <p className="text-xs" style={{ color: 'var(--color-expense)' }} role="alert">{error}</p>
        )}
      </div>

      {/* Preview diferencia en tiempo real */}
      {diff !== null && (
        <div
          className="flex items-center justify-between px-4 py-2.5 rounded-2xl"
          style={{
            background: diff === 0 ? 'var(--color-income-softer)' : 'var(--color-warning-softer)',
            border: `1px solid ${diff === 0 ? 'var(--color-income-border)' : 'var(--color-warning-border)'}`,
          }}
        >
          <span className="text-xs font-medium" style={{ color: diffColor }}>
            {diff === 0 ? '✓ Coincide con el estimado' : diff > 0 ? '↑ Más de lo estimado' : '↓ Menos de lo estimado'}
          </span>
          {diff !== 0 && (
            <span className="text-xs font-bold tabular" style={{ color: diffColor }}>
              {diff > 0 ? '+' : ''}{formatCurrency(diff)}
            </span>
          )}
        </div>
      )}

      {/* Explicación */}
      <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
        Al confirmar, el sistema ajusta el saldo base para que el efectivo en mano refleje exactamente lo que contás. Los movimientos registrados no cambian.
      </p>

      <div className="flex flex-col gap-3 pt-1 pb-2">
        <Button
          variant="primary"
          size="xl"
          fullWidth
          onClick={handleConfirm}
          loading={submitting}
          disabled={parsed === null || isNaN(parsed) || parsed < 0}
        >
          Confirmar ajuste
        </Button>
        <Button variant="ghost" size="md" fullWidth onClick={onCancel} disabled={submitting}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}

function PencilIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"
        stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
      />
      <path
        d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"
        stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
      />
    </svg>
  );
}
