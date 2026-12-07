import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { prisma } from "../config/database.js";
import { ApiError } from "../utils/api-error.js";
import { getMedia } from "../services/media.service.js";

export const publicRouter = Router();
const submissionLimiter = rateLimit({ windowMs: 10 * 60_000, limit: 12, standardHeaders: true, legacyHeaders: false });
const visitorSchema = z.string().uuid();
const phoneSchema = z.string().trim().regex(/^\+?[0-9 ()-]{7,24}$/);

publicRouter.get("/landing", async (req, res, next) => {
  try {
    const now = new Date();
    const [products, advertisements, reviews, settings, contentPages, catalogTaxonomies] = await Promise.all([
      prisma.product.findMany({ where: { active: true }, include: { images: { orderBy: { sortOrder: "asc" } }, variants: { where: { active: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] } }, orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }, { id: "asc" }] }),
      prisma.advertisement.findMany({ where: { enabled: true, AND: [{ OR: [{ startAt: null }, { startAt: { lte: now } }] }, { OR: [{ endAt: null }, { endAt: { gte: now } }] }] }, orderBy: { sortOrder: "asc" } }),
      prisma.review.findMany({ where: { status: "APPROVED" }, orderBy: { createdAt: "desc" }, take: 8 }),
      prisma.siteSetting.findMany(),
      prisma.contentPage.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }] }),
      prisma.catalogTaxonomy.findMany({ where: { active: true }, orderBy: [{ kind: "asc" }, { sortOrder: "asc" }, { createdAt: "asc" }] })
    ]);
    const blogPosts = contentPages.filter((page) => page.content?.type === "blog");
    res.set("Cache-Control", "no-cache");
    res.json({ success: true, data: { products, advertisements, reviews, blogPosts, catalogTaxonomies, settings: Object.fromEntries(settings.map(({ key, value }) => [key, value])) } });
  } catch (error) { next(error); }
});

publicRouter.get("/catalog-taxonomies", async (_req, res, next) => {
  try {
    const items = await prisma.catalogTaxonomy.findMany({ where: { active: true }, orderBy: [{ kind: "asc" }, { sortOrder: "asc" }, { createdAt: "asc" }] });
    res.json({ success: true, data: items });
  } catch (error) { next(error); }
});

publicRouter.get("/settings", async (req, res, next) => {
  try {
    const settings = await prisma.siteSetting.findMany();
    res.json({ success: true, data: Object.fromEntries(settings.map(({ key, value }) => [key, value])) });
  } catch (error) { next(error); }
});

publicRouter.get("/media/:id", async (req, res, next) => {
  try {
    const asset = await getMedia(z.string().cuid().parse(req.params.id));
    if (req.headers["if-none-match"] === `"${asset.id}"`) return res.status(304).end();
    res.set({
      "Content-Type": asset.mimeType,
      "Content-Length": String(asset.size),
      "Cache-Control": "public, max-age=31536000, immutable",
      ETag: `"${asset.id}"`
    });
    if (asset.mimeType === "application/pdf") res.attachment(asset.fileName);
    res.end(Buffer.from(asset.data));
  } catch (error) { next(error); }
});

publicRouter.get("/pages", async (_req, res, next) => {
  try {
    const pages = await prisma.contentPage.findMany({ where: { active: true }, select: { slug: true, title: true, content: true, sortOrder: true }, orderBy: { sortOrder: "asc" } });
    res.json({ success: true, data: pages });
  } catch (error) { next(error); }
});

publicRouter.get("/pages/:slug", async (req, res, next) => {
  try {
    const page = await prisma.contentPage.findFirst({ where: { slug: req.params.slug, active: true } });
    if (!page) throw new ApiError(404, "CONTENT_PAGE_NOT_FOUND", "Sahifa topilmadi.");
    res.json({ success: true, data: page });
  } catch (error) { next(error); }
});

publicRouter.get("/blog-posts", async (req, res, next) => {
  try {
    const pages = await prisma.contentPage.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }] });
    const category = typeof req.query.category === "string" ? req.query.category.toUpperCase() : "";
    const posts = pages.filter((page) => page.content?.type === "blog" && (!category || page.content?.category === category));
    res.json({ success: true, data: posts });
  } catch (error) { next(error); }
});

publicRouter.get("/blog-posts/:slug", async (req, res, next) => {
  try {
    const page = await prisma.contentPage.findFirst({ where: { slug: req.params.slug, active: true } });
    if (!page || page.content?.type !== "blog") throw new ApiError(404, "BLOG_POST_NOT_FOUND", "Yangilik topilmadi.");
    res.json({ success: true, data: page });
  } catch (error) { next(error); }
});

publicRouter.get("/products/:slug", async (req, res, next) => {
  try {
    const product = await prisma.product.findFirst({ where: { slug: req.params.slug, active: true }, include: { images: { orderBy: { sortOrder: "asc" } }, variants: { where: { active: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] } } });
    if (!product) return res.status(404).json({ success: false, error: { code: "PRODUCT_NOT_FOUND", message: "Xizmat topilmadi." } });
    res.json({ success: true, data: product });
  } catch (error) { next(error); }
});

publicRouter.get("/advertisements/:id", async (req, res, next) => {
  try {
    const now = new Date();
    const advertisement = await prisma.advertisement.findFirst({ where: { id: req.params.id, enabled: true, AND: [{ OR: [{ startAt: null }, { startAt: { lte: now } }] }, { OR: [{ endAt: null }, { endAt: { gte: now } }] }] } });
    if (!advertisement) throw new ApiError(404, "ADVERTISEMENT_NOT_FOUND", "Aksiya topilmadi.");
    res.json({ success: true, data: advertisement });
  } catch (error) { next(error); }
});

