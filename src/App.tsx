import { ArrowLeft, Columns2 } from "lucide-react";
import { useEffect, useState } from "react";
import { RoomWorkspace } from "./components/RoomWorkspace";
import { LandingPage } from "./pages/LandingPage";
import { SplitScreenPage } from "./pages/SplitScreenPage";

export function App() {
  const [pathname, setPathname] = useState(() => window.location.pathname);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = (path: string) => {
    if (path === pathname) return;
    window.history.pushState({}, "", path);
    setPathname(path);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Match /split/:roomId/:coordToken
  const splitMatch = pathname.match(/^\/split\/([^/]+)\/([^/]+)\/?$/);
  if (splitMatch) {
    return (
      <SplitScreenPage
        roomId={decodeURIComponent(splitMatch[1])}
        coordToken={decodeURIComponent(splitMatch[2])}
        onNavigate={navigate}
      />
    );
  }

  // Match /c/:roomId/:coordToken
  const coordMatch = pathname.match(/^\/c\/([^/]+)\/([^/]+)\/?$/);
  if (coordMatch) {
    const roomId = decodeURIComponent(coordMatch[1]);
    const coordToken = decodeURIComponent(coordMatch[2]);
    return (
      <div className="min-h-screen bg-[#FAF7F2]">
        <div className="border-b border-[#E8DFD3] bg-white px-4 py-2.5 sm:px-6">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => navigate("/")}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6F6259] hover:text-[#1F1A17]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> QuietCart Home
            </button>
            <button
              type="button"
              onClick={() => navigate(`/split/${roomId}/${coordToken}`)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8DFD3] bg-[#FAF7F2] px-3 py-1.5 text-xs font-semibold text-[#1F1A17] hover:bg-[#EFE8DD]"
            >
              <Columns2 className="h-3.5 w-3.5 text-[#C85A32]" /> Split-Screen View
            </button>
          </div>
        </div>
        <RoomWorkspace
          roomId={roomId}
          role="coordinator"
          coordToken={coordToken}
          initialName="Alex"
          onNavigate={navigate}
        />
      </div>
    );
  }

  // Match /r/:roomId
  const recipientMatch = pathname.match(/^\/r\/([^/]+)\/?$/);
  if (recipientMatch) {
    const roomId = decodeURIComponent(recipientMatch[1]);
    return (
      <div className="min-h-screen bg-[#FAF7F2]">
        <div className="border-b border-[#E8DFD3] bg-white px-4 py-2.5 sm:px-6">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => navigate("/")}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6F6259] hover:text-[#1F1A17]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> QuietCart Home
            </button>
            <span className="text-xs font-medium text-[#2F6B4F]">Recipient Wishlist</span>
          </div>
        </div>
        <RoomWorkspace
          roomId={roomId}
          role="recipient"
          initialName="Recipient"
          onNavigate={navigate}
        />
      </div>
    );
  }

  return <LandingPage onNavigate={navigate} />;
}

export default App;
