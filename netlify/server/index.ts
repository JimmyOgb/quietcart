import crypto from "node:crypto";
import {
  getWebSockets,
  onShutdown,
  onStart,
  upgradeWebSocket,
  type Config,
  type Context,
} from "@netlify/server";
import { z } from "zod";
import { ensureVapidConfigured, sendPushToRoom } from "../../src/server-lib/push.ts";
import { loadRoomFromBlobs, saveRoomToBlobs } from "../../src/server-lib/storage.ts";
import { unfurlProductUrl } from "../../src/server-lib/unfurl.ts";
import type {
  CoordinatorRoomView,
  GiftItem,
  RecipientRoomView,
  Role,
  Room,
  RoomView,
  WsServerMessage,
} from "../../src/types/room.ts";

export const config: Config = {
  path: ["/api/*", "/ws"],
};

const INSTANCE_ID = crypto.randomBytes(4).toString("hex");
const rooms = new Map<string, Room>();
const dirtyRooms = new Set<string>();
const persistChain = new Map<string, Promise<void>>();

interface ClientMeta {
  roomId: string;
  role: Role;
  name: string;
  socket: WebSocket;
}

const clientsBySocket = new Map<WebSocket, ClientMeta>();
const clientsByRoom = new Map<string, Set<ClientMeta>>();

onStart(async () => {
  const pub = ensureVapidConfigured();
  console.log(
    `[quietcart] Server instance ${INSTANCE_ID} started (VAPID: ${pub ? "configured" : "missing"})`
  );
});

onShutdown(async ({ drained }) => {
  console.log(`[quietcart] Shutting down instance ${INSTANCE_ID}, closing sockets...`);
  for (const ws of getWebSockets()) {
    try {
      ws.close(1012, "Server restarting");
    } catch {
      // ignore already closed sockets
    }
  }
  await drained;

  const roomsToFlush = Array.from(rooms.values());
  if (roomsToFlush.length > 0) {
    console.log(`[quietcart] Flushing ${roomsToFlush.length} room(s) to Netlify Blobs...`);
    await Promise.all(
      roomsToFlush.map(async (room) => {
        const pending = persistChain.get(room.id);
        if (pending) await pending.catch(() => {});
        await saveRoomToBlobs(room);
        dirtyRooms.delete(room.id);
      })
    );
  }
});

function shortId(bytes = 5): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

async function getOrLoadRoom(roomId: string): Promise<Room | null> {
  const cached = rooms.get(roomId);
  if (cached) return cached;

  const loaded = await loadRoomFromBlobs(roomId);
  if (!loaded) return null;

  // Re-check in case another concurrent request loaded it while awaiting Blobs
  const existing = rooms.get(roomId);
  if (existing) return existing;

  rooms.set(roomId, loaded);
  return loaded;
}

function queuePersistRoom(room: Room, waitUntil?: (p: Promise<unknown>) => void): void {
  dirtyRooms.add(room.id);
  const prev = persistChain.get(room.id) ?? Promise.resolve();
  const next = prev
    .catch(() => {})
    .then(() => saveRoomToBlobs(room))
    .then(() => {
      dirtyRooms.delete(room.id);
    });
  persistChain.set(room.id, next);
  if (waitUntil) {
    waitUntil(next);
  }
}

function countRoomPresence(roomId: string): { coordinators: number; recipients: number } {
  const set = clientsByRoom.get(roomId);
  if (!set) return { coordinators: 0, recipients: 0 };
  const active = new Set(getWebSockets());
  let coordinators = 0;
  let recipients = 0;
  for (const client of set) {
    if (client.socket.readyState === 1 || active.has(client.socket)) {
      if (client.role === "coordinator") coordinators++;
      else recipients++;
    }
  }
  return { coordinators, recipients };
}

