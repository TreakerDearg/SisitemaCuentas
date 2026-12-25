import { handleSchedule } from '@vercel/schedules';
import connectDB from '@/lib/mongodb';
import WorkSession from '@/models/WorkSession';

// POST /api/cron/close-sessions — Vercel Schedules private function handler
// Closes all open sessions at 03:00 UTC (= 00:00 ART) daily.
// Private endpoint — only Vercel's scheduler can invoke it. No CRON_SECRET needed.
export const POST = handleSchedule(async (metadata) => {
  console.info(
    `[schedules/close-sessions] run ${metadata.executionId} scheduled for ${metadata.scheduledAt.toISOString()}`
  );

  await connectDB();

  const openSessions = await WorkSession.find({ status: 'open' });

  if (openSessions.length === 0) {
    console.info('[schedules/close-sessions] No open sessions found.');
    return;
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

  console.info(
    `[schedules/close-sessions] Closed ${sessionIds.length} session(s): ${sessionIds.join(', ')}`
  );
});
