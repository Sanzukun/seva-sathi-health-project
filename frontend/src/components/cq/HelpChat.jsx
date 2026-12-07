import { useRef, useState } from "react";
import { MessageCircleQuestion, RotateCcw, Send, X } from "lucide-react";
import { API } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";

const newSession = () => window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;

async function streamAnswer(body, onDelta) {
  const res = await fetch(`${API}/public/help/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) {
    const j = await res.json().catch(() => ({}));
    throw new Error(typeof j.detail === "string" ? j.detail : "The help assistant is unavailable right now.");
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const parts = buf.split("\n\n");
    buf = parts.pop();
    for (const p of parts) {
      if (!p.startsWith("data: ")) continue;
      const ev = JSON.parse(p.slice(6));
      if (ev.error) throw new Error(ev.error);
      if (ev.delta) onDelta(ev.delta);
    }
  }
}

const Bubble = ({ m, i }) => (
  <div data-testid={`help-msg-${i}`} className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${m.role === "user" ? "ml-auto bg-cq-ink text-white" : m.error ? "bg-red-50 text-red-800" : "bg-cq-cream"}`}>
    {m.text || "…"}
  </div>
);

export default function HelpChat() {
  const { t, lang } = useT();
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const session = useRef(newSession());
  const endRef = useRef(null);
  const scroll = () => setTimeout(() => endRef.current?.scrollIntoView({ block: "end" }), 0);
  const reset = () => {
    session.current = newSession();
    setMsgs([]);
    setInput("");
  };

  const send = async (e) => {
    e?.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    setBusy(true);
    setMsgs((m) => [...m, { role: "user", text }, { role: "assistant", text: "" }]);
    scroll();
    try {
      await streamAnswer({ session_id: session.current, message: text, lang }, (d) => {
        setMsgs((m) => [...m.slice(0, -1), { ...m[m.length - 1], text: m[m.length - 1].text + d }]);
        scroll();
      });
    } catch (err) {
      setMsgs((m) => [...m.slice(0, -1), { role: "assistant", text: err.message, error: true }]);
    } finally {
      setBusy(false);
      scroll();
    }
  };

  return (
    <>
      <button data-testid="help-chat-open" onClick={() => setOpen(true)} className="fixed bottom-28 right-4 z-30 inline-flex h-12 items-center gap-2 rounded-full bg-cq-ink px-4 font-semibold text-white shadow-lg transition-transform hover:-translate-y-0.5 sm:bottom-6">
        <MessageCircleQuestion className="h-5 w-5" /> {t("helpBtn")}
      </button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="flex w-full flex-col gap-3 bg-white p-0 sm:max-w-md [&>button]:hidden" data-testid="help-chat-panel">
          <SheetHeader className="border-b border-cq-line p-4 text-left">
            <div className="flex items-center justify-between">
              <SheetTitle>{t("helpTitle")}</SheetTitle>
              <div className="flex items-center gap-3">
                {msgs.length > 0 && (
                  <button data-testid="help-chat-new" disabled={busy} onClick={reset} className="inline-flex items-center gap-1 text-sm font-semibold text-cq-accent disabled:opacity-40">
                    <RotateCcw className="h-4 w-4" /> {t("helpNew")}
                  </button>
                )}
                <button data-testid="help-chat-close" onClick={() => setOpen(false)} aria-label="Close"><X className="h-5 w-5" /></button>
              </div>
            </div>
            <SheetDescription className="text-xs">{t("helpNote")}</SheetDescription>
          </SheetHeader>
          <div className="flex-1 space-y-3 overflow-y-auto px-4" data-testid="help-chat-messages">
            <p className="rounded-2xl bg-amber-50 p-3 text-xs text-amber-900">{t("emergency")}</p>
            {msgs.length === 0 && <p className="text-sm text-cq-muted">{t("helpHint")}</p>}
            {msgs.map((m, i) => <Bubble key={i} m={m} i={i} />)}
            <p className="text-[11px] text-cq-muted">{t("helpPrivacy")}</p>
            <div ref={endRef} />
          </div>
          <form onSubmit={send} className="flex gap-2 border-t border-cq-line p-3">
            <input data-testid="help-chat-input" value={input} maxLength={500} onChange={(e) => setInput(e.target.value)} placeholder={t("helpPh")}
              className="h-12 flex-1 rounded-xl border-2 border-cq-line px-3 text-base outline-none focus:border-cq-accent" />
            <button data-testid="help-chat-send" disabled={busy || !input.trim()} className="grid h-12 w-12 place-items-center rounded-xl bg-cq-accent text-white disabled:opacity-50" aria-label="Send">
              <Send className="h-5 w-5" />
            </button>
          </form>
        </SheetContent>
      </Sheet>
    </>
  );
}