export function sanitizeRoomForRecipient(room: Room): RecipientRoomView {
  return {
    role: "recipient",
    id: room.id,
    title: room.title,
    recipientName: room.recipientName,
    occasion: room.occasion,
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
    items: room.items.map((item) => ({
      id: item.id,
      url: item.url,
      title: item.title,
      description: item.description,
      image: item.image,
      domain: item.domain,
      priceCents: item.priceCents,
      currency: item.currency,
      addedBy: item.addedBy,
      addedByName: item.addedByName,
      createdAt: item.createdAt,
      note: item.note,
    })),
  };
}

function buildCoordinatorView(room: Room): CoordinatorRoomView {
  const presence = countRoomPresence(room.id);
  return {
    role: "coordinator",
    id: room.id,
    coordToken: room.coordToken,
    title: room.title,
    recipientName: room.recipientName,
    occasion: room.occasion,
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
    items: room.items,
    whispers: room.whispers,
    pushSubscriberCount: room.pushSubscriptions.length,
    onlineCoordinators: presence.coordinators,
    onlineRecipients: presence.recipients,
  };
}

function sendWs(ws: WebSocket, msg: WsServerMessage): void {
  if (ws.readyState === 1) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcastRoomState(room: Room, roles?: Role[]): void {
  const set = clientsByRoom.get(room.id);
  if (!set || set.size === 0) return;

  let recipientPayload: string | null = null;
  let coordinatorPayload: string | null = null;

  for (const client of set) {
    if (client.socket.readyState !== 1) continue;
    if (roles && !roles.includes(client.role)) continue;

    if (client.role === "recipient") {
      if (!recipientPayload) {
        recipientPayload = JSON.stringify({
          type: "sync",
          room: sanitizeRoomForRecipient(room),
          serverInstanceId: INSTANCE_ID,
        } satisfies WsServerMessage);
      }
      client.socket.send(recipientPayload);
    } else {
      if (!coordinatorPayload) {
        coordinatorPayload = JSON.stringify({
          type: "sync",
          room: buildCoordinatorView(room),
          serverInstanceId: INSTANCE_ID,
        } satisfies WsServerMessage);
      }
      client.socket.send(coordinatorPayload);
    }
  }
}

const CreateRoomSchema = z.object({
  title: z.string().trim().min(1).max(80),
  recipientName: z.string().trim().min(1).max(50),
  occasion: z.string().trim().min(1).max(40).default("Celebration"),
});

const UnfurlSchema = z.object({
  url: z.string().trim().url().max(2000),
});

const PushSubscribeSchema = z.object({
  coordToken: z.string().min(6),
  subscriberName: z.string().trim().min(1).max(40).default("Coordinator"),
  subscription: z.object({
    endpoint: z.string().url(),
    expirationTime: z.number().nullable().optional(),
    keys: z.object({
      p256dh: z.string().min(1),
      auth: z.string().min(1),
    }),
  }),
});

const WsClientMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("ping") }),
  z.object({
    type: z.literal("add_item"),
    url: z.string().trim().url().max(2000),
    title: z.string().trim().min(1).max(160).optional(),
    description: z.string().trim().max(260).optional(),
    image: z.string().url().optional(),
    priceCents: z.number().int().positive().max(100_000_000).nullable().optional(),
    currency: z.string().trim().max(8).optional(),
    note: z.string().trim().max(200).optional(),
    isGroupGift: z.boolean().optional(),
    targetCents: z.number().int().positive().max(100_000_000).nullable().optional(),
  }),
  z.object({
    type: z.literal("remove_item"),
    itemId: z.string().min(1),
  }),
  z.object({
    type: z.literal("claim_item"),
    itemId: z.string().min(1),
  }),
  z.object({
    type: z.literal("unclaim_item"),
    itemId: z.string().min(1),
  }),
  z.object({
    type: z.literal("toggle_group_gift"),
    itemId: z.string().min(1),
    isGroupGift: z.boolean(),
    targetCents: z.number().int().positive().max(100_000_000).nullable().optional(),
  }),
  z.object({
    type: z.literal("pledge_item"),
    itemId: z.string().min(1),
    amountCents: z.number().int().min(0).max(100_000_000),
  }),
  z.object({
    type: z.literal("add_whisper"),
    text: z.string().trim().min(1).max(500),
  }),
]);

