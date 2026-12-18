import type { PaymentMethodBreakdown, PaymentMethodItem } from '@/types';
import { formatCurrency } from '@/lib/format';

interface Props {
  data: PaymentMethodBreakdown;
}

export default function PaymentBreakdownCard({ data }: Props) {
  const { methods, incomeGrandTotal, expenseGrandTotal } = data;

  const cash = methods.find((m) => m.method === 'cash');
  const transfer = methods.find((m) => m.method === 'transfer');
  const other = methods.find((m) => m.method === 'other');
  const hasOther = Boolean(other && (other.incomeTotal > 0 || other.expenseTotal > 0));

  if (incomeGrandTotal === 0 && expenseGrandTotal === 0) {
    return (
      <p className="text-xs text-center py-4" style={{ color: 'var(--color-text-muted)' }}>
        Sin movimientos en este período.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Grid Efectivo / Transferencia */}
      <div className="grid grid-cols-2 gap-3">
        {cash && (
          <MethodDetailCard
            icon="💵"
            item={cash}
            incomeGrandTotal={incomeGrandTotal}
            expenseGrandTotal={expenseGrandTotal}
            accentColor="var(--color-text-primary)"
            bg="var(--color-surface-elevated)"
            border="var(--color-border-subtle)"
          />
        )}
        {transfer && (
          <MethodDetailCard
            icon="📱"
            item={transfer}
            incomeGrandTotal={incomeGrandTotal}
            expenseGrandTotal={expenseGrandTotal}
            accentColor="var(--color-transfer)"
            bg="var(--color-transfer-softer)"
            border="var(--color-transfer-border)"
          />
        )}
      </div>

      {/* Otro método (si tiene movimientos) */}
      {hasOther && other && (
        <MethodDetailCard
          icon="💳"
          item={other}
          incomeGrandTotal={incomeGrandTotal}
          expenseGrandTotal={expenseGrandTotal}
          accentColor="var(--color-text-secondary)"
          bg="var(--color-surface-elevated)"
          border="var(--color-border-subtle)"
        />
      )}

      {/* Barra proporción de ingresos */}
      {cash && transfer && incomeGrandTotal > 0 && (
        <div>
          <p className="section-label mb-1.5">Proporción de ingresos</p>
          <div
            className="w-full rounded-full overflow-hidden flex"
            style={{ height: '8px', background: 'var(--color-surface-elevated)' }}
            role="img"
            aria-label={`Efectivo ${cash.incomePercentage}%, Transferencia ${transfer.incomePercentage}%`}
          >
            <div
              style={{
                width: `${cash.incomePercentage}%`,
                background: 'var(--color-text-tertiary)',
              }}
            />
            <div
              style={{
                width: `${transfer.incomePercentage}%`,
                background: 'var(--color-transfer)',
              }}
            />
            {other && other.incomePercentage > 0 && (
              <div
                style={{
                  width: `${other.incomePercentage}%`,
                  background: 'var(--color-warning)',
                }}
              />
            )}
          </div>
          <div className="flex justify-between mt-1 text-xs" style={{ color: 'var(--color-text-muted)' }}>
            <span>Efectivo {cash.incomePercentage}%</span>
            <span style={{ color: 'var(--color-transfer)' }}>Transfer. {transfer.incomePercentage}%</span>
          </div>
        </div>
      )}
    </div>
  );
}

function MethodDetailCard({
  icon,
  item,
  incomeGrandTotal,
  expenseGrandTotal,
  accentColor,
  bg,
  border,
}: {
  icon: string;
  item: PaymentMethodItem;
  incomeGrandTotal: number;
  expenseGrandTotal: number;
  accentColor: string;
  bg: string;
  border: string;
}) {
  const net = item.incomeTotal - item.expenseTotal;
  const netColor =
    net > 0 ? 'var(--color-income)' : net < 0 ? 'var(--color-expense)' : 'var(--color-text-primary)';
  const expensePercentage =
    expenseGrandTotal > 0 ? Math.round((item.expenseTotal / expenseGrandTotal) * 100) : 0;

  return (
    <div
      className="rounded-2xl px-3.5 py-3 flex flex-col gap-1.5"
      style={{ background: bg, border: `1px solid ${border}` }}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="section-label flex items-center gap-1" style={{ color: accentColor }}>
          <span aria-hidden="true">{icon}</span>
          <span>{item.label}</span>
        </span>
      </div>

      <p className="text-lg font-extrabold tabular" style={{ color: netColor }}>
        {net > 0 ? '+' : net < 0 ? '−' : ''}{formatCurrency(Math.abs(net))}
      </p>

      <div className="flex items-center justify-between text-xs pt-1 border-t" style={{ borderColor: 'var(--color-border-subtle)' }}>
        <span style={{ color: 'var(--color-text-muted)' }}>
          Ing. {incomeGrandTotal > 0 ? `(${item.incomePercentage}%)` : ''}
        </span>
        <span className="tabular font-bold" style={{ color: 'var(--color-income)' }}>
          +{formatCurrency(item.incomeTotal)}
        </span>
      </div>

      <div className="flex items-center justify-between text-xs">
        <span style={{ color: 'var(--color-text-muted)' }}>
          Gst. {expenseGrandTotal > 0 ? `(${expensePercentage}%)` : ''}
        </span>
        <span className="tabular font-bold" style={{ color: 'var(--color-expense)' }}>
          −{formatCurrency(item.expenseTotal)}
        </span>
      </div>
    </div>
  );
}
