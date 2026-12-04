import { getStore } from "@netlify/blobs";
import type { Room } from "../types/room.ts";

const STORE_NAME = "quietcart-rooms";

function getRoomsStore() {
  return getStore({ name: STORE_NAME, consistency: "strong" });
}

function roomKey(roomId: string): string {
  return `rooms/${roomId}`;
}

export async function loadRoomFromBlobs(roomId: string): Promise<Room | null> {
  try {
    const store = getRoomsStore();
    const data = await store.get(roomKey(roomId), { type: "json", consistency: "strong" });
    if (!data) return null;
    return data as Room;
  } catch (err) {
    console.error(`[blobs] Failed to load room ${roomId}:`, err);
    return null;
  }
}

export async function saveRoomToBlobs(room: Room): Promise<void> {
  try {
    const store = getRoomsStore();
    await store.setJSON(roomKey(room.id), room, {
      metadata: {
        title: room.title.slice(0, 80),
        updatedAt: String(room.updatedAt),
      },
    });
  } catch (err) {
    console.error(`[blobs] Failed to save room ${room.id}:`, err);
  }
}
