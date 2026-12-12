import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    {
      success: false,
      message: "Clear Test Data is disabled in production to protect live records.",
    },
    { status: 403 }
  );
}
