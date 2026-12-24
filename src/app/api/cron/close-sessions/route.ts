import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import WorkSession from '@/models/WorkSession';

// GET /api/cron/close-sessions — Vercel Cron Job handler
// Closes all open sessions automatically (runs at 03:00 UTC daily).
export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('Authorization');
  const expected = `Bearer ${process.env.CRON_SECRET}`;

  if (!authHeader || authHeader !== expected) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    await connectDB();

    const openSessions = await WorkSession.find({ status: 'open' });

    if (openSessions.length === 0) {
      return NextResponse.json({ success: true, closed: 0, sessionIds: [] });
    }

    const now = new Date();
    const sessionIds: string[] = [];

    for (const session of openSessions) {
      session.status = 'closed';
      session.endTime = now;
      session.finalKm = session.finalKm ?? session.initialKm;
      await session.save();
      sessionIds.push(String(session._id));
    }

    console.info(`[cron/close-sessions] Closed ${sessionIds.length} session(s): ${sessionIds.join(', ')}`);

    return NextResponse.json({ success: true, closed: sessionIds.length, sessionIds });
  } catch (error) {
    console.error('[cron/close-sessions] GET error:', error);
    return NextResponse.json(
      { success: false, error: 'No se pudieron cerrar las sesiones.' },
      { status: 500 }
    );
  }
}
