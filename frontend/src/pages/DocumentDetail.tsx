import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import DocumentQA from "../components/DocumentQA";
import {
  deleteDocument,
  getDocument,
  getDocumentSummary,
  getDocumentTests,
  reprocessDocument,
  saveDocumentTests,
  updateDocument,
  type DocumentItem,
  type MedicalTest,
} from "../api/client";

const statusStyles: Record<string, string> = {
  normal: "text-[#4A7C6E] bg-[#4A7C6E]/10",
  high: "text-[#C77D3C] bg-[#C77D3C]/10",
  low: "text-[#C77D3C] bg-[#C77D3C]/10",
  unclear: "text-[#1C2B33]/50 bg-[#1C2B33]/5",
};

function csvEscape(value: string | number | null | undefined): string {
  const s = value == null ? "" : String(value);
  return `"${s.replace(/"/g, '""')}"`;
}

function DocumentDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [document, setDocument] = useState<DocumentItem | null>(null);
  const [tests, setTests] = useState<MedicalTest[]>([]);
  const [summary, setSummary] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Editable report metadata & personal notes
  const [reportDate, setReportDate] = useState("");
  const [labName, setLabName] = useState("");
  const [notes, setNotes] = useState("");
  const [savingMeta, setSavingMeta] = useState(false);
  const [metaSavedMsg, setMetaSavedMsg] = useState<string | null>(null);

  // Editable tests state
  const [editingTests, setEditingTests] = useState(false);
  const [draftTests, setDraftTests] = useState<MedicalTest[]>([]);
  const [savingTests, setSavingTests] = useState(false);

  // Delete confirmation
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const doc = await getDocument(id);
      setDocument(doc);
      setReportDate(doc.report_date || "");
      setLabName(doc.lab_name || "");
      setNotes(doc.notes || "");
      if (doc.status !== "processing") {
        const [testResults, summaryResult] = await Promise.all([
          getDocumentTests(id),
          getDocumentSummary(id),
        ]);
        setTests(testResults);
        setSummary(summaryResult.summary);
      }
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load this report");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  // While the backend is still working, check again every 3 seconds.
  useEffect(() => {
    if (document?.status !== "processing") return;
    const timer = setInterval(load, 3000);
    return () => clearInterval(timer);
  }, [document?.status, load]);

  const handleReprocess = async () => {
    if (!id) return;
    try {
      setDocument(await reprocessDocument(id));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not reprocess");
    }
  };

  const handleToggleStar = async () => {
    if (!id || !document) return;
    try {
      const updated = await updateDocument(id, { starred: !document.starred });
      setDocument(updated);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not update report");
    }
  };

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setSavingMeta(true);
    setMetaSavedMsg(null);
    setLoadError(null);
    try {
      const updated = await updateDocument(id, {
        report_date: reportDate || null,
        lab_name: labName || null,
        notes,
      });
      setDocument(updated);
      setMetaSavedMsg("Saved");
      setTimeout(() => setMetaSavedMsg(null), 2500);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not save report details");
    } finally {
      setSavingMeta(false);
    }
  };

  const startEditingTests = () => {
    setDraftTests(tests.map((t) => ({ ...t })));
    setEditingTests(true);
  };

  const updateDraftField = (index: number, field: keyof MedicalTest, value: string) => {
    setDraftTests((prev) =>
      prev.map((row, idx) =>
        idx === index ? { ...row, [field]: value === "" && (field === "unit" || field === "reference_range") ? null : value } : row,
      ),
    );
  };

  const addDraftTest = () => {
    setDraftTests((prev) => [
      ...prev,
      {
        test_name: "",
        value: "",
        unit: null,
        reference_range: null,
        status: "unclear",
        category: null,
        page_number: null,
        source_text: "Manual entry",
      },
    ]);
  };

  const removeDraftTest = (index: number) => {
    setDraftTests((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSaveTests = async () => {
    if (!id) return;
    const cleaned = draftTests.filter((t) => t.test_name.trim() && t.value.trim());
    setSavingTests(true);
    setLoadError(null);
    try {
      const saved = await saveDocumentTests(id, cleaned);
      setTests(saved);
      setEditingTests(false);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not save tests");
    } finally {
      setSavingTests(false);
    }
  };

  const handleExportCsv = () => {
    if (!document) return;
    const header = ["Test Name", "Value", "Unit", "Reference Range", "Status", "Category", "Page"];
    const rows = tests.map((t) =>
      [t.test_name, t.value, t.unit, t.reference_range, t.status, t.category, t.page_number]
        .map(csvEscape)
        .join(","),
    );
    const csv = [header.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = window.document.createElement("a");
    a.href = url;
    a.download = `${document.filename.replace(/\.pdf$/i, "")}-tests.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDelete = async () => {
    if (!id) return;
    setDeleting(true);
    setLoadError(null);
    try {
      await deleteDocument(id);
      navigate("/");
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not delete report");
      setDeleting(false);
    }
  };

  if (loading) {
    return <div className="max-w-3xl mx-auto px-8 py-16 text-[#1C2B33]/50">Loading...</div>;
  }

  const processing = document?.status === "processing";

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#1C2B33]">
      <header className="border-b border-[#E3DFD6] px-8 py-5 flex items-center justify-between">
        <Link to="/" className="font-serif-display text-2xl">MedExtract</Link>
        <div className="flex items-center gap-4">
          <Link to="/saved" className="text-xs text-[#4A7C6E] hover:underline">Saved notes</Link>
          <span className="text-sm text-[#4A7C6E]">Document Intelligence</span>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-8 py-12">
        <Link to="/" className="text-sm text-[#4A7C6E] hover:underline">&larr; Back to reports</Link>

        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mt-4 mb-8">
          <div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleStar}
                title={document?.starred ? "Unpin report" : "Pin report"}
                className={`text-xl leading-none ${
                  document?.starred ? "text-[#C77D3C]" : "text-[#1C2B33]/25 hover:text-[#C77D3C]"
                }`}
              >
                {document?.starred ? "★" : "☆"}
              </button>
              <h2 className="font-serif-display text-3xl">{document?.filename}</h2>
            </div>
            <p className="text-sm text-[#1C2B33]/50 mt-1">
              Status: {document?.status} &middot; {tests.length} test{tests.length !== 1 ? "s" : ""} found
              {document?.report_date ? ` · Report date: ${document.report_date}` : ""}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {tests.length > 0 && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="border border-[#E3DFD6] text-xs px-3 py-1.5 rounded-sm hover:border-[#4A7C6E] transition-colors"
              >
                Export CSV
              </button>
            )}
            {!processing && (
              <button
                type="button"
                onClick={handleReprocess}
                className="border border-[#E3DFD6] text-xs px-3 py-1.5 rounded-sm hover:border-[#4A7C6E] transition-colors"
              >
                Reprocess
              </button>
            )}
            {confirmDelete ? (
              <div className="flex items-center gap-2 border border-red-700/30 bg-red-700/5 px-3 py-1 rounded-sm text-xs">
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="text-red-700 font-medium hover:underline disabled:opacity-50"
                >
                  {deleting ? "Deleting..." : "Confirm delete"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="text-[#1C2B33]/60 hover:underline"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="border border-red-700/30 text-red-700 text-xs px-3 py-1.5 rounded-sm hover:bg-red-700/5 transition-colors"
              >
                Delete report
              </button>
            )}
          </div>
        </div>

        {loadError && <p className="text-[#C77D3C] text-sm mb-6">{loadError}</p>}

        {processing && (
          <div className="mb-8 border border-[#4A7C6E]/30 bg-[#4A7C6E]/5 rounded-sm p-4 text-sm">
            Reading your report and extracting values. This usually takes under a minute —
            this page updates automatically.
          </div>
        )}

        {document?.status === "failed" && (
          <div className="mb-8 border border-[#C77D3C]/40 bg-[#C77D3C]/5 rounded-sm p-4 text-sm">
            <p className="mb-2">Processing failed: {document.error || "unknown error"}</p>
            <button
              onClick={handleReprocess}
              className="bg-[#4A7C6E] text-[#FAF9F6] px-3 py-1.5 rounded-sm hover:bg-[#3d685c] transition-colors"
            >
              Try again
            </button>
          </div>
        )}

        {summary && (
          <div className="mb-10 bg-[#4A7C6E]/5 border border-[#4A7C6E]/20 rounded-sm p-5">
            <p className="text-xs uppercase tracking-wide text-[#4A7C6E] mb-2">AI Summary</p>
            <pre className="whitespace-pre-wrap font-sans text-sm text-[#1C2B33]/80 leading-relaxed">
              {summary}
            </pre>
            <p className="text-xs text-[#1C2B33]/40 mt-4 pt-3 border-t border-[#4A7C6E]/10">
              This is an informational summary, not medical advice. Always discuss results with a healthcare professional.
            </p>
          </div>
        )}

        {/* Saved report metadata & personal notes */}
        {document && (
          <form onSubmit={handleSaveMeta} className="mb-10 border border-[#E3DFD6] rounded-sm p-5 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs uppercase tracking-wide text-[#1C2B33]/50">
                Report details &amp; personal notes
              </p>
              {metaSavedMsg && <span className="text-xs text-[#4A7C6E]">{metaSavedMsg}</span>}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#1C2B33]/60 mb-1">Report date</label>
                <input
                  type="date"
                  value={reportDate}
                  onChange={(e) => setReportDate(e.target.value)}
                  className="w-full border border-[#E3DFD6] rounded-sm px-2.5 py-1.5 text-sm bg-white/50 focus:outline-none focus:border-[#4A7C6E]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#1C2B33]/60 mb-1">Lab or clinic name</label>
                <input
                  type="text"
                  value={labName}
                  onChange={(e) => setLabName(e.target.value)}
                  placeholder="e.g. City Diagnostics"
                  className="w-full border border-[#E3DFD6] rounded-sm px-2.5 py-1.5 text-sm bg-white/50 focus:outline-none focus:border-[#4A7C6E]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-[#1C2B33]/60 mb-1">Notes</label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                placeholder="Save context (fasting status, symptoms, or follow-up notes)..."
                className="w-full border border-[#E3DFD6] rounded-sm px-2.5 py-1.5 text-sm bg-white/50 focus:outline-none focus:border-[#4A7C6E]"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingMeta}
                className="bg-[#4A7C6E] text-[#FAF9F6] px-4 py-1.5 rounded-sm text-xs hover:bg-[#3d685c] transition-colors disabled:opacity-50"
              >
                {savingMeta ? "Saving..." : "Save details"}
              </button>
            </div>
          </form>
        )}

        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm uppercase tracking-wide text-[#1C2B33]/50">Extracted tests</h3>
          {!processing && (
            <div className="flex items-center gap-2">
              {editingTests ? (
                <>
                  <button
                    type="button"
                    onClick={addDraftTest}
                    className="border border-[#E3DFD6] text-xs px-2.5 py-1 rounded-sm hover:border-[#4A7C6E]"
                  >
                    + Add test
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveTests}
                    disabled={savingTests}
                    className="bg-[#4A7C6E] text-[#FAF9F6] text-xs px-3 py-1 rounded-sm hover:bg-[#3d685c] disabled:opacity-50"
                  >
                    {savingTests ? "Saving..." : "Save tests"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingTests(false)}
                    className="text-xs text-[#1C2B33]/50 hover:underline"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={startEditingTests}
                  className="text-xs text-[#4A7C6E] hover:underline"
                >
                  Edit / add tests
                </button>
              )}
            </div>
          )}
        </div>

        {!processing && !editingTests && tests.length === 0 && (
          <p className="text-[#1C2B33]/50 text-sm">
            No structured test data was extracted from this document.
          </p>
        )}

        {editingTests ? (
          <div className="space-y-2 mb-6">
            {draftTests.map((t, i) => (
              <div key={i} className="grid grid-cols-12 gap-2 items-center border border-[#E3DFD6] p-2 rounded-sm">
                <input
                  value={t.test_name}
                  onChange={(e) => updateDraftField(i, "test_name", e.target.value)}
                  placeholder="Test name"
                  className="col-span-3 border border-[#E3DFD6] px-2 py-1 text-xs rounded-sm"
                />
                <input
                  value={t.value}
                  onChange={(e) => updateDraftField(i, "value", e.target.value)}
                  placeholder="Value"
                  className="col-span-2 border border-[#E3DFD6] px-2 py-1 text-xs rounded-sm"
                />
                <input
                  value={t.unit || ""}
                  onChange={(e) => updateDraftField(i, "unit", e.target.value)}
                  placeholder="Unit"
                  className="col-span-2 border border-[#E3DFD6] px-2 py-1 text-xs rounded-sm"
                />
                <input
                  value={t.reference_range || ""}
                  onChange={(e) => updateDraftField(i, "reference_range", e.target.value)}
                  placeholder="Range"
                  className="col-span-2 border border-[#E3DFD6] px-2 py-1 text-xs rounded-sm"
                />
                <select
                  value={t.status}
                  onChange={(e) => updateDraftField(i, "status", e.target.value)}
                  className="col-span-2 border border-[#E3DFD6] px-1.5 py-1 text-xs rounded-sm bg-white"
                >
                  <option value="normal">normal</option>
                  <option value="high">high</option>
                  <option value="low">low</option>
                  <option value="unclear">unclear</option>
                </select>
                <button
                  type="button"
                  onClick={() => removeDraftTest(i)}
                  className="col-span-1 text-xs text-red-700 hover:underline text-right"
                >
                  &times;
                </button>
              </div>
            ))}
          </div>
        ) : (
          tests.length > 0 && (
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-[#E3DFD6] text-left text-[#1C2B33]/50">
                  <th className="py-2 pr-4 font-normal">Test</th>
                  <th className="py-2 pr-4 font-normal">Value</th>
                  <th className="py-2 pr-4 font-normal">Range</th>
                  <th className="py-2 pr-4 font-normal">Status</th>
                  <th className="py-2 pr-4 font-normal">Page</th>
                </tr>
              </thead>
              <tbody>
                {tests.map((test, i) => (
                  <tr key={i} className="border-b border-[#E3DFD6]/60">
                    <td className="py-3 pr-4">{test.test_name}</td>
                    <td className="py-3 pr-4">
                      {test.value} {test.unit || ""}
                    </td>
                    <td className="py-3 pr-4 text-[#1C2B33]/60">{test.reference_range || "—"}</td>
                    <td className="py-3 pr-4">
                      <span className={`text-xs px-2 py-0.5 rounded-sm ${statusStyles[test.status] || statusStyles.unclear}`}>
                        {test.status}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-[#1C2B33]/40">{test.page_number ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        )}

        {/* Always available once processing is done, whether or not tests were extracted */}
        {id && !processing && <DocumentQA documentId={id} documentName={document?.filename} />}
      </main>
    </div>
  );
}

export default DocumentDetail;
