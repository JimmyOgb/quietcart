import { createRequire } from "node:module";
import type webpushTypes from "web-push";
import type { Room, StoredPushSubscription } from "../types/room.ts";

const require = createRequire(import.meta.url);
const webpush = require("web-push") as typeof webpushTypes;

let configured = false;

export function ensureVapidConfigured(): string | null {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim() || "mailto:hello@quietcart.app";

  if (!publicKey || !privateKey) {
    return null;
  }

  if (!configured) {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    configured = true;
  }

  return publicKey;
}

export async function sendPushToRoom(
  room: Room,
  payload: { title: string; body: string; url: string; tag: string }
): Promise<{ sent: number; removedEndpoints: string[] }> {
  const publicKey = ensureVapidConfigured();
  if (!publicKey || room.pushSubscriptions.length === 0) {
    return { sent: 0, removedEndpoints: [] };
  }

  const removedEndpoints: string[] = [];
  let sent = 0;

  await Promise.all(
    room.pushSubscriptions.map(async (sub: StoredPushSubscription) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            expirationTime: sub.expirationTime ?? null,
            keys: sub.keys,
          },
          JSON.stringify(payload),
          { TTL: 3600 }
        );
        sent++;
      } catch (err: unknown) {
        const statusCode = (err as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          removedEndpoints.push(sub.endpoint);
        } else {
          console.error(`[push] Failed for endpoint ${sub.endpoint.slice(0, 40)}:`, err);
        }
      }
    })
  );

  if (removedEndpoints.length > 0) {
    room.pushSubscriptions = room.pushSubscriptions.filter(
      (s) => !removedEndpoints.includes(s.endpoint)
    );
  }

  return { sent, removedEndpoints };
}
