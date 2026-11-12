import { requireAuth } from "@/lib/auth";
import { subscribe, type FabioEvent } from "@/lib/events";

// Qui a le droit de recevoir quel événement : les impressions sont privées à leur
// propriétaire (et au fabmanager), les alertes sont pour le fabmanager.
function allowed(event: FabioEvent, member: { id: string; role: string }) {
  if (member.role === "fabmanager") return true;
  if (event.type === "print_job") return event.memberId === member.id;
  if (event.type === "alert_created") return false;
  return true;
}

// Flux SSE : pousse les changements d'état aux applis sans rechargement (M1).
// Mobile : EventSource ne gère pas les en-têtes, utiliser une lib SSE compatible Bearer.
export async function GET(req: Request) {
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;

  const encoder = new TextEncoder();
  let cleanup = () => {};

  const stream = new ReadableStream({
    start(controller) {
      const send = (chunk: string) => controller.enqueue(encoder.encode(chunk));
      send("retry: 3000\n\n");
      const unsubscribe = subscribe((event) => {
        if (!allowed(event, auth)) return;
        send(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
      });
      // Commentaire périodique pour garder la connexion ouverte (proxys, tunnel).
      const heartbeat = setInterval(() => send(": ping\n\n"), 25_000);
      cleanup = () => {
        clearInterval(heartbeat);
        unsubscribe();
      };
      req.signal.addEventListener("abort", () => {
        cleanup();
        try {
          controller.close();
        } catch {}
      });
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
