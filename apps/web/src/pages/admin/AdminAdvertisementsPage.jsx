import { XionSelect } from "../../components/common/XionSelect.jsx";
import { useCallback, useEffect, useState } from "react";
import { Edit3, LoaderCircle, Megaphone, Plus, Trash2 } from "lucide-react";
import { api } from "../../services/api.js";
import { landingAdvertisementImage } from "../../utils/landing-assets.js";
import {
  AdminModal,
  FormField,
  FormToggle,
} from "../../components/admin/AdminModal.jsx";
import { AdminLanguageTabs } from "../../components/admin/AdminLanguageTabs.jsx";
import { AdminImageUpload } from "../../components/admin/AdminImageUpload.jsx";
import { useAdminUi } from "../../components/admin/AdminUi.jsx";

const emptyLocale = () => ({ title: "", description: "", ctaLabel: "" });
const emptyDisplay = () => ({
  imageFit: "contain",
  imagePosition: "center",
  contentAlign: "left",
  heightDesktop: 365,
  heightMobile: 680,
  overlayOpacity: 20,
});
const emptyForm = () => ({
  locale: { uz: emptyLocale(), ru: emptyLocale() },
  image: "",
  ctaUrl: "",
  placement: "HERO",
  startAt: "",
  endAt: "",
  enabled: true,
  sortOrder: 0,
  display: emptyDisplay(),
});
const placementLabels = {
  HERO: "Asosiy swiper (Hero)",
  AFTER_HERO: "Aksiyalar swiper’i",
  PRODUCTS_TOP: "Mahsulotlar ustida",
  PRODUCTS_BOTTOM: "Mahsulotlar ostida",
  FLOATING: "Suzuvchi",
  FOOTER: "Footer",
};
const toLocal = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
};

