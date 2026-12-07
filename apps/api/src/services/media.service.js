import { env } from "../config/env.js";
import { prisma } from "../config/database.js";
import { ApiError } from "../utils/api-error.js";

const signatures = {
  "image/jpeg": (buffer) => buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff,
  "image/png": (buffer) => buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  "image/webp": (buffer) => buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP"
};
const libraryTypes = {
  jpg: ["image/jpeg", signatures["image/jpeg"]],
  jpeg: ["image/jpeg", signatures["image/jpeg"]],
  png: ["image/png", signatures["image/png"]],
  webp: ["image/webp", signatures["image/webp"]],
  pdf: ["application/pdf", (buffer) => buffer.subarray(0, 5).toString("ascii") === "%PDF-"],
  mp4: ["video/mp4", (buffer) => buffer.length >= 16 && buffer.subarray(4, 8).toString("ascii") === "ftyp"],
};
export const MEDIA_LIBRARY_LIMIT = 20 * 1024 * 1024;
const librarySelect = { id: true, fileName: true, mimeType: true, size: true, createdAt: true };

function publicOrigin(req) {
  if (env.PUBLIC_API_URL) return env.PUBLIC_API_URL.replace(/\/$/, "");
  return `${req.protocol}://${req.get("host")}`;
}

export async function saveImages(files, req) {
  if (!files?.length) throw new ApiError(422, "IMAGE_REQUIRED", "Kamida bitta rasm tanlang.");
  for (const file of files) {
    if (!signatures[file.mimetype]?.(file.buffer)) {
      throw new ApiError(422, "INVALID_IMAGE", "Faqat haqiqiy JPG, PNG yoki WEBP rasm yuklash mumkin.");
    }
  }
  const assets = await prisma.$transaction(files.map((file) => prisma.mediaAsset.create({
    data: { fileName: file.originalname.slice(0, 240), mimeType: file.mimetype, size: file.size, data: file.buffer },
    select: { id: true, fileName: true, mimeType: true, size: true }
  })));
  const origin = publicOrigin(req);
  return assets.map((asset) => ({ ...asset, url: `${origin}/api/v1/public/media/${asset.id}` }));
}

export async function getMedia(id) {
  const asset = await prisma.mediaAsset.findUnique({ where: { id } });
  if (!asset) throw new ApiError(404, "MEDIA_NOT_FOUND", "Rasm topilmadi.");
  return asset;
}

export function libraryFileType(file) {
  const extension = file?.originalname.split(".").pop().toLowerCase();
  const type = Object.hasOwn(libraryTypes, extension) ? libraryTypes[extension] : null;
  if (!type?.[1](file.buffer)) throw new ApiError(422, "INVALID_MEDIA", "Fayl turi mos emas. JPG, PNG, WEBP, PDF yoki MP4 tanlang.");
  return { extension, mimeType: type[0] };
}

function libraryEntry(asset, req) {
  return { ...asset, url: `${publicOrigin(req)}/api/v1/public/media/${asset.id}` };
}

export async function saveLibraryFile(file, req) {
  const { extension, mimeType } = libraryFileType(file);
  const baseName = file.originalname.slice(0, -(extension.length + 1)).replace(/[\u0000-\u001f\u007f/\\]/g, "").trim().slice(0, 230);
  const asset = await prisma.mediaAsset.create({
    data: { fileName: `${baseName || "xion-file"}.${extension}`, mimeType, size: file.size, data: file.buffer },
    select: librarySelect,
  });
  return libraryEntry(asset, req);
}

export async function listLibraryFiles({ page, limit, q }, req) {
  const where = q ? { fileName: { contains: q, mode: "insensitive" } } : {};
  const [assets, total] = await Promise.all([
    prisma.mediaAsset.findMany({ where, select: librarySelect, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit }),
    prisma.mediaAsset.count({ where }),
  ]);
  return { items: assets.map((asset) => libraryEntry(asset, req)), total };
}

export async function saveCertificate(file, req) {
  if (!file || !file.buffer.subarray(0, 5).equals(Buffer.from("%PDF-"))) {
    throw new ApiError(422, "INVALID_CERTIFICATE", "PDF formatidagi sertifikat faylini tanlang.");
  }
  const asset = await prisma.mediaAsset.create({
    data: { fileName: `${file.originalname.replace(/\.pdf$/i, "").slice(0, 236) || "certificate"}.pdf`, mimeType: "application/pdf", size: file.size, data: file.buffer },
    select: { id: true, fileName: true, size: true },
  });
  return { ...asset, url: `${publicOrigin(req)}/api/v1/public/media/${asset.id}` };
}
