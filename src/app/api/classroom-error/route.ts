import { NextRequest, NextResponse } from 'next/server';

interface ErrorReport {
  message?: string;
  stack?: string | null;
  digest?: string | null;
  url?: string | null;
}

export async function POST(request: NextRequest) {
  const requestId = `err_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  let body: ErrorReport = {};
  try {
    body = (await request.json()) as ErrorReport;
  } catch {
    return NextResponse.json(
      { requestId, error: 'Invalid JSON payload' },
      { status: 400 },
    );
  }
  // Surface the error to the pm2 stdout/stderr stream so it shows up in
  // `pm2 logs mymaic`. Tag it so we can grep for these reports later.
  // eslint-disable-next-line no-console
  console.error(
    `[classroom-error-report] reqId=${requestId} url=${body.url ?? '(unknown)'} digest=${body.digest ?? '(none)'} message=${body.message ?? 'unknown'}`,
  );
  if (body.stack) {
    // eslint-disable-next-line no-console
    console.error(`[classroom-error-report] stack=\n${body.stack}`);
  }
  return NextResponse.json({ requestId, accepted: true });
}