async function handleWsMessage(meta: ClientMeta, rawData: string): Promise<void> {
  const room = await getOrLoadRoom(meta.roomId);
  if (!room) {
    sendWs(meta.socket, { type: "error", code: "ROOM_NOT_FOUND", message: "Room no longer exists." });
    return;
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawData);
  } catch {
    sendWs(meta.socket, { type: "error", code: "BAD_JSON", message: "Invalid JSON payload." });
    return;
  }

  const parsed = WsClientMessageSchema.safeParse(parsedJson);
  if (!parsed.success) {
    sendWs(meta.socket, {
      type: "error",
      code: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid message format.",
    });
    return;
  }

  const msg = parsed.data;

  if (msg.type === "ping") {
    sendWs(meta.socket, { type: "pong" });
    return;
  }

  if (msg.type === "add_item") {
    let unfurled;
    try {
      unfurled = await unfurlProductUrl(msg.url);
    } catch (err) {
      sendWs(meta.socket, {
        type: "error",
        code: "UNFURL_FAILED",
        message: err instanceof Error ? err.message : "Could not load product URL.",
      });
      return;
    }

    const priceCents = msg.priceCents !== undefined ? msg.priceCents : unfurled.priceCents;
    const isGroupGift = meta.role === "coordinator" ? Boolean(msg.isGroupGift) : false;
    const targetCents =
      isGroupGift ? (msg.targetCents ?? priceCents ?? 10000) : priceCents;

    const item: GiftItem = {
      id: shortId(6),
      url: unfurled.url,
      title: msg.title || unfurled.title,
      description: msg.description ?? unfurled.description,
      image: msg.image ?? unfurled.image,
      domain: unfurled.domain,
      priceCents,
      currency: msg.currency || unfurled.currency || "USD",
      addedBy: meta.role,
      addedByName: meta.name,
      createdAt: Date.now(),
      note: msg.note,
      isGroupGift,
      targetCents,
      claim: null,
      pledges: [],
    };

    room.items.unshift(item);
    room.updatedAt = Date.now();
    queuePersistRoom(room);
    broadcastRoomState(room);

    if (meta.role === "recipient") {
      sendPushToRoom(room, {
        title: `${room.recipientName} added a wishlist item`,
        body: `"${item.title}" (${item.domain})`,
        url: `/c/${room.id}/${room.coordToken}`,
        tag: `item-${item.id}`,
      }).then(({ removedEndpoints }) => {
        if (removedEndpoints.length > 0) queuePersistRoom(room);
      });
    }
    return;
  }

  if (msg.type === "remove_item") {
    const idx = room.items.findIndex((i) => i.id === msg.itemId);
    if (idx === -1) return;
    const item = room.items[idx];
    if (meta.role === "recipient" && item.addedBy !== "recipient") {
      sendWs(meta.socket, {
        type: "error",
        code: "FORBIDDEN",
        message: "You can only remove items you added.",
      });
      return;
    }
    room.items.splice(idx, 1);
    room.updatedAt = Date.now();
    queuePersistRoom(room);
    broadcastRoomState(room);
    return;
  }

  // All remaining actions are coordinator-only
  if (meta.role !== "coordinator") {
    sendWs(meta.socket, {
      type: "error",
      code: "FORBIDDEN",
      message: "Coordinator access required.",
    });
    return;
  }

  if (msg.type === "claim_item") {
    const item = room.items.find((i) => i.id === msg.itemId);
    if (!item) return;

    if (item.isGroupGift) {
      sendWs(meta.socket, {
        type: "error",
        code: "GROUP_GIFT_ACTIVE",
        message: "This item is in Group Gift Split mode. Chip in with a pledge instead.",
      });
      return;
    }

    // Atomic check-and-set in single-threaded Node event loop
    if (item.claim !== null) {
      sendWs(meta.socket, {
        type: "error",
        code: "CLAIM_CONFLICT",
        message: `Too late! "${item.title}" was just claimed by ${item.claim.claimedBy}.`,
      });
      return;
    }

    item.claim = {
      claimedBy: meta.name,
      claimedAt: Date.now(),
      version: 1,
    };
    room.updatedAt = Date.now();
    queuePersistRoom(room);
    broadcastRoomState(room, ["coordinator"]);
    return;
  }

  if (msg.type === "unclaim_item") {
    const item = room.items.find((i) => i.id === msg.itemId);
    if (!item || !item.claim) return;

    item.claim = null;
    room.updatedAt = Date.now();
    queuePersistRoom(room);
    broadcastRoomState(room, ["coordinator"]);
    return;
  }

  if (msg.type === "toggle_group_gift") {
    const item = room.items.find((i) => i.id === msg.itemId);
    if (!item) return;

    if (msg.isGroupGift && item.claim !== null) {
      sendWs(meta.socket, {
        type: "error",
        code: "ALREADY_CLAIMED",
        message: `Cannot switch to group gift while claimed by ${item.claim.claimedBy}.`,
      });
      return;
    }

    item.isGroupGift = msg.isGroupGift;
    if (msg.isGroupGift) {
      item.targetCents = msg.targetCents ?? item.targetCents ?? item.priceCents ?? 10000;
    } else {
      item.pledges = [];
    }
    room.updatedAt = Date.now();
    queuePersistRoom(room);
    broadcastRoomState(room, ["coordinator"]);
    return;
  }

  if (msg.type === "pledge_item") {
    const item = room.items.find((i) => i.id === msg.itemId);
    if (!item) return;

    if (!item.isGroupGift) {
      item.isGroupGift = true;
      item.targetCents = item.targetCents ?? item.priceCents ?? 10000;
    }

    const target = item.targetCents ?? 10000;
    const prevTotal = item.pledges.reduce((sum, p) => sum + p.amountCents, 0);
    const wasFunded = prevTotal >= target;

    const existingIdx = item.pledges.findIndex(
      (p) => p.contributorName.toLowerCase() === meta.name.toLowerCase()
    );

    if (msg.amountCents <= 0) {
      if (existingIdx !== -1) item.pledges.splice(existingIdx, 1);
    } else if (existingIdx !== -1) {
      item.pledges[existingIdx] = {
        ...item.pledges[existingIdx],
        contributorName: meta.name,
        amountCents: msg.amountCents,
        updatedAt: Date.now(),
      };
    } else {
      item.pledges.push({
        id: shortId(4),
        contributorName: meta.name,
        amountCents: msg.amountCents,
        updatedAt: Date.now(),
      });
    }

    const nextTotal = item.pledges.reduce((sum, p) => sum + p.amountCents, 0);
    const isNowFunded = nextTotal >= target;

    room.updatedAt = Date.now();
    queuePersistRoom(room);
    broadcastRoomState(room, ["coordinator"]);

    if (!wasFunded && isNowFunded) {
      sendPushToRoom(room, {
        title: `Group gift 100% funded!`,
        body: `"${item.title}" for ${room.recipientName} reached its $${(target / 100).toFixed(2)} goal.`,
        url: `/c/${room.id}/${room.coordToken}`,
        tag: `funded-${item.id}`,
      }).then(({ removedEndpoints }) => {
        if (removedEndpoints.length > 0) queuePersistRoom(room);
      });
    }
    return;
  }

  if (msg.type === "add_whisper") {
    room.whispers.push({
      id: shortId(5),
      authorName: meta.name,
      text: msg.text,
      createdAt: Date.now(),
    });
    if (room.whispers.length > 100) {
      room.whispers = room.whispers.slice(-100);
    }
    room.updatedAt = Date.now();
    queuePersistRoom(room);
    broadcastRoomState(room, ["coordinator"]);
  }
}

