import {
  ArrowRight,
  Columns2,
  Gift,
  Lock,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
} from "lucide-react";
import { useState } from "react";

interface LandingPageProps {
  onNavigate: (path: string) => void;
}

export function LandingPage({ onNavigate }: LandingPageProps) {
  const [title, setTitle] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [occasion, setOccasion] = useState("Birthday");
  const [creating, setCreating] = useState(false);
  const [launchingSplit, setLaunchingSplit] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const createRoom = async (payload: {
    title: string;
    recipientName: string;
    occasion: string;
  }) => {
    const res = await fetch("/api/rooms", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      coordinatorPath?: string;
      splitPath?: string;
      error?: string;
    };
    if (!res.ok) {
      throw new Error(data.error || "Failed to create room");
    }
    return data;
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      const data = await createRoom({
        title: title.trim() || `${recipientName.trim() || "Family"}'s Gift Room`,
        recipientName: recipientName.trim() || "Maya",
        occasion: occasion.trim() || "Celebration",
      });
      if (data.coordinatorPath) onNavigate(data.coordinatorPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create room");
    } finally {
      setCreating(false);
    }
  };

  const handleLaunchSplitScreen = async () => {
    setLaunchingSplit(true);
    setError(null);
    try {
      const data = await createRoom({
        title: "Maya's 30th Birthday Cart",
        recipientName: "Maya",
        occasion: "Birthday",
      });
      if (data.splitPath) onNavigate(data.splitPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not launch split-screen room");
    } finally {
      setLaunchingSplit(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#1F1A17]">
      {/* Top Nav */}
      <nav className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#C85A32] text-white shadow-xs">
            <Gift className="h-5 w-5" />
          </div>
          <span className="font-serif-editorial text-xl font-semibold tracking-tight">
            QuietCart
          </span>
        </div>
        <div className="flex items-center gap-2 text-xs font-medium text-[#6F6259]">
          <span className="rounded-full border border-[#E8DFD3] bg-white px-3 py-1">
            Powered by Netlify Server &amp; Blobs
          </span>
        </div>
      </nav>

      {/* Hero + Create Card */}
      <main className="mx-auto max-w-6xl px-4 pb-16 pt-6 sm:px-6 sm:pt-10">
        <div className="grid items-start gap-10 lg:grid-cols-12">
          {/* Left Editorial Column */}
          <div className="space-y-6 lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#E8DFD3] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#C85A32]">
              <Sparkles className="h-3.5 w-3.5" />
              Zero Duplicate Gifts. Zero Spoiled Surprises.
            </div>

            <h1 className="text-4xl font-semibold leading-[1.1] tracking-tight text-[#1F1A17] sm:text-5xl">
              Coordinate group gifts{" "}
              <span className="italic text-[#C85A32]">quietly</span> in real time.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-[#6F6259] sm:text-lg">
              One wishlist link for the recipient—strictly stripped of claims and whispers. One
              live WebSocket war room for family &amp; coworkers to lock gifts atomically, split
              big-ticket items, and get phone lock-screen alerts.
            </p>

            {/* Primary Solo-Judge Split-Screen CTA */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleLaunchSplitScreen}
                disabled={launchingSplit}
                className="inline-flex items-center gap-2 rounded-2xl bg-[#1F1A17] px-5 py-3.5 text-sm font-semibold text-white shadow-md transition hover:bg-[#382F29] disabled:opacity-60"
              >
                <Columns2 className="h-4 w-4 text-[#E69A7B]" />
                {launchingSplit ? "Creating Live Room..." : "Launch Live Split-Screen Demo"}
                <ArrowRight className="h-4 w-4" />
              </button>
              <span className="text-xs text-[#6F6259]">
                Opens two real WebSocket clients side by side on Netlify Server
              </span>
            </div>

            {/* Feature Pillars */}
            <div className="grid gap-3 pt-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-[#E8DFD3] bg-white p-4">
                <Lock className="h-5 w-5 text-[#C85A32]" />
                <h3 className="mt-2 text-sm font-semibold">Atomic Claim Locks</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#6F6259]">
                  Server-side locks broadcast instantly over WebSockets so two people never buy the
                  same gift.
                </p>
              </div>
              <div className="rounded-2xl border border-[#E8DFD3] bg-white p-4">
                <Users className="h-5 w-5 text-[#B97A1B]" />
                <h3 className="mt-2 text-sm font-semibold">Live Group Splits</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#6F6259]">
                  Chip in with live split sliders that recalculate remaining balance across every
                  open screen.
                </p>
              </div>
              <div className="rounded-2xl border border-[#E8DFD3] bg-white p-4">
                <ShieldCheck className="h-5 w-5 text-[#2F6B4F]" />
                <h3 className="mt-2 text-sm font-semibold">Server-Masked Recipient Link</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#6F6259]">
                  The recipient’s <span className="font-mono-code">/r/:id</span> view never receives
                  claims, pledges, or coordinator whispers.
                </p>
              </div>
              <div className="rounded-2xl border border-[#E8DFD3] bg-white p-4">
                <Smartphone className="h-5 w-5 text-[#1F1A17]" />
                <h3 className="mt-2 text-sm font-semibold">QR Scan + Phone Push Alerts</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#6F6259]">
                  Scan the room QR on your phone to get VAPID Web Push alerts when gifts are funded.
                </p>
              </div>
            </div>
          </div>

          {/* Right Form Card: Create a New Gift Room */}
          <div className="lg:col-span-5">
            <div className="rounded-3xl border border-[#E8DFD3] bg-white p-6 shadow-sm sm:p-7">
              <h2 className="text-2xl font-semibold text-[#1F1A17]">Create a New Gift Room</h2>
              <p className="mt-1 text-xs text-[#6F6259]">
                Generates a secret Coordinator War Room link and a surprise-safe Recipient link.
              </p>

              {error && (
                <div className="mt-4 rounded-xl border border-[#C85A32]/40 bg-[#C85A32]/10 px-3 py-2 text-xs font-medium text-[#8E3517]">
                  {error}
                </div>
              )}

              <form onSubmit={handleCreateSubmit} className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#1F1A17]">
                    Room Title
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Maya's 30th Birthday"
                    className="mt-1.5 w-full rounded-xl border border-[#E8DFD3] bg-[#FAF7F2] px-3.5 py-2.5 text-sm text-[#1F1A17] outline-none focus:border-[#C85A32] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1F1A17]">
                    Recipient Name
                  </label>
                  <input
                    type="text"
                    required
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    placeholder="e.g. Maya"
                    className="mt-1.5 w-full rounded-xl border border-[#E8DFD3] bg-[#FAF7F2] px-3.5 py-2.5 text-sm text-[#1F1A17] outline-none focus:border-[#C85A32] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1F1A17]">Occasion</label>
                  <select
                    value={occasion}
                    onChange={(e) => setOccasion(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#E8DFD3] bg-[#FAF7F2] px-3.5 py-2.5 text-sm text-[#1F1A17] outline-none focus:border-[#C85A32] focus:bg-white"
                  >
                    <option value="Birthday">Birthday</option>
                    <option value="Wedding">Wedding</option>
                    <option value="Holiday">Holiday</option>
                    <option value="Housewarming">Housewarming</option>
                    <option value="Baby Shower">Baby Shower</option>
                    <option value="Secret Santa">Secret Santa</option>
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={creating}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#C85A32] px-5 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-[#B24B26] disabled:opacity-60"
                >
                  {creating ? "Creating Room..." : "Create Gift Room"}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
