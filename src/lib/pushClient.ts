function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isIosNonStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent || "";
  const isIos = /iPad|iPhone|iPod/.test(ua) || (ua.includes("Mac") && "ontouchend" in document);
  const isStandalone =
    window.matchMedia?.("(display-mode: standalone)")?.matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  return isIos && !isStandalone;
}

export async function subscribeToRoomPush(
  roomId: string,
  coordToken: string,
  subscriberName: string
): Promise<{ ok: boolean; message: string; needsIosInstall?: boolean }> {
  if (isIosNonStandalone()) {
    return {
      ok: false,
      needsIosInstall: true,
      message: "On iPhone/iPad, install QuietCart to your Home Screen first to enable lock-screen alerts.",
    };
  }

  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return {
      ok: false,
      message: "Push notifications are not supported in this browser.",
    };
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    return {
      ok: false,
      message: "Notification permission was denied.",
    };
  }

  const registration = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;

  const keyRes = await fetch("/api/push/vapid-public-key");
  const { publicKey } = (await keyRes.json()) as { publicKey: string | null };
  if (!publicKey) {
    return { ok: false, message: "Server VAPID public key is not configured." };
  }

  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource,
    });
  }

  const subJson = subscription.toJSON();
  const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/push/subscribe`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      coordToken,
      subscriberName,
      subscription: {
        endpoint: subJson.endpoint,
        expirationTime: subJson.expirationTime ?? null,
        keys: subJson.keys,
      },
    }),
  });

  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    return { ok: false, message: err.error || "Failed to save push subscription." };
  }

  return { ok: true, message: "Phone & browser push alerts enabled!" };
}

export async function sendTestPush(roomId: string, coordToken: string): Promise<boolean> {
  const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/push/test`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ coordToken }),
  });
  return res.ok;
}
