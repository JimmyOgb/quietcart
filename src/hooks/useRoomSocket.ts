import { useCallback, useEffect, useRef, useState } from "react";
import type { Role, RoomView, WsServerMessage } from "../types/room";

export type SocketStatus = "connecting" | "connected" | "reconnecting" | "error";

export interface AddItemInput {
  url: string;
  title?: string;
  description?: string;
  image?: string;
  priceCents?: number | null;
  currency?: string;
  note?: string;
  isGroupGift?: boolean;
  targetCents?: number | null;
}

interface UseRoomSocketOptions {
  roomId: string;
  role: Role;
  token?: string;
  name: string;
}

export function useRoomSocket({ roomId, role, token, name }: UseRoomSocketOptions) {
  const [room, setRoom] = useState<RoomView | null>(null);
  const [status, setStatus] = useState<SocketStatus>("connecting");
  const [serverInstanceId, setServerInstanceId] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorNonce, setErrorNonce] = useState<number>(0);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const attemptRef = useRef<number>(0);
  const unmountedRef = useRef(false);

  useEffect(() => {
    unmountedRef.current = false;
    attemptRef.current = 0;
    setErrorMessage(null);

    const connect = () => {
      if (unmountedRef.current) return;
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const params = new URLSearchParams({
        roomId,
        role,
        name,
      });
      if (token) params.set("token", token);

      const wsUrl = `${protocol}//${window.location.host}/ws?${params.toString()}`;
      setStatus((prev) => (prev === "connected" ? "reconnecting" : "connecting"));

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmountedRef.current) {
          ws.close();
          return;
        }
        attemptRef.current = 0;
        setStatus("connected");
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as WsServerMessage;
          if (msg.type === "sync") {
            setRoom(msg.room);
            setServerInstanceId(msg.serverInstanceId);
          } else if (msg.type === "error") {
            setErrorMessage(msg.message);
            setErrorNonce((n) => n + 1);
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onerror = () => {
        if (!unmountedRef.current) {
          setStatus("error");
        }
      };

      ws.onclose = (event) => {
        if (unmountedRef.current) return;
        setStatus("reconnecting");
        // Immediate reconnect on 1012 (Netlify Server graceful restart); exponential backoff otherwise
        let delay = 50;
        if (event.code !== 1012) {
          const exp = Math.min(15000, 1000 * Math.pow(2, attemptRef.current));
          const jitter = Math.floor(Math.random() * 400);
          delay = exp + jitter;
          attemptRef.current = Math.min(attemptRef.current + 1, 5);
        }
        reconnectTimerRef.current = window.setTimeout(connect, delay);
      };
    };

    connect();

    return () => {
      unmountedRef.current = true;
      if (reconnectTimerRef.current !== null) {
        clearTimeout(reconnectTimerRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [roomId, role, token, name]);

  const sendAction = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      setErrorMessage("Still reconnecting to live server...");
      setErrorNonce((n) => n + 1);
      return false;
    }
    ws.send(JSON.stringify(payload));
    return true;
  }, []);

  const clearError = useCallback(() => setErrorMessage(null), []);

  return {
    room,
    status,
    serverInstanceId,
    errorMessage,
    errorNonce,
    clearError,
    addItem: (input: AddItemInput) => sendAction({ type: "add_item", ...input }),
    removeItem: (itemId: string) => sendAction({ type: "remove_item", itemId }),
    claimItem: (itemId: string) => sendAction({ type: "claim_item", itemId }),
    unclaimItem: (itemId: string) => sendAction({ type: "unclaim_item", itemId }),
    toggleGroupGift: (itemId: string, isGroupGift: boolean, targetCents?: number | null) =>
      sendAction({ type: "toggle_group_gift", itemId, isGroupGift, targetCents }),
    pledgeItem: (itemId: string, amountCents: number) =>
      sendAction({ type: "pledge_item", itemId, amountCents }),
    addWhisper: (text: string) => sendAction({ type: "add_whisper", text }),
  };
}
