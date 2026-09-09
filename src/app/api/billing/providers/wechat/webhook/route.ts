import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  await request.text().catch(() => '');

  return NextResponse.json({ code: 'SUCCESS', message: '成功' }, { status: 200 });
}