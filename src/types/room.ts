export type Role = "recipient" | "coordinator";

export interface ClaimLock {
  claimedBy: string;
  claimedAt: number;
  version: number;
}

export interface Pledge {
  id: string;
  contributorName: string;
  amountCents: number;
  updatedAt: number;
}

export interface GiftItem {
  id: string;
  url: string;
  title: string;
  description?: string;
  image?: string;
  domain: string;
  priceCents: number | null;
  currency: string;
  addedBy: Role;
  addedByName: string;
  createdAt: number;
  note?: string;
  isGroupGift: boolean;
  targetCents: number | null;
  claim: ClaimLock | null;
  pledges: Pledge[];
}

export interface WhisperNote {
  id: string;
  authorName: string;
  text: string;
  createdAt: number;
}

export interface StoredPushSubscription {
  endpoint: string;
  expirationTime?: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
  subscriberName: string;
  createdAt: number;
}

export interface Room {
  id: string;
  coordToken: string;
  title: string;
  recipientName: string;
  occasion: string;
  createdAt: number;
  updatedAt: number;
  items: GiftItem[];
  whispers: WhisperNote[];
  pushSubscriptions: StoredPushSubscription[];
}

export interface RecipientGiftItem {
  id: string;
  url: string;
  title: string;
  description?: string;
  image?: string;
  domain: string;
  priceCents: number | null;
  currency: string;
  addedBy: Role;
  addedByName: string;
  createdAt: number;
  note?: string;
}

export interface RecipientRoomView {
  role: "recipient";
  id: string;
  title: string;
  recipientName: string;
  occasion: string;
  createdAt: number;
  updatedAt: number;
  items: RecipientGiftItem[];
}

export interface CoordinatorRoomView {
  role: "coordinator";
  id: string;
  coordToken: string;
  title: string;
  recipientName: string;
  occasion: string;
  createdAt: number;
  updatedAt: number;
  items: GiftItem[];
  whispers: WhisperNote[];
  pushSubscriberCount: number;
  onlineCoordinators: number;
  onlineRecipients: number;
}

export type RoomView = RecipientRoomView | CoordinatorRoomView;

export interface UnfurledMetadata {
  url: string;
  title: string;
  description?: string;
  image?: string;
  domain: string;
  priceCents: number | null;
  currency: string;
}

export type WsServerMessage =
  | { type: "sync"; room: RoomView; serverInstanceId: string }
  | { type: "error"; code: string; message: string }
  | { type: "toast"; message: string; level: "info" | "success" | "warning" }
  | { type: "pong" };