export default async (req: Request, context: Context): Promise<Response> => {
  const url = new URL(req.url);
  const path = url.pathname;

  // WebSocket upgrade
  if (path === "/ws" && req.headers.get("upgrade")?.toLowerCase() === "websocket") {
    const roomId = url.searchParams.get("roomId")?.trim() || "";
    const roleParam = url.searchParams.get("role") === "coordinator" ? "coordinator" : "recipient";
    const token = url.searchParams.get("token")?.trim() || "";
    const name = (url.searchParams.get("name")?.trim() || (roleParam === "coordinator" ? "Coordinator" : "Recipient")).slice(0, 40);

    const room = await getOrLoadRoom(roomId);
    if (!room) {
      return new Response("Room not found", { status: 404 });
    }

    if (roleParam === "coordinator" && token !== room.coordToken) {
      return new Response("Invalid coordinator token", { status: 403 });
    }

    const { socket, response } = upgradeWebSocket(req, { idleTimeout: 30 });
    const meta: ClientMeta = { roomId: room.id, role: roleParam, name, socket };

    socket.onopen = () => {
      clientsBySocket.set(socket, meta);
      let set = clientsByRoom.get(room.id);
      if (!set) {
        set = new Set();
        clientsByRoom.set(room.id, set);
      }
      set.add(meta);

      const view: RoomView =
        meta.role === "coordinator"
          ? buildCoordinatorView(room)
          : sanitizeRoomForRecipient(room);

      sendWs(socket, { type: "sync", room: view, serverInstanceId: INSTANCE_ID });
      broadcastRoomState(room, ["coordinator"]);
    };

    socket.onmessage = (event) => {
      const data = typeof event.data === "string" ? event.data : String(event.data);
      handleWsMessage(meta, data).catch((err) => {
        console.error("[ws] Unhandled message error:", err);
        sendWs(socket, { type: "error", code: "INTERNAL", message: "Server error handling action." });
      });
    };

    socket.onclose = () => {
      clientsBySocket.delete(socket);
      const set = clientsByRoom.get(meta.roomId);
      if (set) {
        set.delete(meta);
        if (set.size === 0) {
          clientsByRoom.delete(meta.roomId);
        } else {
          const currentRoom = rooms.get(meta.roomId);
          if (currentRoom) broadcastRoomState(currentRoom, ["coordinator"]);
        }
      }
    };

    return response;
  }

  // HTTP API routes
  if (req.method === "GET" && path === "/api/health") {
    return Response.json({
      ok: true,
      instanceId: INSTANCE_ID,
      activeRoomsInMemory: rooms.size,
      activeSockets: getWebSockets().length,
    });
  }

  if (req.method === "GET" && path === "/api/push/vapid-public-key") {
    const publicKey = ensureVapidConfigured();
    return Response.json({ publicKey });
  }

  if (req.method === "POST" && path === "/api/rooms") {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return Response.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const parsed = CreateRoomSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });
    }

    const roomId = shortId(6);
    const coordToken = shortId(12);
    const now = Date.now();

    const room: Room = {
      id: roomId,
      coordToken,
      title: parsed.data.title,
      recipientName: parsed.data.recipientName,
      occasion: parsed.data.occasion,
      createdAt: now,
      updatedAt: now,
      items: [],
      whispers: [],
      pushSubscriptions: [],
    };

    rooms.set(roomId, room);
    await saveRoomToBlobs(room);

    return Response.json(
      {
        roomId,
        coordToken,
        recipientPath: `/r/${roomId}`,
        coordinatorPath: `/c/${roomId}/${coordToken}`,
        splitPath: `/split/${roomId}/${coordToken}`,
      },
      { status: 201 }
    );
  }

  if (req.method === "POST" && path === "/api/unfurl") {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return Response.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const parsed = UnfurlSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: "Please enter a valid http/https product URL." }, { status: 400 });
    }

    try {
      const metadata = await unfurlProductUrl(parsed.data.url);
      return Response.json({ metadata });
    } catch (err) {
      return Response.json(
        { error: err instanceof Error ? err.message : "Failed to unfurl URL" },
        { status: 400 }
      );
    }
  }

  const roomMatch = path.match(/^\/api\/rooms\/([^/]+)(?:\/(push\/subscribe|push\/test))?$/);
  if (roomMatch) {
    const roomId = decodeURIComponent(roomMatch[1]);
    const subRoute = roomMatch[2];
    const room = await getOrLoadRoom(roomId);
    if (!room) {
      return Response.json({ error: "Room not found" }, { status: 404 });
    }

    if (!subRoute && req.method === "GET") {
      const role = url.searchParams.get("role");
      const token = url.searchParams.get("token");
      if (role === "coordinator") {
        if (token !== room.coordToken) {
          return Response.json({ error: "Invalid coordinator token" }, { status: 403 });
        }
        return Response.json({ room: buildCoordinatorView(room), serverInstanceId: INSTANCE_ID });
      }
      return Response.json({ room: sanitizeRoomForRecipient(room), serverInstanceId: INSTANCE_ID });
    }

    if (subRoute === "push/subscribe" && req.method === "POST") {
      let body: unknown;
      try {
        body = await req.json();
      } catch {
        return Response.json({ error: "Invalid JSON body" }, { status: 400 });
      }
      const parsed = PushSubscribeSchema.safeParse(body);
      if (!parsed.success) {
        return Response.json({ error: "Invalid push subscription" }, { status: 400 });
      }
      if (parsed.data.coordToken !== room.coordToken) {
        return Response.json({ error: "Invalid coordinator token" }, { status: 403 });
      }

      const existingIdx = room.pushSubscriptions.findIndex(
        (s) => s.endpoint === parsed.data.subscription.endpoint
      );
      const entry = {
        ...parsed.data.subscription,
        subscriberName: parsed.data.subscriberName,
        createdAt: Date.now(),
      };
      if (existingIdx !== -1) {
        room.pushSubscriptions[existingIdx] = entry;
      } else {
        room.pushSubscriptions.push(entry);
      }
      room.updatedAt = Date.now();
      queuePersistRoom(room, context?.waitUntil);
      broadcastRoomState(room, ["coordinator"]);

      return Response.json({ ok: true, pushSubscriberCount: room.pushSubscriptions.length });
    }

    if (subRoute === "push/test" && req.method === "POST") {
      let body: { coordToken?: string } = {};
      try {
        body = (await req.json()) as { coordToken?: string };
      } catch {
        // ignore
      }
      if (body.coordToken !== room.coordToken) {
        return Response.json({ error: "Invalid coordinator token" }, { status: 403 });
      }
      const result = await sendPushToRoom(room, {
        title: `QuietCart Alerts Active`,
        body: `You'll get lock-screen alerts for "${room.title}".`,
        url: `/c/${room.id}/${room.coordToken}`,
        tag: `test-${room.id}`,
      });
      if (result.removedEndpoints.length > 0) {
        queuePersistRoom(room, context?.waitUntil);
      }
      return Response.json({ ok: true, sent: result.sent });
    }
  }

  // In netlify dev, `path` config is ignored and SPA redirects may fall through to the server.
  // Forward SPA page routes to Vite's index.html so direct page reloads work locally too.
  if (
    process.env.NETLIFY_DEV === "true" &&
    req.method === "GET" &&
    !path.startsWith("/api/") &&
    path !== "/ws" &&
    (/^\/(r|c|split)(\/|$)/.test(path) || path.startsWith("/demo"))
  ) {
    const viteRes = await fetch("http://localhost:5173/index.html");
    return new Response(viteRes.body, {
      status: viteRes.status,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }

  return Response.json({ error: "Not found" }, { status: 404 });
};
