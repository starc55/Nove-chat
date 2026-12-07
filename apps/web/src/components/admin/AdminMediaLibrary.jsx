import { useEffect, useRef, useState } from "react";
import { Copy, FileText, Film, Image, LoaderCircle, UploadCloud } from "lucide-react";
import { api } from "../../services/api.js";
import { AdminModal } from "./AdminModal.jsx";

const pageSize = 12;

export function AdminMediaLibrary({ onClose }) {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const fileInput = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    api.get("/admin/media-library", { params: { page, limit: pageSize, q: query }, signal: controller.signal })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setItems(data.data.items);
        setTotal(data.data.total);
      })
      .catch((err) => { if (!controller.signal.aborted) setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [page, query, revision]);

  async function upload(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || uploading) return;
    setError("");
    setStatus("");
    if (file.size > 20 * 1024 * 1024) {
      setError("Fayl 20 MB dan oshmasligi kerak.");
      return;
    }
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      await api.post("/admin/media-library", body, { headers: { "Content-Type": "multipart/form-data" }, timeout: 120_000 });
      setSearch("");
      setQuery("");
      setPage(1);
      setRevision((value) => value + 1);
      setStatus("Fayl yuklandi. Havolasi ro‘yxatda.");
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  async function copy(url, input) {
    try {
      await navigator.clipboard.writeText(url);
      setStatus("Havola nusxalandi.");
    } catch {
      input?.focus();
      input?.select();
      setStatus("Havola belgilandi. Ctrl+C bilan nusxalang.");
    }
  }

  return <AdminModal title="Fayl menejeri" subtitle="XION · MEDIA KUTUBXONASI" onClose={() => { if (!uploading) onClose(); }}>
    <div className="admin-resource-form admin-media-library">
      <input ref={fileInput} type="file" hidden accept=".jpg,.jpeg,.png,.webp,.pdf,.mp4" onChange={upload}/>
      <button type="button" className="admin-upload-trigger" disabled={uploading || loading} onClick={() => fileInput.current?.click()}>
        {uploading ? <LoaderCircle size={20} className="admin-spin"/> : <UploadCloud size={20}/>}
        <span>{uploading ? "Yuklanmoqda…" : "Fayl yuklash"}</span><small>JPG, PNG, WEBP, PDF, MP4 · 20 MB gacha</small>
      </button>
      <p>Yuklangan fayl havolasi ochiq bo‘ladi. Uni mahsulot rasmi, sertifikat yoki yangilikning video maydoniga qo‘yishingiz mumkin.</p>
      <form className="admin-media-search" onSubmit={(event) => { event.preventDefault(); setPage(1); setQuery(search.trim()); setRevision((value) => value + 1); }}>
        <input aria-label="Fayl nomi" placeholder="Fayl nomi bo‘yicha qidiring" maxLength={100} value={search} onChange={(event) => setSearch(event.target.value)}/>
        <button type="submit" disabled={uploading}>Qidirish</button>
      </form>
      {error ? <p className="admin-upload-error" role="alert">{error}</p> : null}
      <small role="status">{status}</small>
      {loading ? <p role="status">Fayllar yuklanmoqda…</p> : <div className="admin-variant-list">
        {!items.length && !error ? <p>Fayl topilmadi.</p> : null}
        {items.map((item) => {
          const Icon = item.mimeType.startsWith("image/") ? Image : item.mimeType === "video/mp4" ? Film : FileText;
          return <article className="admin-variant-row admin-media-file" key={item.id}>
            <div><Icon size={18}/><strong>{item.fileName}</strong><small>{item.size >= 1048576 ? `${(item.size / 1048576).toFixed(1)} MB` : `${Math.ceil(item.size / 1024)} KB`}</small></div>
            <div><input readOnly value={item.url} aria-label={`${item.fileName} havolasi`}/><button type="button" aria-label={`${item.fileName} havolasini nusxalash`} onClick={(event) => void copy(item.url, event.currentTarget.previousElementSibling)}><Copy size={16}/> Nusxalash</button><a href={item.url} target="_blank" rel="noreferrer">Ochish</a></div>
          </article>;
        })}
      </div>}
      {total > pageSize ? <div className="admin-media-pagination">
        <button type="button" disabled={page <= 1 || loading || uploading} onClick={() => setPage(page - 1)}>Oldingi</button>
        <small>{page} / {Math.ceil(total / pageSize)}</small>
        <button type="button" disabled={page * pageSize >= total || loading || uploading} onClick={() => setPage(page + 1)}>Keyingi</button>
      </div> : null}
    </div>
  </AdminModal>;
}
