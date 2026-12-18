import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import WorkSession from '@/models/WorkSession';
import Transaction from '@/models/Transaction';
import { calculateSessionSummary } from '@/lib/calculations';
// Necesario para que Mongoose pueda resolver populate('category') en serverless
import '@/models/ExpenseCategory';

// PATCH /api/sessions/:id — Ajustar initialCash y/o initialKm de una sesión abierta
// Body:
//   - actualCash?: number — recalcula initialCash para que expectedCash === actualCash
//   - initialKm?: number — corrige el odómetro inicial de la jornada abierta
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connectDB();

    const { id } = await params;
    const body = await request.json();
    const { actualCash, initialKm } = body;

    const hasCash = actualCash !== undefined && actualCash !== null;
    const hasKm = initialKm !== undefined && initialKm !== null;

    if (!hasCash && !hasKm) {
      return NextResponse.json(
        { success: false, error: 'Indicá actualCash o initialKm para ajustar la jornada.' },
        { status: 400 }
      );
    }

    if (hasCash && (typeof actualCash !== 'number' || isNaN(actualCash) || actualCash < 0)) {
      return NextResponse.json(
        { success: false, error: 'El monto debe ser un número válido mayor o igual a 0.' },
        { status: 400 }
      );
    }

    if (hasKm && (typeof initialKm !== 'number' || isNaN(initialKm) || initialKm < 0)) {
      return NextResponse.json(
        { success: false, error: 'El kilometraje inicial debe ser un número válido mayor o igual a 0.' },
        { status: 400 }
      );
    }

    const session = await WorkSession.findById(id);
    if (!session) {
      return NextResponse.json(
        { success: false, error: 'Jornada no encontrada.' },
        { status: 404 }
      );
    }
    if (session.status !== 'open') {
      return NextResponse.json(
        { success: false, error: 'Solo se puede ajustar una jornada abierta.' },
        { status: 409 }
      );
    }

    if (hasCash) {
      // Calcular cashIncome y cashExpense actuales para derivar el nuevo initialCash
      const transactions = await Transaction.find({ sessionId: session._id });
      const cashIncome = transactions
        .filter((t) => t.type === 'income' && t.paymentMethod === 'cash')
        .reduce((sum, t) => sum + t.amount, 0);
      const cashExpense = transactions
        .filter((t) => t.type === 'expense' && t.paymentMethod === 'cash')
        .reduce((sum, t) => sum + t.amount, 0);

      // newInitialCash garantiza que: newInitialCash + cashIncome - cashExpense === actualCash
      const newInitialCash = actualCash - cashIncome + cashExpense;
      if (newInitialCash < 0) {
        return NextResponse.json(
          {
            success: false,
            error: `El monto ingresado ($${actualCash}) es menor que los gastos en efectivo registrados ($${cashExpense - cashIncome}). Revisá las transacciones.`,
          },
          { status: 400 }
        );
      }

      session.initialCash = newInitialCash;
      console.info(`[sessions] Cash adjusted: session ${id}, actualCash=${actualCash}, newInitialCash=${newInitialCash}`);
    }

    if (hasKm) {
      session.initialKm = Math.round(initialKm);
      console.info(`[sessions] Initial KM adjusted: session ${id}, initialKm=${session.initialKm}`);
    }

    await session.save();
    await session.populate('vehicleId');

    return NextResponse.json({ success: true, data: session });
  } catch (error) {
    console.error('[sessions/:id] PATCH error:', error);
    return NextResponse.json(
      { success: false, error: 'No se pudo ajustar la jornada. Intentá nuevamente.' },
      { status: 500 }
    );
  }
}

// GET /api/sessions/:id - Obtener jornada específica
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connectDB();

    const { id } = await params;

    const session = await WorkSession.findById(id).populate('vehicleId');

    if (!session) {
      return NextResponse.json(
        { success: false, error: 'Jornada no encontrada' },
        { status: 404 }
      );
    }

    const transactions = await Transaction.find({ sessionId: session._id })
      .populate('category')
      .sort({ createdAt: -1 });

    const summary = calculateSessionSummary(session, transactions);

    return NextResponse.json({
      success: true,
      data: { session, transactions, summary },
    });
  } catch (error) {
    console.error('Error fetching session:', error);
    return NextResponse.json(
      { success: false, error: 'Error al obtener jornada' },
      { status: 500 }
    );
  }
}
