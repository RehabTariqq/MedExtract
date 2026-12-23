import { useState } from "react";
import { askDocumentQuestion, createSavedNote, type QAResponse } from "../api/client";
import EvidencePanel from "./EvidencePanel";

function DocumentQA({ documentId, documentName }: { documentId: string; documentName?: string }) {
  const [question, setQuestion] = useState("");
  const [history, setHistory] = useState<{ question: string; result: QAResponse; saved?: boolean }[]>([]);
  const [loading, setLoading] = useState(false);

  const handleAsk = async () => {
    if (!question.trim()) return;
    setLoading(true);
    try {
      const result = await askDocumentQuestion(documentId, question);
      setHistory((prev) => [...prev, { question, result }]);
      setQuestion("");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Something went wrong. Please try again.";
      setHistory((prev) => [
        ...prev,
        { question, result: { answer: message, sources: [] } },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (index: number) => {
    const entry = history[index];
    if (!entry || entry.saved) return;
    try {
      await createSavedNote({
        title: entry.question,
        content: entry.result.answer,
        category: "insight",
        document_id: documentId,
        document_name: documentName ?? null,
      });
      setHistory((prev) => prev.map((item, i) => (i === index ? { ...item, saved: true } : item)));
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="mt-10 border-t border-[#E3DFD6] pt-8">
      <h3 className="text-sm uppercase tracking-wide text-[#1C2B33]/50 mb-4">
        Ask about this report
      </h3>

      <div className="space-y-6 mb-6">
        {history.map((entry, i) => (
          <div key={i}>
            <div className="flex items-start justify-between gap-2 mb-1">
              <p className="text-sm font-medium">{entry.question}</p>
              {entry.result.sources.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleSave(i)}
                  disabled={entry.saved}
                  className="text-xs text-[#4A7C6E] hover:underline shrink-0 disabled:opacity-50"
                >
                  {entry.saved ? "Saved" : "Save insight"}
                </button>
              )}
            </div>
            <p className="text-sm text-[#1C2B33]/80 leading-relaxed">{entry.result.answer}</p>
            <EvidencePanel sources={entry.result.sources} />
          </div>
        ))}
      </div>

      <div className="flex gap-2">
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleAsk()}
          placeholder="e.g. What was my hemoglobin level?"
          className="flex-1 border border-[#E3DFD6] rounded-sm px-3 py-2 text-sm focus:outline-none focus:border-[#4A7C6E]"
          disabled={loading}
        />
        <button
          onClick={handleAsk}
          disabled={loading}
          className="bg-[#4A7C6E] text-[#FAF9F6] px-4 py-2 rounded-sm text-sm hover:bg-[#3d685c] transition-colors disabled:opacity-50"
        >
          {loading ? "Thinking..." : "Ask"}
        </button>
      </div>
    </div>
  );
}

export default DocumentQA;