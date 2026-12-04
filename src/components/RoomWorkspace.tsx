import {
  AlertCircle,
  Bell,
  BellRing,
  Check,
  ExternalLink,
  Gift,
  Link2,
  Loader2,
  Lock,
  MessageSquareLock,
  Plus,
  QrCode,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  Users,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useRoomSocket } from "../hooks/useRoomSocket";
import { sendTestPush, subscribeToRoomPush } from "../lib/pushClient";
import type { CoordinatorRoomView, GiftItem, Role, UnfurledMetadata } from "../types/room";
import { QrModal } from "./QrModal";

interface RoomWorkspaceProps {
  roomId: string;
  role: Role;
  coordToken?: string;
  initialName: string;
  compact?: boolean;
  onNavigate?: (path: string) => void;
}

function formatMoney(cents: number | null | undefined, currency = "USD"): string {
  if (cents === null || cents === undefined) return "Price TBD";
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency || "USD",
    }).format(cents / 100);
  } catch {
    return `$${(cents / 100).toFixed(2)}`;
  }
}

function GroupGiftControls({
  item,
  myName,
  onPledge,
  onToggleGroupGift,
}: {
  item: GiftItem;
  myName: string;
  onPledge: (itemId: string, amountCents: number) => void;
  onToggleGroupGift: (itemId: string, isGroupGift: boolean, targetCents?: number | null) => void;
}) {
  const targetCents = item.targetCents ?? item.priceCents ?? 10000;
  const myPledge =
    item.pledges.find((p) => p.contributorName.toLowerCase() === myName.toLowerCase())
      ?.amountCents ?? 0;
  const [sliderCents, setSliderCents] = useState(myPledge);
  const [customTargetInput, setCustomTargetInput] = useState(
    String(Math.round(targetCents / 100))
  );
  const debounceRef = useRef<number | null>(null);

  useEffect(() => {
    setSliderCents(myPledge);
  }, [myPledge]);

  const totalPledged = item.pledges.reduce((s, p) => s + p.amountCents, 0);
  const otherPledged = totalPledged - myPledge;
  const remainingBeforeMe = Math.max(0, targetCents - otherPledged);
  const maxSlider = Math.max(targetCents, remainingBeforeMe, 1000);
  const pct = Math.min(100, Math.round((totalPledged / Math.max(1, targetCents)) * 100));
  const isFunded = totalPledged >= targetCents;

  const handleSliderChange = (nextVal: number) => {
    setSliderCents(nextVal);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => {
      onPledge(item.id, nextVal);
    }, 80);
  };

  return (
    <div
      className={`mt-3 rounded-xl border p-3.5 transition-colors ${
        isFunded
          ? "border-[#2F6B4F]/40 bg-[#2F6B4F]/8 shadow-xs"
          : "border-[#E8DFD3] bg-[#FAF7F2]"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1F1A17]">
          <Users className={`h-3.5 w-3.5 ${isFunded ? "text-[#2F6B4F]" : "text-[#B97A1B]"}`} />
          <span>Group Gift Split</span>
          <span
            className={`ml-1 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono-code text-[11px] font-semibold ${
              isFunded
                ? "bg-[#2F6B4F] text-white"
                : "bg-[#B97A1B]/15 text-[#8E5B0F]"
            }`}
          >
            {isFunded ? "100% Funded · Ready to Gift!" : `${pct}% funded`}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onToggleGroupGift(item.id, false)}
          className="text-[11px] font-medium text-[#6F6259] underline-offset-2 hover:text-[#1F1A17] hover:underline"
        >
          Switch to solo claim
        </button>
      </div>

      <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-[#E8DFD3]">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            isFunded ? "bg-[#2F6B4F]" : "bg-[#B97A1B]"
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="mt-2 flex items-center justify-between text-xs text-[#6F6259]">
        <span>
          <strong className="font-mono-code text-[#1F1A17]">
            {formatMoney(totalPledged, item.currency)}
          </strong>{" "}
          pledged of {formatMoney(targetCents, item.currency)}
        </span>
        <span className="font-mono-code">
          {isFunded
            ? "Goal reached!"
            : `${formatMoney(Math.max(0, targetCents - totalPledged), item.currency)} left`}
        </span>
      </div>

      {item.pledges.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {item.pledges.map((p) => (
            <span
              key={p.id}
              className="inline-flex items-center gap-1 rounded-full border border-[#E8DFD3] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#1F1A17]"
            >
              <span>{p.contributorName}</span>
              <span className="font-mono-code text-[#2F6B4F]">
                {formatMoney(p.amountCents, item.currency)}
              </span>
            </span>
          ))}
        </div>
      )}

      <div className="mt-3 border-t border-[#E8DFD3] pt-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[#1F1A17]">
            Your chip-in ({myName}):{" "}
            <span className="font-mono-code text-[#C85A32]">
              {formatMoney(sliderCents, item.currency)}
            </span>
          </span>
          {remainingBeforeMe > 0 && sliderCents !== remainingBeforeMe && (
            <button
              type="button"
              onClick={() => handleSliderChange(remainingBeforeMe)}
              className="rounded-md bg-[#C85A32]/10 px-2 py-0.5 text-[11px] font-semibold text-[#C85A32] hover:bg-[#C85A32]/20"
            >
              Cover rest ({formatMoney(remainingBeforeMe, item.currency)})
            </button>
          )}
        </div>
        <input
          type="range"
          min={0}
          max={maxSlider}
          step={500}
          value={sliderCents}
          onChange={(e) => handleSliderChange(Number(e.target.value))}
          className="qc-slider mt-2 w-full"
        />
        <div className="mt-2 flex items-center gap-2 text-[11px] text-[#6F6259]">
          <span>Target $:</span>
          <input
            type="number"
            min={1}
            value={customTargetInput}
            onChange={(e) => setCustomTargetInput(e.target.value)}
            className="font-mono-code w-20 rounded-md border border-[#E8DFD3] bg-white px-2 py-0.5 text-xs text-[#1F1A17]"
          />
          <button
            type="button"
            onClick={() => {
              const num = Number.parseFloat(customTargetInput);
              if (Number.isFinite(num) && num > 0) {
                onToggleGroupGift(item.id, true, Math.round(num * 100));
              }
            }}
            className="rounded-md border border-[#E8DFD3] bg-white px-2 py-0.5 font-medium text-[#1F1A17] hover:bg-[#EFE8DD]"
          >
            Update goal
          </button>
        </div>
      </div>
    </div>
  );
}

export function RoomWorkspace({
  roomId,
  role,
  coordToken,
  initialName,
  compact = false,
  onNavigate,
}: RoomWorkspaceProps) {
  const [participantName, setParticipantName] = useState(initialName);
  const {
    room,
    status,
    serverInstanceId,
    errorMessage,
    errorNonce,
    clearError,
    addItem,
    removeItem,
    claimItem,
    unclaimItem,
    toggleGroupGift,
    pledgeItem,
    addWhisper,
  } = useRoomSocket({
    roomId,
    role,
    token: coordToken,
    name: participantName,
  });

  const [urlInput, setUrlInput] = useState("");
  const [noteInput, setNoteInput] = useState("");
  const [priceInput, setPriceInput] = useState("");
  const [unfurling, setUnfurling] = useState(false);
  const [preview, setPreview] = useState<UnfurledMetadata | null>(null);
  const [unfurlError, setUnfurlError] = useState<string | null>(null);

  const [whisperText, setWhisperText] = useState("");
  const [qrOpen, setQrOpen] = useState(false);
  const [pushStatus, setPushStatus] = useState<string | null>(null);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [needsIosInstall, setNeedsIosInstall] = useState(false);

  const handleUnfurlPreview = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    setUnfurling(true);
    setUnfurlError(null);
    setPreview(null);

    try {
      const res = await fetch("/api/unfurl", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: trimmed }),
      });
      const data = (await res.json()) as { metadata?: UnfurledMetadata; error?: string };
      if (!res.ok || !data.metadata) {
        setUnfurlError(data.error || "Could not inspect this URL.");
      } else {
        setPreview(data.metadata);
        if (data.metadata.priceCents) {
          setPriceInput(String((data.metadata.priceCents / 100).toFixed(2)));
        } else {
          setPriceInput("");
        }
      }
    } catch {
      setUnfurlError("Network error while unfurling URL.");
    } finally {
      setUnfurling(false);
    }
  };

  const handleConfirmAddItem = (asGroupGift = false) => {
    if (!preview) return;
    const parsedPrice = Number.parseFloat(priceInput);
    const priceCents =
      Number.isFinite(parsedPrice) && parsedPrice > 0 ? Math.round(parsedPrice * 100) : null;

    addItem({
      url: preview.url,
      title: preview.title,
      description: preview.description,
      image: preview.image,
      priceCents,
      currency: preview.currency,
      note: noteInput.trim() || undefined,
      isGroupGift: role === "coordinator" ? asGroupGift : false,
      targetCents: asGroupGift ? (priceCents ?? 10000) : undefined,
    });

    setUrlInput("");
    setNoteInput("");
    setPriceInput("");
    setPreview(null);
  };

  const handleEnablePush = async () => {
    if (!coordToken || !room) return;
    setPushStatus("Requesting permission...");
    setNeedsIosInstall(false);
    const result = await subscribeToRoomPush(room.id, coordToken, participantName);
    setPushStatus(result.message);
    if (result.needsIosInstall) setNeedsIosInstall(true);
    if (result.ok) setPushEnabled(true);
  };

  const handleWhisperSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!whisperText.trim()) return;
    addWhisper(whisperText.trim());
    setWhisperText("");
  };

  if (!room) {
    return (
      <div className="flex min-h-[320px] flex-col items-center justify-center rounded-2xl border border-[#E8DFD3] bg-white p-8 text-center">
        {status === "error" ? (
          <>
            <AlertCircle className="h-8 w-8 text-[#C85A32]" />
            <p className="mt-3 text-sm font-semibold text-[#1F1A17]">
              Unable to connect to room <span className="font-mono-code">{roomId}</span>
            </p>
            <p className="mt-1 text-xs text-[#6F6259]">
              Verify the room link or coordinator token is valid.
            </p>
            {onNavigate && (
              <button
                onClick={() => onNavigate("/")}
                className="mt-4 rounded-xl bg-[#1F1A17] px-4 py-2 text-xs font-semibold text-white"
              >
                Back to Home
              </button>
            )}
          </>
        ) : (
          <>
            <Loader2 className="h-7 w-7 animate-spin text-[#C85A32]" />
            <p className="mt-3 text-sm font-medium text-[#6F6259]">
              Syncing live room via Netlify Server...
            </p>
          </>
        )}
      </div>
    );
  }

  const isCoordinator = room.role === "coordinator";
  const coordRoom = isCoordinator ? (room as CoordinatorRoomView) : null;

  return (
    <div className={compact ? "space-y-4" : "mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6"}>
      {/* Top Room Header */}
      <header className="rounded-2xl border border-[#E8DFD3] bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  isCoordinator
                    ? "bg-[#C85A32]/12 text-[#C85A32]"
                    : "bg-[#2F6B4F]/12 text-[#2F6B4F]"
                }`}
              >
                {isCoordinator ? (
                  <>
                    <Lock className="h-3 w-3" /> Coordinator War Room
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-3 w-3" /> Recipient Wishlist (Surprise-Protected)
                  </>
                )}
              </span>

              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E8DFD3] bg-[#FAF7F2] px-2.5 py-0.5 text-[11px] font-medium text-[#6F6259]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    status === "connected"
                      ? "bg-emerald-500"
                      : status === "reconnecting"
                      ? "bg-amber-500 animate-pulse"
                      : "bg-red-500"
                  }`}
                />
                <span>{status === "connected" ? "Live Socket" : status}</span>
                {serverInstanceId && (
                  <>
                    <span className="opacity-40">·</span>
                    <span className="font-mono-code">Instance {serverInstanceId}</span>
                  </>
                )}
                <span className="hidden opacity-40 sm:inline">·</span>
                <span className="hidden sm:inline">Synced to Blobs</span>
              </span>

              {coordRoom && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#EFE8DD] px-2.5 py-0.5 text-[11px] font-medium text-[#1F1A17]">
                  <Users className="h-3 w-3 text-[#C85A32]" />
                  <span>
                    {coordRoom.onlineCoordinators}{" "}
                    {coordRoom.onlineCoordinators === 1 ? "coordinator" : "coordinators"} online
                    {coordRoom.onlineRecipients > 0
                      ? ` · ${coordRoom.onlineRecipients === 1 ? "Recipient viewing" : `${coordRoom.onlineRecipients} recipients viewing`}`
                      : ""}
                  </span>
                </span>
              )}
            </div>

            <h1 className={`mt-2 font-semibold text-[#1F1A17] ${compact ? "text-xl" : "text-2xl sm:text-3xl"}`}>
              {room.title}
            </h1>
            <p className="mt-0.5 text-xs text-[#6F6259]">
              For <strong className="text-[#1F1A17]">{room.recipientName}</strong> · {room.occasion}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 rounded-xl border border-[#E8DFD3] bg-[#FAF7F2] px-2.5 py-1.5 text-xs">
              <span className="text-[#6F6259]">You:</span>
              <input
                value={participantName}
                onChange={(e) => setParticipantName(e.target.value.slice(0, 30) || "Guest")}
                className="w-24 bg-transparent font-semibold text-[#1F1A17] outline-none"
              />
            </label>

            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8DFD3] bg-white px-3 py-1.5 text-xs font-semibold text-[#1F1A17] transition hover:bg-[#FAF7F2]"
            >
              <QrCode className="h-3.5 w-3.5 text-[#C85A32]" />
              Share / QR
            </button>

            {isCoordinator && coordToken && (
              <button
                type="button"
                onClick={handleEnablePush}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  pushEnabled
                    ? "bg-[#2F6B4F] text-white"
                    : "bg-[#1F1A17] text-white hover:bg-[#382F29]"
                }`}
              >
                {pushEnabled ? <BellRing className="h-3.5 w-3.5" /> : <Bell className="h-3.5 w-3.5" />}
                {pushEnabled ? "Alerts On" : "Phone Alerts"}
              </button>
            )}
          </div>
        </div>

        {pushStatus && (
          <div className="mt-3 rounded-xl bg-[#EFE8DD] px-3.5 py-2.5 text-xs text-[#1F1A17]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">{pushStatus}</span>
              {pushEnabled && coordToken && (
                <button
                  type="button"
                  onClick={() => sendTestPush(room.id, coordToken)}
                  className="rounded-lg bg-white px-2.5 py-1 font-semibold text-[#C85A32] shadow-xs"
                >
                  Send Test Push
                </button>
              )}
            </div>
            {needsIosInstall && (
              <ol className="mt-2 list-inside list-decimal space-y-0.5 text-[11px] text-[#6F6259]">
                <li>Tap the <strong>Share</strong> icon in Safari’s toolbar.</li>
                <li>Tap <strong>Add to Home Screen</strong>, then open QuietCart from your Home Screen.</li>
              </ol>
            )}
          </div>
        )}

        {!isCoordinator && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-[#2F6B4F]/30 bg-[#2F6B4F]/10 px-3 py-2 text-xs text-[#2F6B4F]">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>
              <strong>Server-Masked View:</strong> Claims, Splits &amp; Whispers Stripped by Netlify Server.
            </span>
          </div>
        )}
      </header>

      {/* Error Toast */}
      {errorMessage && (
        <div
          key={errorNonce}
          className="animate-qc-shake flex items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800 shadow-xs"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMessage}</span>
          </div>
          <button onClick={clearError} className="font-semibold underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Add Gift URL Bar */}
      <section className="rounded-2xl border border-[#E8DFD3] bg-white p-4 shadow-xs">
        <form onSubmit={handleUnfurlPreview} className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6F6259]" />
            <input
              type="url"
              required
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="Paste any real product URL (e.g. https://www.apple.com/...)"
              className="w-full rounded-xl border border-[#E8DFD3] bg-[#FAF7F2] py-2.5 pl-9 pr-3 text-sm text-[#1F1A17] placeholder:text-[#9A8D82] focus:border-[#C85A32] focus:bg-white focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={unfurling}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#C85A32] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#B24B26] disabled:opacity-60"
          >
            {unfurling ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {unfurling ? "Unfurling..." : "Unfurl Gift"}
          </button>
        </form>

        {unfurlError && (
          <p className="mt-2 text-xs font-medium text-[#C85A32]">{unfurlError}</p>
        )}

        {preview && (
          <div className="mt-4 rounded-xl border border-[#E8DFD3] bg-[#FAF7F2] p-3.5">
            <div className="flex flex-col gap-3 sm:flex-row">
              {preview.image ? (
                <img
                  src={preview.image}
                  alt={preview.title}
                  className="h-20 w-20 shrink-0 rounded-xl border border-[#E8DFD3] bg-white object-cover"
                />
              ) : (
                <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl border border-[#E8DFD3] bg-white text-[#C85A32]">
                  <Gift className="h-7 w-7" />
                </div>
              )}
              <div className="min-w-0 flex-1 space-y-2">
                <div>
                  <span className="font-mono-code text-[11px] uppercase tracking-wide text-[#6F6259]">
                    {preview.domain}
                  </span>
                  <h4 className="truncate text-sm font-semibold text-[#1F1A17]">{preview.title}</h4>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={priceInput}
                    onChange={(e) => setPriceInput(e.target.value)}
                    placeholder="Price USD (optional)"
                    className="font-mono-code rounded-lg border border-[#E8DFD3] bg-white px-2.5 py-1.5 text-xs text-[#1F1A17] outline-none focus:border-[#C85A32]"
                  />
                  <input
                    type="text"
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="Size, color, or note (optional)"
                    className="rounded-lg border border-[#E8DFD3] bg-white px-2.5 py-1.5 text-xs text-[#1F1A17] outline-none focus:border-[#C85A32]"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleConfirmAddItem(false)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#1F1A17] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#382F29]"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add to List
                  </button>
                  {isCoordinator && (
                    <button
                      type="button"
                      onClick={() => handleConfirmAddItem(true)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#B97A1B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#9C6514]"
                    >
                      <Users className="h-3.5 w-3.5" /> Add as Group Gift
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPreview(null)}
                    className="text-xs font-medium text-[#6F6259] hover:text-[#1F1A17]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Main Content Grid */}
      <div className={`grid gap-5 ${isCoordinator && !compact ? "lg:grid-cols-3" : "grid-cols-1"}`}>
        {/* Gift Items Column */}
        <div className={isCoordinator && !compact ? "space-y-3 lg:col-span-2" : "space-y-3"}>
          {room.items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D8CBB8] bg-white/70 p-8 text-center">
              <Gift className="mx-auto h-8 w-8 text-[#C85A32]/70" />
              <h3 className="mt-2 text-base font-semibold text-[#1F1A17]">
                No gift ideas added yet
              </h3>
              <p className="mt-1 text-xs text-[#6F6259]">
                Paste any real product URL above to unfurl its title, image, and price live.
              </p>
            </div>
          ) : (
            room.items.map((item) => {
              const coordItem = isCoordinator ? (item as GiftItem) : null;
              const claimedByMe =
                coordItem?.claim?.claimedBy.toLowerCase() === participantName.toLowerCase();

              return (
                <article
                  key={item.id}
                  className="rounded-2xl border border-[#E8DFD3] bg-white p-4 shadow-xs transition hover:border-[#D5C7B6]"
                >
                  <div className="flex gap-3.5">
                    {item.image ? (
                      <img
                        src={item.image}
                        alt={item.title}
                        className="h-20 w-20 shrink-0 rounded-xl border border-[#E8DFD3] object-cover sm:h-24 sm:w-24"
                      />
                    ) : (
                      <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl border border-[#E8DFD3] bg-[#FAF7F2] text-[#C85A32] sm:h-24 sm:w-24">
                        <Gift className="h-7 w-7" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-code text-[11px] uppercase tracking-wider text-[#6F6259]">
                              {item.domain}
                            </span>
                            {item.priceCents && (
                              <span className="font-mono-code rounded-md bg-[#EFE8DD] px-1.5 py-0.5 text-[11px] font-semibold text-[#1F1A17]">
                                {formatMoney(item.priceCents, item.currency)}
                              </span>
                            )}
                          </div>
                          <h3 className="mt-0.5 text-base font-semibold leading-snug text-[#1F1A17]">
                            {item.title}
                          </h3>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-lg p-1.5 text-[#6F6259] hover:bg-[#FAF7F2] hover:text-[#1F1A17]"
                            title="Open product page"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </a>
                          {(isCoordinator || item.addedBy === "recipient") && (
                            <button
                              type="button"
                              onClick={() => removeItem(item.id)}
                              className="rounded-lg p-1.5 text-[#6F6259] hover:bg-red-50 hover:text-red-600"
                              title="Remove item"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      {item.note && (
                        <p className="mt-1 text-xs italic text-[#6F6259]">Note: “{item.note}”</p>
                      )}

                      <p className="mt-1 text-[11px] text-[#9A8D82]">
                        Added by {item.addedByName} ({item.addedBy})
                      </p>

                      {/* Coordinator-Only Atomic Claim & Group Split Controls */}
                      {coordItem && !coordItem.isGroupGift && (
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          {coordItem.claim ? (
                            <>
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold ${
                                  claimedByMe
                                    ? "bg-[#2F6B4F] text-white"
                                    : "bg-[#EFE8DD] text-[#1F1A17]"
                                }`}
                              >
                                <Check className="h-3.5 w-3.5" />
                                Claimed by {coordItem.claim.claimedBy}
                              </span>
                              <button
                                type="button"
                                onClick={() => unclaimItem(item.id)}
                                className="inline-flex items-center gap-1 rounded-xl border border-[#E8DFD3] px-2.5 py-1.5 text-xs font-medium text-[#6F6259] hover:bg-[#FAF7F2] hover:text-[#1F1A17]"
                              >
                                <Unlock className="h-3 w-3" /> Release
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => claimItem(item.id)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1F1A17] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#382F29]"
                              >
                                <Lock className="h-3.5 w-3.5" /> Claim Gift
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  toggleGroupGift(
                                    item.id,
                                    true,
                                    coordItem.priceCents ?? 10000
                                  )
                                }
                                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8DFD3] bg-[#FAF7F2] px-3 py-1.5 text-xs font-semibold text-[#8E5B0F] transition hover:bg-[#EFE8DD]"
                              >
                                <Users className="h-3.5 w-3.5" /> Split as Group Gift
                              </button>
                            </>
                          )}
                        </div>
                      )}

                      {coordItem && coordItem.isGroupGift && (
                        <GroupGiftControls
                          item={coordItem}
                          myName={participantName}
                          onPledge={pledgeItem}
                          onToggleGroupGift={toggleGroupGift}
                        />
                      )}
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>

        {/* Private Coordinator Whisper Notes */}
        {coordRoom && (
          <aside className="flex flex-col rounded-2xl border border-[#E8DFD3] bg-white p-4 shadow-xs">
            <div className="flex items-center gap-2 border-b border-[#E8DFD3] pb-3">
              <MessageSquareLock className="h-4 w-4 text-[#C85A32]" />
              <div>
                <h3 className="text-sm font-semibold text-[#1F1A17]">Coordinator Whispers</h3>
                <p className="text-[11px] text-[#6F6259]">
                  Hidden from {coordRoom.recipientName}’s link
                </p>
              </div>
            </div>

            <div className="my-3 max-h-72 flex-1 space-y-2.5 overflow-y-auto pr-1">
              {coordRoom.whispers.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#9A8D82]">
                  No whispers yet. Coordinate wrapping, delivery, or surprise plans here.
                </p>
              ) : (
                coordRoom.whispers.map((w) => (
                  <div
                    key={w.id}
                    className="rounded-xl border border-[#E8DFD3] bg-[#FAF7F2] px-3 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between text-[11px] text-[#6F6259]">
                      <strong className="text-[#1F1A17]">{w.authorName}</strong>
                      <span>
                        {new Date(w.createdAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <p className="mt-1 text-[#1F1A17]">{w.text}</p>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleWhisperSubmit} className="flex gap-2 border-t border-[#E8DFD3] pt-3">
              <input
                value={whisperText}
                onChange={(e) => setWhisperText(e.target.value)}
                placeholder="Whisper to coordinators..."
                className="flex-1 rounded-xl border border-[#E8DFD3] bg-[#FAF7F2] px-3 py-2 text-xs text-[#1F1A17] outline-none focus:border-[#C85A32] focus:bg-white"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center rounded-xl bg-[#1F1A17] px-3 py-2 text-white hover:bg-[#382F29]"
                aria-label="Send whisper"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </aside>
        )}
      </div>

      <QrModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        roomId={room.id}
        coordToken={coordToken}
      />
    </div>
  );
}
