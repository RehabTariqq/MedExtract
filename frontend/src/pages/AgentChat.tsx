import { useState } from "react";
import { Link } from "react-router-dom";
import { agentChat, createSavedNote } from "../api/client";

function AgentChat() {
  const [message, setMessage] = useState("");
  const [history, setHistory] = useState<{ role: "user" | "assistant"; text: string; saved?: boolean }[]>([]);
  const [loading, setLoading] = useState(false);

  const send = async () => {
    if (!message.trim()) return;
    const userMsg = message;
    setHistory((prev) => [...prev, { role: "user", text: userMsg }]);
    setMessage("");
    setLoading(true);
    try {
      const result = await agentChat(userMsg);
      setHistory((prev) => [...prev, { role: "assistant", text: result.answer }]);
    } catch (err) {
      const text = err instanceof Error ? err.message : "Something went wrong.";
      setHistory((prev) => [...prev, { role: "assistant", text }]);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (index: number) => {
    const entry = history[index];
    if (!entry || entry.role !== "assistant" || entry.saved) return;
    const promptText = history[index - 1]?.role === "user" ? history[index - 1].text : "Assistant note";
    try {
      await createSavedNote({
        title: promptText.slice(0, 80),
        content: entry.text,
        category: "insight",
      });
      setHistory((prev) => prev.map((item, i) => (i === index ? { ...item, saved: true } : item)));
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#1C2B33]">
      <header className="border-b border-[#E3DFD6] px-8 py-5 flex items-center justify-between">
        <Link to="/" className="font-serif-display text-2xl">MedExtract</Link>
        <div className="flex items-center gap-4">
          <Link to="/saved" className="text-xs text-[#4A7C6E] hover:underline">Saved notes</Link>
          <span className="text-sm text-[#4A7C6E]">Document Intelligence</span>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-8 py-12">
        <Link to="/" className="text-sm text-[#4A7C6E] hover:underline">&larr; Back to reports</Link>
        <h2 className="font-serif-display text-3xl mt-4 mb-6">Ask the assistant</h2>

        <div className="space-y-4 mb-6 min-h-[200px]">
          {history.map((m, i) => (
            <div key={i} className={m.role === "user" ? "font-medium" : "text-[#1C2B33]/80 flex items-start justify-between gap-3"}>
              <span className="whitespace-pre-wrap">{m.text}</span>
              {m.role === "assistant" && (
                <button
                  type="button"
                  onClick={() => handleSave(i)}
                  disabled={m.saved}
                  className="text-xs text-[#4A7C6E] hover:underline shrink-0 disabled:opacity-50"
                >
                  {m.saved ? "Saved" : "Save"}
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="flex gap-2">
          <input
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && send()}
            placeholder="e.g. Compare my last two CBC reports"
            className="flex-1 border border-[#E3DFD6] rounded-sm px-3 py-2 text-sm focus:outline-none focus:border-[#4A7C6E]"
            disabled={loading}
          />
          <button onClick={send} disabled={loading} className="bg-[#4A7C6E] text-[#FAF9F6] px-4 py-2 rounded-sm text-sm hover:bg-[#3d685c] transition-colors">
            {loading ? "..." : "Send"}
          </button>
        </div>
      </main>
    </div>
  );
}

export default AgentChat;