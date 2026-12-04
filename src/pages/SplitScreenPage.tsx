import { ArrowLeft, Columns2, Lock, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { RoomWorkspace } from "../components/RoomWorkspace";
import type { Role } from "../types/room";

interface SplitScreenPageProps {
  roomId: string;
  coordToken: string;
  onNavigate: (path: string) => void;
}

export function SplitScreenPage({ roomId, coordToken, onNavigate }: SplitScreenPageProps) {
  const [leftRole, setLeftRole] = useState<Role>("coordinator");
  const [rightRole, setRightRole] = useState<Role>("coordinator");

  return (
    <div className="min-h-screen bg-[#F3ECE2] text-[#1F1A17]">
      {/* Top Control Bar */}
      <div className="border-b border-[#E8DFD3] bg-white px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate("/")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8DFD3] px-3 py-1.5 text-xs font-semibold text-[#1F1A17] hover:bg-[#FAF7F2]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Home
            </button>
            <div className="flex items-center gap-2">
              <Columns2 className="h-4 w-4 text-[#C85A32]" />
              <span className="text-sm font-semibold">Live Split-Screen Mode</span>
              <span className="hidden rounded-full bg-[#EFE8DD] px-2.5 py-0.5 font-mono-code text-[11px] text-[#6F6259] sm:inline">
                Room {roomId} · 2 Real WebSockets
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => onNavigate(`/r/${roomId}`)}
              className="rounded-xl border border-[#E8DFD3] bg-[#FAF7F2] px-3 py-1.5 font-semibold text-[#2F6B4F] hover:bg-[#EFE8DD]"
            >
              Open Recipient URL (/r/{roomId})
            </button>
            <button
              type="button"
              onClick={() => onNavigate(`/c/${roomId}/${coordToken}`)}
              className="rounded-xl bg-[#1F1A17] px-3 py-1.5 font-semibold text-white hover:bg-[#382F29]"
            >
              Open Full War Room
            </button>
          </div>
        </div>
      </div>

      {/* Two Live WebSocket Panes */}
      <div className="mx-auto grid max-w-7xl gap-4 p-4 lg:grid-cols-2">
        {/* Left Pane */}
        <section className="rounded-3xl border border-[#E8DFD3] bg-[#FAF7F2] p-3 shadow-xs">
          <div className="mb-3 flex items-center justify-between rounded-2xl border border-[#E8DFD3] bg-white px-3.5 py-2">
            <span className="text-xs font-semibold text-[#1F1A17]">
              Client A · {leftRole === "coordinator" ? "Alex (Coordinator)" : "Maya (Recipient)"}
            </span>
            <div className="inline-flex rounded-xl bg-[#EFE8DD] p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setLeftRole("coordinator")}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition ${
                  leftRole === "coordinator" ? "bg-white text-[#C85A32] shadow-xs" : "text-[#6F6259]"
                }`}
              >
                <Lock className="h-3 w-3" /> Coordinator
              </button>
              <button
                type="button"
                onClick={() => setLeftRole("recipient")}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition ${
                  leftRole === "recipient" ? "bg-white text-[#2F6B4F] shadow-xs" : "text-[#6F6259]"
                }`}
              >
                <ShieldCheck className="h-3 w-3" /> Recipient
              </button>
            </div>
          </div>

          <RoomWorkspace
            key={`left-${leftRole}`}
            roomId={roomId}
            role={leftRole}
            coordToken={leftRole === "coordinator" ? coordToken : undefined}
            initialName={leftRole === "coordinator" ? "Alex" : "Maya"}
            compact
            onNavigate={onNavigate}
          />
        </section>

        {/* Right Pane */}
        <section className="rounded-3xl border border-[#E8DFD3] bg-[#FAF7F2] p-3 shadow-xs">
          <div className="mb-3 flex items-center justify-between rounded-2xl border border-[#E8DFD3] bg-white px-3.5 py-2">
            <span className="text-xs font-semibold text-[#1F1A17]">
              Client B · {rightRole === "coordinator" ? "Jordan (Coordinator)" : "Maya (Recipient)"}
            </span>
            <div className="inline-flex rounded-xl bg-[#EFE8DD] p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setRightRole("coordinator")}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition ${
                  rightRole === "coordinator" ? "bg-white text-[#C85A32] shadow-xs" : "text-[#6F6259]"
                }`}
              >
                <Lock className="h-3 w-3" /> Coordinator
              </button>
              <button
                type="button"
                onClick={() => setRightRole("recipient")}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition ${
                  rightRole === "recipient" ? "bg-white text-[#2F6B4F] shadow-xs" : "text-[#6F6259]"
                }`}
              >
                <ShieldCheck className="h-3 w-3" /> Recipient
              </button>
            </div>
          </div>

          <RoomWorkspace
            key={`right-${rightRole}`}
            roomId={roomId}
            role={rightRole}
            coordToken={rightRole === "coordinator" ? coordToken : undefined}
            initialName={rightRole === "coordinator" ? "Jordan" : "Maya"}
            compact
            onNavigate={onNavigate}
          />
        </section>
      </div>
    </div>
  );
}
