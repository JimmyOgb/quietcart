# QuietCart

**Live secret gift coordination and group-gift splitting rooms that prevent duplicate gifts, messy chip-in math, and spoiled surprises.**

[![Netlify Unwrapped](https://img.shields.io/badge/Netlify%20Unwrapped-Track%201%3A%20Gifting-00C7B7?style=flat-square&logo=netlify&logoColor=white)](https://quietcart-unwrapped.netlify.app)
[![Netlify Server](https://img.shields.io/badge/Primitive-Netlify%20Server-C85A32?style=flat-square)](https://docs.netlify.com/build/server/overview/)
[![Netlify Blobs](https://img.shields.io/badge/Persistence-Netlify%20Blobs-2F6B4F?style=flat-square)](https://docs.netlify.com/build/data-and-storage/netlify-blobs/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5%2F7-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite + React](https://img.shields.io/badge/Frontend-Vite%20%2B%20React%20%2B%20Tailwind-646CFF?style=flat-square)](https://vite.dev/)

**Live App:** [https://quietcart-unwrapped.netlify.app](https://quietcart-unwrapped.netlify.app)

---

## Try It in 15 Seconds (Judge Walkthrough)

No signup, no accounts, and zero mocks. Open the live app and test real-time coordination across two live WebSocket clients side by side:

1. **Launch the Live Split-Screen Demo:** Open [https://quietcart-unwrapped.netlify.app](https://quietcart-unwrapped.netlify.app) and click **Launch Live Split-Screen Demo**. This creates a real room on Netlify Server (`/api/rooms`) and mounts two independent `wss://` clients side by side (**Client A: Alex** and **Client B: Jordan**).
2. **Trigger an Atomic Claim Lock (`CLAIM_CONFLICT`):** Paste any real product URL (e.g. `https://example.com` or a store page) to unfurl it live, click **Claim Gift** in Pane A, then click **Claim Gift** on the same item in Pane B. The server acquires the lock atomically and rejects the second claim with `CLAIM_CONFLICT` and a tactile shake alert.
3. **Split a Group Gift Live:** Click **Split as Group Gift** on an item and drag the **Your chip-in** slider. Remaining balance and funding percentage recalculate live across every open socket, lighting up **100% Funded · Ready to Gift!** when the goal is met.
4. **Verify Server-Side Surprise Masking (and Phone Alerts):** Toggle either pane from **Coordinator** to **Recipient**. That pane reconnects to `/ws?role=recipient` where `sanitizeRoomForRecipient` strips `coordToken`, `whispers`, `pushSubscriptions`, `claim`, `pledges`, `isGroupGift`, and `targetCents`. Click **Share / QR** to scan the room on a phone and enable VAPID Web Push lock-screen alerts.

---

## The Real-World Problem & Solution

Group gifting breaks down in group chats: two relatives buy the same espresso machine, nobody remembers who still owes $25 on a shared gift, and someone accidentally replies-all where the recipient can see it.

QuietCart solves this with **two live URLs per room**:

| Link | Route | Who Uses It | What Netlify Server Sends |
| :--- | :--- | :--- | :--- |
| **Recipient Wishlist** | `/r/:roomId` | Gift recipient | Wishlist items only (`RecipientRoomView`). Claims, group splits, and whispers are strictly stripped server-side. |
| **Coordinators War Room** | `/c/:roomId/:coordToken` | Family & coworkers | Full `CoordinatorRoomView`: atomic claim locks, live group-gift split sliders, private coordinator whispers, presence, and Web Push controls. |
| **Split-Screen Mode** | `/split/:roomId/:coordToken` | Solo judges / testing | Two independent live WebSocket clients side by side with per-pane Coordinator/Recipient role switching. |

---

## Why Netlify Server Powers the Core (Not Bolted On)

QuietCart is built around a single long-lived Node.js backend at `netlify/server/index.ts`—not stateless request/response functions—because atomic claim locks, live slider broadcasts, and presence require shared in-memory coordination over persistent WebSockets.

| Netlify Primitive | Implementation | Real-World Capability Enabled |
| :--- | :--- | :--- |
| **`@netlify/server` (`upgradeWebSocket`)** | `netlify/server/index.ts` (`/ws`) | Bi-directional `wss://` room hub with 30 s idle pings (`idleTimeout: 30`) and instant state broadcasts. |
| **`@netlify/server` (`getWebSockets`)** | `countRoomPresence` in `netlify/server/index.ts` | Live room presence (`"2 coordinators online · Recipient viewing"`) updated on socket open/close. |
| **`@netlify/server` (`onStart` / `onShutdown`)** | Lifecycle hooks in `netlify/server/index.ts` | Configures VAPID on boot; on shutdown, closes sockets with code `1012`, awaits `drained`, and flushes all active rooms to Blobs. |
| **`@netlify/blobs` (`getStore`)** | `src/server-lib/storage.ts` (`quietcart-rooms`) | Strong-consistency write-through persistence + on-demand rehydration (`getOrLoadRoom`) across scale-to-zero cold starts. |
| **Scoped `netlify.toml` Redirects** | `[[redirects]]` for `/r/*`, `/c/*`, `/split/*`, `/demo*` | Clean SPA `status = 200` rewrites without a `/*` catch-all so `/api/*` and `/ws` always reach Netlify Server. |

```text
Browser / Phone PWA (wss:// + REST)
        │
        ▼
netlify/server/index.ts  (@netlify/server: upgradeWebSocket, getWebSockets, onStart, onShutdown)
  ├── Atomic Claim Locks & Group Split Engine
  ├── Recipient Sanitizer (sanitizeRoomForRecipient)
  ├── SSRF-Guarded URL Unfurler (src/server-lib/ssrf.ts + unfurl.ts)
  ├── Write-Through + onShutdown Flush ──► @netlify/blobs (quietcart-rooms, consistency: "strong")
  └── Web Push Dispatcher (src/server-lib/push.ts, VAPID) ──► public/sw.js Lock-Screen Alerts
```

---

## Engineering Highlights (Zero Mocks)

- **Atomic Claim Locks & Live Presence (`netlify/server/index.ts`, `src/hooks/useRoomSocket.ts`):** Claims are checked and set synchronously in the server event loop; concurrent attempts receive `CLAIM_CONFLICT`. Clients connect over `wss://` (HTTPS) or `ws://` (HTTP) and reconnect in `50 ms` on close code `1012` (`onShutdown`) or with exponential backoff + jitter (`1s`–`15s`).
- **Server-Side Surprise Masking (`sanitizeRoomForRecipient` in `netlify/server/index.ts`):** Both `GET /api/rooms/:roomId` and `/ws?role=recipient` pass room state through `sanitizeRoomForRecipient`, ensuring sensitive coordination fields never leave the server for recipient clients.
- **Scale-to-Zero Resilience (`src/server-lib/storage.ts`, `netlify/server/index.ts`):** Every mutation queues a serialized write to `@netlify/blobs`, `onShutdown` flushes all in-memory rooms after `drained`, and `getOrLoadRoom` rehydrates any room from Blobs on cold start.
- **SSRF-Protected Real URL Unfurling (`src/server-lib/ssrf.ts`, `src/server-lib/unfurl.ts`):** Resolves hostnames via `node:dns/promises`, blocks loopback, RFC1918 private, link-local/cloud metadata (`169.254.0.0/16`), and unique-local IPv6 ranges on the initial URL and every manual redirect (up to 3 hops, 6 s timeout), extracting Open Graph, meta tags, and JSON-LD prices.
- **Native Phone Push Notifications (`src/server-lib/push.ts`, `src/lib/pushClient.ts`, `public/sw.js`, `public/manifest.json`, `src/components/QrModal.tsx`):** Standalone PWA with generated PNG icons (`icon-192.png`, `icon-512.png`), QR code modal for mobile scanning, iOS Safari Home Screen install guidance, automatic pruning of `404`/`410` expired subscriptions, and `self.registration.showNotification(...)` triggers when a recipient adds an item or a group gift reaches 100% funded.
- **Redirect Precedence Safety (`netlify.toml`):** Avoids `from = "/*"` so static assets, `/api/*`, and `/ws` are never swallowed by the SPA fallback.

---

## Project Structure & Tech Stack

```text
quietcart/
├── netlify.toml                  # Build, dev, [server] config, and scoped SPA redirects
├── netlify/server/index.ts       # @netlify/server entry (/api/*, /ws, locks, Blobs flush)
├── public/
│   ├── manifest.json             # Standalone PWA manifest
│   ├── sw.js                     # Service worker for Web Push notifications
│   ├── icon-192.png              # Generated 192x192 PNG app icon
│   └── icon-512.png              # Generated 512x512 PNG app icon
└── src/
    ├── App.tsx                   # Client-side router (/, /r/:id, /c/:id/:token, /split/:id/:token)
    ├── types/room.ts             # Shared Room, GiftItem, WhisperNote, and WS message types
    ├── hooks/useRoomSocket.ts    # WebSocket client with 1012 fast-reconnect & exponential backoff
    ├── lib/pushClient.ts         # Browser PushManager subscription + iOS standalone detection
    ├── components/
    │   ├── RoomWorkspace.tsx     # Coordinator War Room & Surprise-Protected Recipient View
    │   └── QrModal.tsx           # QR code generator for mobile room & push onboarding
    ├── pages/
    │   ├── LandingPage.tsx       # Room creation form & Split-Screen Demo launcher
    │   └── SplitScreenPage.tsx   # Side-by-side live dual-WebSocket workspace
    └── server-lib/
        ├── storage.ts            # @netlify/blobs strong-consistency load/save helpers
        ├── ssrf.ts               # DNS + private/reserved IPv4/IPv6 SSRF guard
        ├── unfurl.ts             # Server-side HTML/OG/JSON-LD product metadata parser
        └── push.ts               # web-push VAPID configuration & expired subscription pruning
```

| Layer | Technology |
| :--- | :--- |
| **Backend Runtime** | `@netlify/server` (Node.js 24+), `zod`, `web-push` |
| **Persistence** | `@netlify/blobs` (`quietcart-rooms` store) |
| **Frontend** | Vite 8, React 19, TypeScript, Tailwind CSS v4, `lucide-react`, `qrcode` |

---

## Local Development & Verification

### Prerequisites
- **Node.js 24+** and **Netlify CLI 27.17.0+** (`npm install -g netlify-cli@latest`)

### Run Locally
```bash
npm install
cp .env.example .env
# Generate VAPID keys and paste VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY into .env:
npx web-push generate-vapid-keys
netlify dev
```

### Verification Summary
- **Production Build:** `npm run build` (`tsc -b && vite build`) passes cleanly.
- **Local `netlify dev` End-to-End Suite:**
  - Verified `/api/health`, `/api/push/vapid-public-key`, `/manifest.json`, `/sw.js`, and `/icon-192.png` return `200`.
  - Verified direct SPA route reloads (`/r/:roomId`, `/c/:roomId/:coordToken`, `/split/:roomId/:coordToken`) return `200` with `index.html`.
  - Verified SSRF guard blocks `http://127.0.0.1:8888/api/health` and `http://169.254.169.254/latest/meta-data/` (`400`) while unfurling public URLs (`200`).
  - Verified concurrent WebSocket claim locking (`CLAIM_CONFLICT`), live group-gift pledges, live presence (`2 coordinators, 1 recipients`), and strict recipient payload stripping (`whispers`, `coordToken`, `claim`, and `pledges` absent).
  - Verified Blobs cold-restart persistence: killed `netlify dev` and restarted a fresh server instance (`activeRoomsInMemory: 0`), confirming all items, claims, pledges, and whispers rehydrated from `@netlify/blobs`.
