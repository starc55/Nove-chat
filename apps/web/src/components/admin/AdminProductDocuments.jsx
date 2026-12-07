import { useRef, useState } from "react";
import { FileUp, LoaderCircle, Plus, Trash2 } from "lucide-react";
import { api } from "../../services/api.js";
import { FormField } from "./AdminModal.jsx";

export function AdminProductDocuments({ documents, onChange, busy, onBusyChange, saving }) {
  const input = useRef(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const locked = busy || saving;
  const update = (index, key, value) => onChange(documents.map((document, i) => i === index ? { ...document, [key]: value } : document));

  async function upload(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || locked) return;
    setError("");
    setStatus("");
    if (documents.length >= 20) return;
    if (file.size > 10 * 1024 * 1024) {
      setError("PDF fayl 10 MB dan oshmasligi kerak.");
      return;
    }
    onBusyChange(true);
    try {
      const body = new FormData();
      body.append("certificate", file);
      const { data } = await api.post("/admin/uploads/certificate", body, { headers: { "Content-Type": "multipart/form-data" }, timeout: 60_000 });
      const label = data.data.fileName.replace(/\.pdf$/i, "").trim().slice(0, 180);
      onChange([...documents, { label: label.length >= 2 ? label : "Sertifikat", url: data.data.url }]);
      setStatus("PDF yuklandi va havola qo‘shildi. Mahsulotni saqlashni unutmang.");
    } catch (uploadError) {
      setError(uploadError.message);
    } finally {
      onBusyChange(false);
    }
  }

  return <div className="admin-form-section">
    <div className="admin-form-section-head">
      <div><h3>Sertifikatlar va hujjatlar</h3><p>PDF yuklang yoki tayyor HTTPS havolasini kiriting. Hujjatlar mahsulot sahifasida ochiq ko‘rinadi.</p></div>
      <button type="button" disabled={locked || documents.length >= 20} onClick={() => onChange([...documents, { label: "", url: "" }])}><Plus size={15}/> Havola qo‘shish</button>
    </div>
    <div className="admin-image-upload">
      <input ref={input} type="file" accept="application/pdf,.pdf" onChange={upload} disabled={locked || documents.length >= 20} hidden />
      <button type="button" className="admin-upload-trigger" disabled={locked || documents.length >= 20} onClick={() => input.current?.click()}>
        {busy ? <LoaderCircle className="admin-spin" size={20}/> : <FileUp size={20}/>}
        <span>{busy ? "Yuklanmoqda…" : "Sertifikat yuklash"}</span><small>PDF · 10 MB gacha · {documents.length}/20 hujjat</small>
      </button>
      {error ? <p className="admin-upload-error" role="alert">{error}</p> : null}
      {status ? <small role="status">{status}</small> : null}
      <div className="admin-variant-list">
        {documents.map((document, index) => <article className="admin-variant-row" key={index}>
          <header><strong>Hujjat {index + 1}</strong><button type="button" disabled={locked} aria-label={`Hujjat ${index + 1} ni olib tashlash`} onClick={() => onChange(documents.filter((_, i) => i !== index))}><Trash2 size={15}/></button></header>
          <div className="admin-form-grid">
            <FormField label="Saytda ko‘rinadigan nom"><input required minLength={2} maxLength={180} disabled={locked} value={document.label} onChange={(event) => update(index, "label", event.target.value)}/></FormField>
            <FormField label="Fayl havolasi"><input required type="url" pattern="https?://.+" maxLength={1000} disabled={locked} value={document.url} onChange={(event) => update(index, "url", event.target.value)}/></FormField>
          </div>
        </article>)}
      </div>
    </div>
  </div>;
}