publicRouter.post("/reviews", submissionLimiter, async (req, res, next) => {
  try {
    const input = z.object({
      visitorId: visitorSchema,
      name: z.string().trim().min(2).max(100),
      phone: phoneSchema,
      rating: z.coerce.number().int().min(1).max(5),
      comment: z.string().trim().min(10).max(1500)
    }).parse(req.body);
    const review = await prisma.$transaction(async (tx) => {
      const customer = await tx.customer.upsert({
        where: { visitorId: input.visitorId },
        update: { name: input.name, phone: input.phone },
        create: { visitorId: input.visitorId, name: input.name, phone: input.phone }
      });
      return tx.review.create({
        data: {
          customerId: customer.id,
          customerName: input.name,
          customerPhone: input.phone,
          rating: input.rating,
          comment: input.comment,
          status: "PENDING"
        },
        select: { id: true, status: true, createdAt: true }
      });
    });
    res.status(201).json({ success: true, data: review });
  } catch (error) { next(error); }
});

publicRouter.post("/orders", submissionLimiter, async (req, res, next) => {
  try {
    const input = z.object({
      visitorId: visitorSchema,
      productId: z.string().trim().regex(/^[A-Za-z0-9_-]{8,80}$/),
      productVariantId: z.union([z.string().trim().regex(/^[A-Za-z0-9_-]{8,80}$/), z.literal(""), z.null()]).optional().transform((value) => value || null),
      quantity: z.coerce.number().int().min(1).max(99).default(1),
      name: z.string().trim().min(2).max(100),
      phone: phoneSchema,
      comment: z.string().trim().max(1000).optional().default(""),
      sourcePath: z.string().trim().max(300).optional().default("/")
    }).parse(req.body);
    const product = await prisma.product.findFirst({ where: { id: input.productId, active: true }, select: { id: true, title: true, price: true, stock: true, purchasable: true, variants: { where: { active: true }, select: { id: true } } } });
    if (!product) throw new ApiError(404, "PRODUCT_NOT_FOUND", "Mahsulot topilmadi.");
    if (!product.purchasable) throw new ApiError(409, "PRODUCT_NOT_FOR_SALE", "Bu mahsulot hozir buyurtma uchun yopiq.");
    if (product.variants.length && !input.productVariantId) throw new ApiError(422, "VARIANT_REQUIRED", "Razmer yoki mahsulot turini tanlang.");
    const order = await prisma.$transaction(async (tx) => {
      let variant = null;
      if (input.productVariantId) {
        variant = await tx.productVariant.findFirst({ where: { id: input.productVariantId, productId: product.id, active: true } });
        if (!variant) throw new ApiError(422, "INVALID_VARIANT", "Tanlangan variant mavjud emas.");
        const reserved = await tx.productVariant.updateMany({ where: { id: variant.id, stock: { gte: input.quantity } }, data: { stock: { decrement: input.quantity } } });
        if (!reserved.count) throw new ApiError(409, "OUT_OF_STOCK", "Tanlangan variantdan yetarli miqdor qolmagan.");
      } else if (product.stock !== null) {
        const reserved = await tx.product.updateMany({ where: { id: product.id, stock: { gte: input.quantity } }, data: { stock: { decrement: input.quantity } } });
        if (!reserved.count) throw new ApiError(409, "OUT_OF_STOCK", "Mahsulotdan yetarli miqdor qolmagan.");
      }
      const customer = await tx.customer.upsert({
        where: { visitorId: input.visitorId },
        update: { name: input.name, phone: input.phone },
        create: { visitorId: input.visitorId, name: input.name, phone: input.phone }
      });
      const created = await tx.purchaseRequest.create({
        data: {
          customerId: customer.id,
          productId: product.id,
          productVariantId: variant?.id || null,
          productTitle: product.title,
          productPrice: variant?.price ?? product.price,
          variantLabel: variant ? [...new Set([variant.label, variant.size, variant.type].filter(Boolean))].join(" · ") : null,
          quantity: input.quantity,
          stockManaged: Boolean(variant || product.stock !== null),
          name: input.name,
          phone: input.phone,
          comment: input.comment || null,
          sourcePath: input.sourcePath
        },
        select: { id: true, status: true, createdAt: true }
      });
      await tx.lead.create({
        data: {
          customerId: customer.id,
          name: input.name,
          phone: input.phone,
          message: input.comment || "Mahsulot bo‘yicha buyurtma",
          source: "product_order"
        }
      });
      return created;
    });
    res.status(201).json({ success: true, data: order });
  } catch (error) { next(error); }
});

publicRouter.post("/inquiries", submissionLimiter, async (req, res, next) => {
  try {
    const input = z.object({
      visitorId: visitorSchema,
      name: z.string().trim().min(2).max(100),
      phone: phoneSchema,
      email: z.union([z.string().trim().email().max(200), z.literal("")]).optional().default(""),
      company: z.string().trim().max(180).optional().default(""),
      message: z.string().trim().min(5).max(2000),
      source: z.enum(["contact", "medical_institutions", "manufacturers", "career"]).default("contact")
    }).parse(req.body);
    const lead = await prisma.$transaction(async (tx) => {
      const customer = await tx.customer.upsert({
        where: { visitorId: input.visitorId },
        update: { name: input.name, phone: input.phone, email: input.email || null },
        create: { visitorId: input.visitorId, name: input.name, phone: input.phone, email: input.email || null }
      });
      return tx.lead.create({ data: {
        customerId: customer.id,
        name: input.name,
        phone: input.phone,
        email: input.email || null,
        message: [input.company ? `Tashkilot: ${input.company}` : "", input.message].filter(Boolean).join("\n"),
        source: input.source
      }, select: { id: true, status: true, createdAt: true } });
    });
    res.status(201).json({ success: true, data: lead });
  } catch (error) { next(error); }
});
