import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  deleteDocument,
  getDocuments,
  updateDocument,
  uploadDocument,
  type DocumentItem,
} from "./api/client";

const NOTES = [
  "Reference ranges vary by lab — always compare your result to the range printed on that specific report.",
  "A single out-of-range value often means less than a trend across several reports.",
  "Hemoglobin, glucose, and lipid panels are among the most commonly tracked values over time.",
  "Units matter: the same test can be reported in different units depending on the lab.",
];

function App() {
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [noteIndex, setNoteIndex] = useState(0);
  const [filter, setFilter] = useState<"all" | "starred" | "processed" | "failed">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    const interval = setInterval(() => {
      setNoteIndex((i) => (i + 1) % NOTES.length);
    }, 6000);
    return () => clearInterval(interval);
  }, []);

  const loadDocuments = async () => {
    try {
      const docs = await getDocuments();
      setDocuments(docs);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load documents");
    }
  };

  useEffect(() => {
    loadDocuments();
  }, []);

  const hasProcessing = documents.some((d) => d.status === "processing");

  // Keep refreshing the list while any report is still being processed.
  useEffect(() => {
    if (!hasProcessing) return;
    const timer = setInterval(loadDocuments, 3000);
    return () => clearInterval(timer);
  }, [hasProcessing]);

  const doUpload = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
      await uploadDocument(file);
      await loadDocuments();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleToggleStar = async (doc: DocumentItem) => {
    try {
      const updated = await updateDocument(doc.id, { starred: !doc.starred });
      setDocuments((prev) => prev.map((d) => (d.id === doc.id ? updated : d)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update report");
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    setError(null);
    try {
      await deleteDocument(id);
      setDocuments((prev) => prev.filter((d) => d.id !== id));
      setConfirmDeleteId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete report");
    } finally {
      setDeletingId(null);
    }
  };

  const visibleDocuments = documents.filter((doc) => {
    if (filter === "starred" && !doc.starred) return false;
    if (filter === "processed" && doc.status !== "processed") return false;
    if (filter === "failed" && doc.status !== "failed") return false;
    if (searchQuery.trim() && !doc.filename.toLowerCase().includes(searchQuery.trim().toLowerCase())) {
      return false;
    }
    return true;
  });

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) await doUpload(file);
    e.target.value = "";
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) await doUpload(file);
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#1C2B33]">
      <header className="border-b border-[#E3DFD6] px-8 py-5 flex items-baseline justify-between">
        <div className="flex items-center gap-2">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#4A7C6E" strokeWidth="1.6">
            <path d="M4 4h16v16H4z" strokeLinejoin="round" />
            <path d="M8 9h8M8 13h5" strokeLinecap="round" />
            <circle cx="16" cy="16" r="2.4" />
          </svg>
          <h1 className="font-serif-display text-2xl">MedExtract</h1>
        </div>
        <span className="text-sm text-[#4A7C6E]">Document Intelligence</span>
      </header>

      <main className="max-w-2xl mx-auto px-8 py-16">
        <h2 className="font-serif-display text-4xl leading-tight mb-4">
          Read your medical reports like someone explained them to you.
        </h2>
        <p className="text-[#1C2B33]/70 leading-relaxed mb-10">
          Upload a report, and MedExtract pulls out the values, tracks them over time,
          and answers questions grounded in what your documents actually say.
        </p>

        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          className={`relative border rounded-sm px-6 py-10 text-center transition-all duration-200 ${
            dragOver
              ? "border-[#4A7C6E] bg-[#4A7C6E]/5 scale-[1.01]"
              : "border-dashed border-[#E3DFD6]"
          }`}
        >
          <svg
            className={`mx-auto mb-3 transition-transform duration-300 ${dragOver ? "-translate-y-1" : ""}`}
            width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#4A7C6E" strokeWidth="1.5"
          >
            <path d="M12 3v12" strokeLinecap="round" />
            <path d="M7 8l5-5 5 5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2" strokeLinecap="round" />
          </svg>
          <p className="text-sm text-[#1C2B33]/60 mb-4">
            Drag a PDF report here, or
          </p>
          <label className="inline-block bg-[#4A7C6E] text-[#FAF9F6] px-5 py-2.5 rounded-sm hover:bg-[#3d685c] transition-colors cursor-pointer text-sm">
            {uploading ? "Uploading..." : "Choose a file"}
            <input
              type="file"
              accept="application/pdf"
              className="hidden"
              onChange={handleFileChange}
              disabled={uploading}
            />
          </label>
        </div>

        {error && <p className="text-[#C77D3C] text-sm mt-3">{error}</p>}

        <div className="mt-6 text-xs text-[#1C2B33]/50 leading-relaxed border-l-2 border-[#E3DFD6] pl-3 min-h-[2.5rem] transition-opacity duration-500">
          {NOTES[noteIndex]}
        </div>
        <nav className="mt-4 flex flex-col items-start gap-2">
          <Link to="/ask" className="text-sm text-[#4A7C6E] hover:underline">
            Ask a question across all your reports &rarr;
          </Link>
          <Link to="/tests/history" className="text-sm text-[#4A7C6E] hover:underline">
            Track a test over time &rarr;
          </Link>
          <Link to="/search" className="text-sm text-[#4A7C6E] hover:underline">
            Search your reports &rarr;
          </Link>
          <Link to="/agent" className="text-sm text-[#4A7C6E] hover:underline">
            Ask the assistant &rarr;
          </Link>
          <Link to="/saved" className="text-sm text-[#4A7C6E] hover:underline">
            Saved notes &amp; insights &rarr;
          </Link>
        </nav>

        <div className="mt-12">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
            <h3 className="text-sm uppercase tracking-wide text-[#1C2B33]/50">
              Your reports ({documents.length})
            </h3>
            {documents.length > 0 && (
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by filename..."
                className="border border-[#E3DFD6] rounded-sm px-2.5 py-1 text-xs focus:outline-none focus:border-[#4A7C6E] sm:w-48"
              />
            )}
          </div>

          {documents.length > 0 && (
            <div className="flex gap-2 mb-4 flex-wrap">
              {(["all", "starred", "processed", "failed"] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setFilter(tab)}
                  className={`text-xs px-2.5 py-1 rounded-sm border capitalize transition-colors ${
                    filter === tab
                      ? "border-[#4A7C6E] bg-[#4A7C6E] text-[#FAF9F6]"
                      : "border-[#E3DFD6] text-[#1C2B33]/70 hover:border-[#4A7C6E]"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          )}

          {visibleDocuments.length === 0 ? (
            <p className="text-[#1C2B33]/50 text-sm">
              {documents.length === 0 ? "No reports uploaded yet." : "No reports match this filter."}
            </p>
          ) : (
            <ul className="divide-y divide-[#E3DFD6]">
              {visibleDocuments.map((doc) => (
                <li
                  key={doc.id}
                  className="py-3 flex items-center justify-between gap-3 hover:bg-[#4A7C6E]/5 px-2 -mx-2 rounded-sm transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => handleToggleStar(doc)}
                      title={doc.starred ? "Unpin report" : "Pin report"}
                      className={`text-sm leading-none shrink-0 ${
                        doc.starred ? "text-[#C77D3C]" : "text-[#1C2B33]/25 hover:text-[#C77D3C]"
                      }`}
                    >
                      {doc.starred ? "★" : "☆"}
                    </button>
                    <Link to={`/documents/${doc.id}`} className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 truncate">
                        <span className="truncate text-sm">{doc.filename}</span>
                      </div>
                      <div className="text-xs text-[#1C2B33]/45 mt-0.5">
                        {doc.report_date || new Date(doc.uploaded_at).toLocaleDateString()}
                        {typeof doc.test_count === "number" && doc.status === "processed"
                          ? ` · ${doc.test_count} test${doc.test_count === 1 ? "" : "s"}`
                          : ""}
                        {doc.lab_name ? ` · ${doc.lab_name}` : ""}
                      </div>
                    </Link>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-xs px-2 py-0.5 rounded-sm ${
                        doc.status === "processed"
                          ? "text-[#4A7C6E] bg-[#4A7C6E]/10"
                          : doc.status === "failed"
                            ? "text-red-700 bg-red-700/10"
                            : "text-[#C77D3C] bg-[#C77D3C]/10"
                      }`}
                    >
                      {doc.status}
                    </span>

                    {confirmDeleteId === doc.id ? (
                      <div className="flex items-center gap-1.5 text-xs">
                        <button
                          type="button"
                          onClick={() => handleDelete(doc.id)}
                          disabled={deletingId === doc.id}
                          className="text-red-700 font-medium hover:underline disabled:opacity-50"
                        >
                          {deletingId === doc.id ? "Deleting..." : "Confirm"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-[#1C2B33]/50 hover:underline"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(doc.id)}
                        title="Delete report"
                        className="text-xs text-[#1C2B33]/40 hover:text-red-700 px-1"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>
    </div>
  );
}

export default App;