export function AdminAdvertisementsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [language, setLanguage] = useState("uz");
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const { confirm, notify } = useAdminUi();

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/admin/advertisements", {
        params: { limit: 100 },
      });
      setItems(data.data.items);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm());
    setLanguage("uz");
    setModalOpen(true);
  };
  const openEdit = (item) => {
    setEditing(item);
    setLanguage("uz");
    setForm({
      ...emptyForm(),
      image: item.image || "",
      ctaUrl: item.ctaUrl || "",
      placement: item.placement,
      startAt: toLocal(item.startAt),
      endAt: toLocal(item.endAt),
      enabled: item.enabled,
      sortOrder: item.sortOrder,
      display: { ...emptyDisplay(), ...(item.display || {}) },
      locale: {
        uz: {
          title: item.title,
          description: item.description || "",
          ctaLabel: item.ctaLabel || "",
        },
        ru: { ...emptyLocale(), ...(item.translations?.ru || {}) },
      },
    });
    setModalOpen(true);
  };
  const close = () => {
    setModalOpen(false);
    setEditing(null);
    setForm(emptyForm());
  };
  const set = (key, value) =>
    setForm((current) => ({ ...current, [key]: value }));
  const setLocale = (key, value) =>
    setForm((current) => ({
      ...current,
      locale: {
        ...current.locale,
        [language]: { ...current.locale[language], [key]: value },
      },
    }));
  const setDisplay = (key, value) =>
    setForm((current) => ({
      ...current,
      display: { ...current.display, [key]: value },
    }));

  const save = async (event) => {
    event.preventDefault();
    if (saving || uploadingImage) return;
    setSaving(true);
    setError("");
    const wasEditing = Boolean(editing);
    try {
      const uz = form.locale.uz;
      if (uz.title.trim().length < 2) {
        setLanguage("uz");
        throw new Error("O‘zbekcha sarlavhani kiriting (kamida 2 belgi).");
      }
      if (
        form.startAt &&
        form.endAt &&
        new Date(form.startAt) >= new Date(form.endAt)
      )
        throw new Error(
          "Tugash vaqti boshlanish vaqtidan keyin bo‘lishi kerak.",
        );
      const payload = {
        title: uz.title,
        description: uz.description || null,
        ctaLabel: form.placement === "HERO" ? null : uz.ctaLabel || null,
        translations: {
          ru: {
            ...form.locale.ru,
            ctaLabel:
              form.placement === "HERO" ? "" : form.locale.ru.ctaLabel,
          },
        },
        image: form.image || null,
        ctaUrl: form.placement === "HERO" ? null : form.ctaUrl || null,
        placement: form.placement,
        startAt: form.startAt ? new Date(form.startAt).toISOString() : null,
        endAt: form.endAt ? new Date(form.endAt).toISOString() : null,
        enabled: form.enabled,
        sortOrder: Number(form.sortOrder),
        display: {
          ...form.display,
          heightDesktop: Number(form.display.heightDesktop),
          heightMobile: Number(form.display.heightMobile),
          overlayOpacity: Number(form.display.overlayOpacity),
        },
      };
      if (editing)
        await api.patch(`/admin/advertisements/${editing.id}`, payload);
      else await api.post("/admin/advertisements", payload);
      close();
      await load();
      notify({
        tone: "success",
        title: wasEditing ? "Reklama yangilandi" : "Reklama qo‘shildi",
        message: `${payload.title} kampaniyasi saqlandi.`,
      });
    } catch (requestError) {
      setError(requestError.message);
      notify({
        tone: "danger",
        title: "Reklama saqlanmadi",
        message: requestError.message,
      });
    } finally {
      setSaving(false);
    }
  };

  const remove = async (item) => {
    if (
      !(await confirm({
        title: "Reklama o‘chirilsinmi?",
        description: `“${item.title}” kampaniyasi saytdan va reklama ro‘yxatidan olib tashlanadi.`,
        note: "Bu amalni ortga qaytarib bo‘lmaydi.",
        confirmLabel: "Reklamani o‘chirish",
      }))
    )
      return;
    setDeletingId(item.id);
    setError("");
    try {
      await api.delete(`/admin/advertisements/${item.id}`);
      setItems((current) =>
        current.filter((advertisement) => advertisement.id !== item.id),
      );
      notify({
        tone: "success",
        title: "Reklama o‘chirildi",
        message: `${item.title} ro‘yxatdan olib tashlandi.`,
      });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setDeletingId(null);
    }
  };

  const locale = form.locale[language];
  return (
    <main className="admin-content admin-resource-page">
      <div className="admin-page-head">
        <div>
          <p>LANDING CONTENT · 2 LANGUAGES</p>
          <h1>Landing bannerlari</h1>
          <span>
            Har bir Hero va aksiya postini alohida boshqaring. Hero bannerlari
            mahsulotlarga avtomatik ulanmaydi.
          </span>
        </div>
        <button type="button" onClick={openCreate}>
          <Plus size={15} /> Banner qo‘shish
        </button>
      </div>
      {error ? (
        <div className="admin-error" role="alert">
          <strong>{error}</strong>
          <button type="button" onClick={load}>
            Qayta urinish
          </button>
        </div>
      ) : null}
      <section className="admin-resource-panel">
        {loading ? (
          <div className="admin-resource-loading">
            <LoaderCircle className="admin-spin" size={18} /> Yuklanmoqda...
          </div>
        ) : items.length === 0 ? (
          <div className="admin-empty">
            <Megaphone />
            <p>Banner topilmadi.</p>
          </div>
        ) : (
          <div className="admin-resource-table">
            <table>
              <thead>
                <tr>
                  <th>Banner</th>
                  <th>Joylashuv</th>
                  <th>Muddat</th>
                  <th>Holat</th>
                  <th>Tartib</th>
                  <th>Amallar</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <div className="resource-title">
                        {item.image ? (
                          <img src={landingAdvertisementImage(item)} alt="" />
                        ) : (
                          <span>
                            <Megaphone size={17} />
                          </span>
                        )}
                        <div>
                          <strong>{item.title}</strong>
                          <small>
                            {item.placement === "HERO"
                              ? "Mustaqil Hero posti"
                              : item.ctaLabel || "CTA yo‘q"}
                          </small>
                        </div>
                      </div>
                    </td>
                    <td>{placementLabels[item.placement] || item.placement}</td>
                    <td>
                      <small>
                        {item.startAt
                          ? new Date(item.startAt).toLocaleDateString("uz-UZ")
                          : "Darhol"}{" "}
                        —{" "}
                        {item.endAt
                          ? new Date(item.endAt).toLocaleDateString("uz-UZ")
                          : "Cheklanmagan"}
                      </small>
                    </td>
                    <td>
                      <span
                        className={`resource-badge ${item.enabled ? "is-active" : ""}`}
                      >
                        {item.enabled ? "Faol" : "O‘chiq"}
                      </span>
                    </td>
                    <td>{item.sortOrder}</td>
                    <td>
                      <div className="resource-actions">
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          aria-label="Reklamani tahrirlash"
                        >
                          <Edit3 size={15} />
                        </button>
                        <button
                          type="button"
                          className="is-danger"
                          onClick={() => remove(item)}
                          aria-label="Reklamani o‘chirish"
                          disabled={deletingId === item.id}
                        >
                          {deletingId === item.id ? (
                            <LoaderCircle className="admin-spin" size={15} />
                          ) : (
                            <Trash2 size={15} />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {modalOpen ? (
        <AdminModal
          title={editing ? "Reklamani tahrirlash" : "Yangi reklama"}
          subtitle="MULTILINGUAL CAMPAIGN EDITOR"
          onClose={() => { if (!saving && !uploadingImage) close(); }}
        >
          <form className="admin-resource-form" onSubmit={save}>
            <AdminLanguageTabs value={language} onChange={setLanguage} />
            <div
              className="admin-form-grid admin-localized-panel"
              key={language}
            >
              <FormField label={`Sarlavha · ${language.toUpperCase()}`} wide>
                <input
                  required={language === "uz"}
                  minLength={language === "uz" ? 2 : undefined}
                  value={locale.title}
                  onChange={(event) => setLocale("title", event.target.value)}
                />
              </FormField>
              <FormField label={`Tavsif · ${language.toUpperCase()}`} wide>
                <textarea
                  rows="4"
                  value={locale.description}
                  onChange={(event) =>
                    setLocale("description", event.target.value)
                  }
                />
              </FormField>
              {form.placement !== "HERO" ? (
                <FormField
                  label={`Ixtiyoriy tugma matni · ${language.toUpperCase()}`}
                  wide
                >
                  <input
                    value={locale.ctaLabel}
                    onChange={(event) =>
                      setLocale("ctaLabel", event.target.value)
                    }
                    placeholder="Bo‘sh qoldirilsa tugma chiqmaydi"
                  />
                </FormField>
              ) : null}
            </div>
            <div className="admin-form-section">
              <h3>Banner sozlamalari</h3>
              <div className="admin-form-grid">
                {form.placement !== "HERO" ? (
                  <FormField label="Ixtiyoriy tugma manzili">
                    <input
                      value={form.ctaUrl}
                      onChange={(event) => set("ctaUrl", event.target.value)}
                      placeholder="Bo‘sh qoldirilsa post hech qayerga ulanmaydi"
                    />
                  </FormField>
                ) : null}
                <FormField label="Joylashuv">
                  <XionSelect
                    value={form.placement}
                    onChange={(event) => set("placement", event.target.value)}
                  >
                    {Object.entries(placementLabels).map(([value, label]) => (
                      <option value={value} key={value}>
                        {label}
                      </option>
                    ))}
                  </XionSelect>
                </FormField>
                <FormField label="Tartib">
                  <input
                    type="number"
                    value={form.sortOrder}
                    onChange={(event) => set("sortOrder", event.target.value)}
                  />
                </FormField>
                <FormField label="Boshlanish">
                  <input
                    type="datetime-local"
                    value={form.startAt}
                    onChange={(event) => set("startAt", event.target.value)}
                  />
                </FormField>
                <FormField label="Tugash">
                  <input
                    type="datetime-local"
                    value={form.endAt}
                    onChange={(event) => set("endAt", event.target.value)}
                  />
                </FormField>
                <FormField label="Banner rasmi" wide>
                  <AdminImageUpload
                    onUploadingChange={setUploadingImage}
                    value={form.image}
                    onChange={(value) => set("image", value)}
                    label="Banner rasmini tanlash"
                  />
                  <input
                    className="admin-url-fallback"
                    type="text"
                    value={form.image}
                    onChange={(event) => set("image", event.target.value)}
                    placeholder="Yoki rasm URL manzilini kiriting"
                  />
                </FormField>
              </div>
            </div>
            <div className="admin-form-section">
              <div className="admin-form-section-head">
                <div>
                  <h3>Banner ko‘rinishi</h3>
                  <p>
                    Desktop va telefonda rasm hamda banner o‘lchamini alohida
                    boshqaring.
                  </p>
                </div>
              </div>
              <div className="admin-form-grid">
                <FormField label="Rasm sig‘ishi">
                  <XionSelect
                    value={form.display.imageFit}
                    onChange={(event) =>
                      setDisplay("imageFit", event.target.value)
                    }
                  >
                    <option value="contain">To‘liq ko‘rinsin</option>
                    <option value="cover">Maydonni to‘ldirsin</option>
                  </XionSelect>
                </FormField>
                <FormField label="Rasm joylashuvi">
                  <XionSelect
                    value={form.display.imagePosition}
                    onChange={(event) =>
                      setDisplay("imagePosition", event.target.value)
                    }
                  >
                    <option value="center">Markaz</option>
                    <option value="top">Yuqori</option>
                    <option value="bottom">Past</option>
                    <option value="left">Chap</option>
                    <option value="right">O‘ng</option>
                  </XionSelect>
                </FormField>
                <FormField label="Matn joylashuvi">
                  <XionSelect
                    value={form.display.contentAlign}
                    onChange={(event) =>
                      setDisplay("contentAlign", event.target.value)
                    }
                  >
                    <option value="left">Chap</option>
                    <option value="center">Markaz</option>
                    <option value="right">O‘ng</option>
                  </XionSelect>
                </FormField>
                <FormField label="Desktop balandligi" hint="320–760 px">
                  <input
                    type="number"
                    min="320"
                    max="760"
                    value={form.display.heightDesktop}
                    onChange={(event) =>
                      setDisplay("heightDesktop", event.target.value)
                    }
                  />
                </FormField>
                <FormField label="Mobil balandligi" hint="480–920 px">
                  <input
                    type="number"
                    min="480"
                    max="920"
                    value={form.display.heightMobile}
                    onChange={(event) =>
                      setDisplay("heightMobile", event.target.value)
                    }
                  />
                </FormField>
                <FormField
                  label={`Rasm usti soya · ${form.display.overlayOpacity}%`}
                >
                  <input
                    type="range"
                    min="0"
                    max="90"
                    value={form.display.overlayOpacity}
                    onChange={(event) =>
                      setDisplay("overlayOpacity", event.target.value)
                    }
                  />
                </FormField>
                {form.image ? (
                  <div
                    className="admin-banner-preview is-wide"
                    style={{
                      "--preview-fit": form.display.imageFit,
                      "--preview-position": form.display.imagePosition,
                    }}
                  >
                    <img
                      src={landingAdvertisementImage(form)}
                      alt="Banner oldindan ko‘rinishi"
                    />
                    <span>{locale.title || "Banner sarlavhasi"}</span>
                  </div>
                ) : null}
              </div>
            </div>
            <div className="admin-form-options">
              <FormToggle
                label="Reklama faol"
                checked={form.enabled}
                onChange={(value) => set("enabled", value)}
              />
            </div>
            <footer>
              <button type="button" onClick={close} disabled={saving || uploadingImage}>
                Bekor qilish
              </button>
              <button type="submit" disabled={saving || uploadingImage}>
                {saving ? (
                  <>
                    <LoaderCircle className="admin-spin" size={15} />{" "}
                    Saqlanmoqda...
                  </>
                ) : (
                  "Saqlash"
                )}
              </button>
            </footer>
          </form>
        </AdminModal>
      ) : null}
    </main>
  );
}
