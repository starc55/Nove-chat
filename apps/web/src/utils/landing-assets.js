const localProductImages = {
  "xion-product-001": "/media/xion-products/xion-001.webp",
  "xion-product-002": "/media/xion-products/xion-002.webp",
  "xion-product-003": "/media/xion-products/xion-003.webp",
  "xion-product-004": "/media/xion-products/xion-004.webp",
  "xion-product-005": "/media/xion-products/xion-005.webp",
  "xion-product-008": "/media/xion-products/xion-008.webp",
};

const legacyHeroImage = "https://xion.uz/data/uploads/module/structure/84/37/6a219c2ea8abd.webp";

const importedAssetPrefix = "/media/xion-import/";
const importedDocumentPrefix = "/media/xion-docs/";

export function xionAssetUrl(url) {
  if (!url) return "";
  try {
    const parsed = new URL(url, globalThis.location?.origin || "https://xion.uz");
    if (parsed.hostname.replace(/^www\./, "") === "xion.uz" && parsed.pathname.startsWith("/data/uploads/")) {
      const filename = parsed.pathname.split("/").filter(Boolean).at(-1);
      if (!filename) return "";
      const prefix = decodeURIComponent(filename).toLowerCase().endsWith(".pdf")
        ? importedDocumentPrefix
        : importedAssetPrefix;
      return `${prefix}${filename}`;
    }
  } catch {
    return url;
  }
  return url;
}

export function landingProductImage(product) {
  // Admin-managed media is the source of truth. The bundled image exists only
  // to keep imported/fallback catalogue entries presentable when no image has
  // been saved in the database yet.
  return xionAssetUrl(product?.image) || localProductImages[product?.id] || "";
}

export function landingAdvertisementImage(advertisement) {
  // Remap only the original imported URL, not every image on this banner ID.
  if (advertisement?.image === legacyHeroImage) return "/media/xion-products/hero-catalog.webp";
  return xionAssetUrl(advertisement?.image);
}
