import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import WorkSession from '@/models/WorkSession';

// PATCH /api/sessions/:id/close — Cerrar jornada
// Protegido contra doble cierre: si ya está cerrada devuelve 409.
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connectDB();

    const { id } = await params;
    const body = await request.json();
    const { finalKm: finalKmRaw, notes, clientRequestId } = body;

    // finalKm is optional — validate only when explicitly provided
    if (finalKmRaw !== undefined && finalKmRaw !== null) {
      if (typeof finalKmRaw !== 'number' || finalKmRaw < 0) {
        return NextResponse.json(
          { success: false, error: 'El KM final debe ser un número válido.' },
          { status: 400 }
        );
      }
    }

    if (clientRequestId) {
      const alreadyClosed = await WorkSession.findOne({ clientRequestId });
      if (alreadyClosed) return NextResponse.json({ success: true, data: alreadyClosed }, { status: 200 });
    }

    const session = await WorkSession.findById(id);
    if (!session) {
      return NextResponse.json(
        { success: false, error: 'Jornada no encontrada.' },
        { status: 404 }
      );
    }

    // ── Si ya está cerrada, responder con éxito idempotente ──
    if (session.status === 'closed') {
      return NextResponse.json(
        { success: true, data: session, message: 'Esta jornada ya estaba cerrada.' },
        { status: 200 }
      );
    }

    // ── Resolve finalKm: use provided value or fall back ─────
    const finalKm: number = (finalKmRaw !== undefined && finalKmRaw !== null)
      ? (finalKmRaw as number)
      : (session.finalKm ?? session.initialKm);

    // ── Validación de KM ─────────────────────────────────────
    if (finalKm < session.initialKm) {
      return NextResponse.json(
        {
          success: false,
          error: `El KM final (${finalKm}) no puede ser menor que el KM inicial (${session.initialKm}).`,
        },
        { status: 400 }
      );
    }

    // ── Cierre atómico ───────────────────────────────────────
    session.status = 'closed';
    session.finalKm = finalKm;
    session.endTime = new Date();
    if (clientRequestId) session.clientRequestId = clientRequestId;
    if (notes !== undefined) {
      session.notes = notes?.trim() || undefined;
    }

    await session.save();

    // ── Purga de raíz: asegurar que no quede NINGUNA otra jornada huérfana abierta ──
    try {
      await WorkSession.updateMany(
        { _id: { $ne: session._id }, status: 'open' },
        { $set: { status: 'closed', endTime: new Date() } }
      );
    } catch (e) {
      console.warn('[sessions] No se pudieron purgar huérfanas secundarias:', e);
    }

    console.info(`[sessions] Closed session ${id}, km: ${session.initialKm}→${finalKm}`);
    return NextResponse.json({ success: true, data: session });
  } catch (error) {
    console.error('[sessions/:id/close] PATCH error:', error);
    return NextResponse.json(
      { success: false, error: 'No se pudo cerrar la jornada. Intentá nuevamente.' },
      { status: 500 }
    );
  }
}
