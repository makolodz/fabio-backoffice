import { cookies } from "next/headers";
import { deleteSession, getRequestToken, SESSION_COOKIE } from "@/lib/auth";

export async function POST(req: Request) {
  const token = await getRequestToken(req);
  if (token) await deleteSession(token);
  (await cookies()).delete(SESSION_COOKIE);
  return new Response(null, { status: 204 });
}
