import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  createSavedNote,
  deleteSavedNote,
  getSavedNotes,
  type SavedNote,
} from "../api/client";

const CATEGORY_LABELS: Record<string, string> = {
  note: "Personal note",
  doctor_question: "Doctor question",
  insight: "AI insight",
};

function SavedNotes() {
  const [notes, setNotes] = useState<SavedNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>("all");

  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [category, setCategory] = useState<"note" | "doctor_question" | "insight">("note");
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      setNotes(await getSavedNotes());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load saved notes");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const created = await createSavedNote({
        title: title.trim(),
        content: content.trim(),
        category,
      });
      setNotes((prev) => [created, ...prev]);
      setTitle("");
      setContent("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save note");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteSavedNote(id);
      setNotes((prev) => prev.filter((n) => n.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete note");
    }
  };

  const visibleNotes = filter === "all" ? notes : notes.filter((n) => n.category === filter);

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#1C2B33]">
      <header className="border-b border-[#E3DFD6] px-8 py-5 flex items-center justify-between">
        <Link to="/" className="font-serif-display text-2xl">MedExtract</Link>
        <span className="text-sm text-[#4A7C6E]">Document Intelligence</span>
      </header>

      <main className="max-w-2xl mx-auto px-8 py-12">
        <Link to="/" className="text-sm text-[#4A7C6E] hover:underline">&larr; Back to reports</Link>
        <h2 className="font-serif-display text-3xl mt-4 mb-2">Saved notes &amp; insights</h2>
        <p className="text-sm text-[#1C2B33]/60 mb-8">
          Save personal observations, questions for your next appointment, or key AI findings.
        </p>

        <form onSubmit={handleSave} className="border border-[#E3DFD6] rounded-sm p-5 mb-8 space-y-3 bg-white/40">
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Title (e.g. Follow up on Hemoglobin)"
              className="flex-1 border border-[#E3DFD6] rounded-sm px-3 py-2 text-sm bg-[#FAF9F6] focus:outline-none focus:border-[#4A7C6E]"
              disabled={saving}
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as "note" | "doctor_question" | "insight")}
              className="border border-[#E3DFD6] rounded-sm px-3 py-2 text-sm bg-[#FAF9F6] focus:outline-none focus:border-[#4A7C6E]"
              disabled={saving}
            >
              <option value="note">Personal note</option>
              <option value="doctor_question">Doctor question</option>
              <option value="insight">AI insight</option>
            </select>
          </div>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Write your note, symptom context, or question to discuss..."
            rows={3}
            className="w-full border border-[#E3DFD6] rounded-sm px-3 py-2 text-sm bg-[#FAF9F6] focus:outline-none focus:border-[#4A7C6E]"
            disabled={saving}
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving || !title.trim() || !content.trim()}
              className="bg-[#4A7C6E] text-[#FAF9F6] px-4 py-2 rounded-sm text-sm hover:bg-[#3d685c] transition-colors disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save note"}
            </button>
          </div>
        </form>

        {error && <p className="text-[#C77D3C] text-sm mb-4">{error}</p>}

        <div className="flex gap-2 mb-6 flex-wrap">
          {[
            { key: "all", label: "All" },
            { key: "note", label: "Notes" },
            { key: "doctor_question", label: "Doctor questions" },
            { key: "insight", label: "AI insights" },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setFilter(tab.key)}
              className={`text-xs px-3 py-1 rounded-sm border transition-colors ${
                filter === tab.key
                  ? "border-[#4A7C6E] bg-[#4A7C6E] text-[#FAF9F6]"
                  : "border-[#E3DFD6] text-[#1C2B33]/70 hover:border-[#4A7C6E]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {loading ? (
          <p className="text-sm text-[#1C2B33]/50">Loading saved notes...</p>
        ) : visibleNotes.length === 0 ? (
          <p className="text-sm text-[#1C2B33]/50">No saved items yet.</p>
        ) : (
          <div className="space-y-4">
            {visibleNotes.map((note) => (
              <div key={note.id} className="border border-[#E3DFD6] rounded-sm p-4">
                <div className="flex items-start justify-between gap-4 mb-2">
                  <div>
                    <span className="text-xs px-2 py-0.5 rounded-sm bg-[#4A7C6E]/10 text-[#4A7C6E] mr-2">
                      {CATEGORY_LABELS[note.category] || note.category}
                    </span>
                    <span className="text-xs text-[#1C2B33]/40">
                      {new Date(note.created_at).toLocaleDateString()}
                    </span>
                    <h3 className="font-medium text-sm mt-2">{note.title}</h3>
                  </div>
                  <button
                    onClick={() => handleDelete(note.id)}
                    className="text-xs text-red-700 hover:underline shrink-0"
                  >
                    Delete
                  </button>
                </div>
                <p className="text-sm text-[#1C2B33]/80 whitespace-pre-wrap leading-relaxed">
                  {note.content}
                </p>
                {note.document_id && (
                  <Link
                    to={`/documents/${note.document_id}`}
                    className="inline-block mt-2 text-xs text-[#4A7C6E] hover:underline"
                  >
                    From report: {note.document_name || "View report"} &rarr;
                  </Link>
                )}
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

export default SavedNotes;
