import { Check, Copy, QrCode, Smartphone, X } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";

interface QrModalProps {
  open: boolean;
  onClose: () => void;
  roomId: string;
  coordToken?: string;
}

export function QrModal({ open, onClose, roomId, coordToken }: QrModalProps) {
  const [activeTab, setActiveTab] = useState<"coordinator" | "recipient">(
    coordToken ? "coordinator" : "recipient"
  );
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const coordinatorUrl = coordToken ? `${origin}/c/${roomId}/${coordToken}` : "";
  const recipientUrl = `${origin}/r/${roomId}`;
  const currentUrl = activeTab === "coordinator" && coordToken ? coordinatorUrl : recipientUrl;

  useEffect(() => {
    if (!open || !currentUrl) return;
    QRCode.toDataURL(currentUrl, {
      width: 240,
      margin: 2,
      color: {
        dark: "#1F1A17",
        light: "#FFFFFF",
      },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(""));
  }, [open, currentUrl]);

  if (!open) return null;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(currentUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F1A17]/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-[#E8DFD3] bg-[#FAF7F2] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#C85A32]/12 text-[#C85A32]">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-[#1F1A17]">Share Room &amp; Phone Scan</h3>
              <p className="text-xs text-[#6F6259]">
                Scan on mobile to join &amp; enable lock-screen push alerts
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#6F6259] hover:bg-[#E8DFD3]/60 hover:text-[#1F1A17]"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {coordToken && (
          <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-[#EFE8DD] p-1">
            <button
              onClick={() => setActiveTab("coordinator")}
              className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                activeTab === "coordinator"
                  ? "bg-white text-[#1F1A17] shadow-xs"
                  : "text-[#6F6259] hover:text-[#1F1A17]"
              }`}
            >
              Coordinators War Room
            </button>
            <button
              onClick={() => setActiveTab("recipient")}
              className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                activeTab === "recipient"
                  ? "bg-white text-[#1F1A17] shadow-xs"
                  : "text-[#6F6259] hover:text-[#1F1A17]"
              }`}
            >
              Recipient Wishlist
            </button>
          </div>
        )}

        <div className="mt-5 flex flex-col items-center rounded-2xl border border-[#E8DFD3] bg-white p-5">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt="Room QR Code"
              className="h-52 w-52 rounded-lg"
            />
          ) : (
            <div className="flex h-52 w-52 items-center justify-center text-xs text-[#6F6259]">
              Generating QR...
            </div>
          )}

          <div className="mt-3 flex items-center gap-1.5 text-xs font-medium text-[#6F6259]">
            <Smartphone className="h-3.5 w-3.5 text-[#C85A32]" />
            <span>
              {activeTab === "coordinator"
                ? "Secret link for gift-givers only"
                : "Safe link for the recipient (claims & whispers stripped)"}
            </span>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-2">
          <input
            readOnly
            value={currentUrl}
            className="font-mono-code w-full rounded-xl border border-[#E8DFD3] bg-white px-3 py-2.5 text-xs text-[#1F1A17] outline-none"
          />
          <button
            onClick={handleCopy}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#1F1A17] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#382F29]"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </div>
    </div>
  );
}
