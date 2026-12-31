import "server-only";
import { z } from "zod";
import { GSTIN, STATES } from "@/lib/gst";
import { MAX_ROWS } from "@/lib/print/csv";

/** Input validation. Anything that reaches a service has passed one of these. */
const num = z.number().finite().min(-2000).max(2000);
const colour = z.string().regex(/^#[0-9a-fA-F]{6}$/, "must be a hex colour");
const base = { id: z.string().max(40), x: num, y: num, w: num.positive(), h: num.positive(), rot: num.optional() };

const element = z.discriminatedUnion("type", [
  z.object({ ...base, type: z.literal("text"), content: z.string().max(300), font: z.string().max(40), color: colour,
    align: z.enum(["left", "center", "right"]), tracking: z.number().min(-40).max(400).optional(),
    maxPt: z.number().positive().max(2000).optional(), minPt: z.number().positive().max(2000).optional() }),
  z.object({ ...base, type: z.literal("image"), path: z.string().max(200), name: z.string().max(200), pxW: z.number().positive(), pxH: z.number().positive() }),
  z.object({ ...base, type: z.literal("shape"), shape: z.enum(["rect", "ellipse"]), color: colour }),
]);

export const docSchema = z.object({
  background: z.object({ style: z.enum(["none", "solid", "header", "footer", "diagonal"]), a: colour, b: colour, ratio: z.number().min(0).max(1) }),
  elements: z.array(element).max(40),
  upload: z.object({
    path: z.string().max(200), preview: z.string().max(200), name: z.string().max(200),
    mime: z.enum(["application/pdf", "image/png", "image/svg+xml"]), pxW: z.number().positive(), pxH: z.number().positive(),
    mmW: z.number().positive().optional(), mmH: z.number().positive().optional(),
  }).optional(),
});

export const configSchema = z.object({
  w: z.number().finite(), h: z.number().finite(), shape: z.enum(["rect", "rounded", "circle"]),
  material: z.string().max(40), options: z.record(z.string().max(40), z.string().max(40)),
});

export const rowsSchema = z.array(z.record(z.string().max(60), z.string().max(120))).max(MAX_ROWS);

export const designSchema = z.object({
  productId: z.uuid(), name: z.string().trim().min(1, "Give the design a name").max(80),
  config: configSchema, doc: docSchema, rows: rowsSchema.default([]),
});

export const addressSchema = z.object({
  line1: z.string().trim().min(3, "Enter the first line of the address").max(120), line2: z.string().trim().max(120).default(""),
  city: z.string().trim().min(2, "Enter the town or city").max(80),
  state: z.enum(STATES, "Choose the state"), postcode: z.string().trim().regex(/^[1-9]\d{5}$/, "Enter a 6-digit PIN code"),
  country: z.string().trim().max(60).default("India"),
});

export const gstinSchema = z.string().trim().toUpperCase().refine((v) => !v || GSTIN.test(v), "Enter a valid 15-character GSTIN, or leave it empty").default("");
