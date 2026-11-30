import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { findUnsafeCustomerRequirement, UNSAFE_CUSTOMER_REQUIREMENT_MESSAGE } from "@/lib/supplier-safety";
import { isAdminRoleConfirmed } from "@/lib/admin-access";
import { DUPLICATE_REFERENCE_ERROR, PAYMENT_GATE_ERROR, hasDuplicatePaymentReference, hasVerifiedOrderPayment } from "@/lib/payment-verification";

type Ctx = { supabase: SupabaseClient<Database>; userId: string };

async function assertAdmin(context: Ctx) {
  const { data, error } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (!isAdminRoleConfirmed(data, error)) throw new Error("Admin access required");
}

const productStatus = z.enum(["available", "low_stock", "coming_soon", "out_of_stock", "temporarily_unavailable", "archived"]);
const orderStatus = z.enum(["paid", "verified", "rejected", "processing", "delivered", "cancelled", "refunded"]);
const slug = z.string().trim().min(2).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and dashes");

export const updateOrderStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), status: orderStatus, note: z.string().trim().max(500).optional() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context as Ctx);
    if (["verified", "processing", "delivered"].includes(data.status)) {
      const { data: order, error: orderError } = await context.supabase.from("orders").select("id, total_minor, status").eq("id", data.id).maybeSingle();
      const { data: proofs, error: proofError } = await context.supabase.from("payment_proofs").select("order_id, status, amount_minor, reviewed_at, reviewed_by").eq("order_id", data.id);
      if (orderError || proofError || !order || !hasVerifiedOrderPayment(order.id, order.total_minor, proofs ?? []) || !["verified", "processing", "delivered"].includes(order.status)) throw new Error(PAYMENT_GATE_ERROR);
    }
    const { data: changed, error } = await context.supabase.from("orders").update({ status: data.status, updated_at: new Date().toISOString() }).eq("id", data.id).select("id");
    if (error) throw new Error("Could not update the order");
    if (!changed?.length) throw new Error("Order not found or access denied");
    await context.supabase.from("order_status_events").insert({ order_id: data.id, status: data.status, note: data.note ?? null, created_by: context.userId });
    return { ok: true };
  });

export const addOrderNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), status: z.string().max(40), note: z.string().trim().min(1).max(500) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context as Ctx);
    const { error } = await context.supabase.from("order_status_events").insert({ order_id: data.id, status: data.status, note: data.note, created_by: context.userId });
    if (error) throw new Error("Could not save the note");
    return { ok: true };
  });

export const getAdminOrderDashboard = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ days: z.union([z.literal(7), z.literal(30), z.literal(90), z.literal(0)]) }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context as Ctx);
    const rows: import("@/lib/order-dashboard").DashboardOrder[] = [];
    const since = data.days ? new Date(Date.now() - data.days * 86400000).toISOString() : null;
    for (let offset = 0; ; offset += 500) {
      let query = context.supabase.from("orders").select("id, order_number, status, total_minor, created_at, order_status_events(status, created_at), payment_proofs(status, reviewed_at), order_items(fields)").order("created_at", { ascending: false }).order("id").range(offset, offset + 499);
      if (since) query = query.gte("created_at", since);
      const { data: page, error } = await query;
      if (error || !page) throw new Error("Could not load the order dashboard. Counts and metrics are unavailable.");
      rows.push(...page.map((order) => ({
        id: order.id, order_number: order.order_number, status: order.status, total_minor: order.total_minor, created_at: order.created_at,
        events: order.order_status_events ?? [],
        verifiedAt: (order.payment_proofs ?? []).filter((proof) => proof.status === "verified" && proof.reviewed_at).map((proof) => proof.reviewed_at).filter((at): at is string => at !== null).sort()[0] ?? null,
        // Flag only actual saved player/zone/server fields, never infer risk from a product name.
        topUp: (order.order_items ?? []).some((item) => item.fields && typeof item.fields === "object" && !Array.isArray(item.fields) && Object.keys(item.fields).some((key) => /player|user.?id|zone|server|tag/i.test(key) && !key.startsWith("_"))),
      })));
      if (page.length < 500) return rows;
    }
  });

export const approveReview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context as Ctx);
    const { error } = await context.supabase.from("reviews").update({ is_approved: true }).eq("id", data.id);
    if (error) throw new Error("Could not approve the review");
    return { ok: true };
  });

const productSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(120),
  slug,
  brand: z.string().trim().min(1).max(80),
  summary: z.string().trim().min(1).max(300),
  description: z.string().trim().min(1).max(4000),
  category_id: z.string().uuid().nullable(),
  region: z.string().trim().min(1).max(40),
  platform: z.string().trim().max(60).nullable(),
  delivery_method: z.string().trim().min(1).max(120),
  delivery_time: z.string().trim().min(1).max(120),
  requirements: z.array(z.string().trim().min(1).max(60)).max(8).refine(
    (requirements) => !findUnsafeCustomerRequirement(requirements),
    { message: UNSAFE_CUSTOMER_REQUIREMENT_MESSAGE },
  ),
  image_url: z.string().trim().url().max(500).nullable(),
  seo_title: z.string().trim().min(1).max(70),
  seo_description: z.string().trim().min(1).max(170),
  status: productStatus,
  is_published: z.boolean(),
  // Optional so older clients that omit them leave saved values untouched.
  redemption_instructions: z.string().trim().max(2000).nullable().optional(),
  refund_eligibility: z.string().trim().min(1).max(300).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
});

export const saveProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => productSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context as Ctx);
    const { id, redemption_instructions, refund_eligibility, tags, ...base } = data;
    // Only write the optional fields when the editor sent them.
    const row = {
      ...base,
      ...(redemption_instructions !== undefined ? { redemption_instructions } : {}),
      ...(refund_eligibility !== undefined ? { refund_eligibility } : {}),
      ...(tags !== undefined ? { tags } : {}),
    };
    const q = id
      ? context.supabase.from("products").update({ ...row, updated_at: new Date().toISOString() }).eq("id", id).select("id").single()
      : context.supabase.from("products").insert(row).select("id").single();
    const { data: saved, error } = await q;
    if (error) throw new Error(error.code === "23505" ? "That slug is already used" : "Could not save the product");
    return { id: saved.id as string };
  });

export const archiveProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context as Ctx);
    const { error } = await context.supabase.from("products").update({ status: "archived", is_published: false }).eq("id", data.id);
    if (error) throw new Error("Could not archive the product");
    return { ok: true };
  });

const variantSchema = z.object({
  id: z.string().uuid().optional(),
  product_id: z.string().uuid(),
  sku: z.string().trim().min(2).max(80),
  name: z.string().trim().min(1).max(80),
  price_minor: z.number().int().min(0).max(100000000),
  stock_quantity: z.number().int().min(0).nullable(),
  status: productStatus,
  is_default: z.boolean(),
  sort_order: z.number().int().min(0).max(1000),
});

export const saveVariant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => variantSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context as Ctx);
    const { id, ...row } = data;
    const { error } = id
      ? await context.supabase.from("product_variants").update(row).eq("id", id)
      : await context.supabase.from("product_variants").insert({ ...row, currency: "NPR" });
    if (error) throw new Error(error.code === "23505" ? "That SKU is already used" : "Could not save the option");
    return { ok: true };
  });

export const archiveVariant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context as Ctx);
    const { error } = await context.supabase.from("product_variants").update({ status: "archived" }).eq("id", data.id);
    if (error) throw new Error("Could not archive the option");
    return { ok: true };
  });

export const saveCategory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().uuid().optional(), name: z.string().trim().min(2).max(80), slug, description: z.string().trim().max(600), sort_order: z.number().int().min(0).max(1000), is_published: z.boolean() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context as Ctx);
    const { id, ...row } = data;
    const { error } = id
      ? await context.supabase.from("categories").update(row).eq("id", id)
      : await context.supabase.from("categories").insert(row);
    if (error) throw new Error(error.code === "23505" ? "That slug is already used" : "Could not save the category");
    return { ok: true };
  });

const optText = (max: number) => z.string().trim().max(max).transform((v) => (v ? v : null));

export const getAdminPaymentSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context as Ctx);
    const { data } = await context.supabase.from("payment_settings").select("*").maybeSingle();
    return data as null | { qr_image_path: string | null; bank_name: string | null; account_name: string | null; account_number: string | null; instructions: string | null; fonepay_enabled: boolean };
  });

export const savePaymentSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ bank_name: optText(80), account_name: optText(80), account_number: optText(40), instructions: optText(500), fonepay_enabled: z.boolean() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context as Ctx);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("payment_settings").upsert({ id: true, ...data, updated_at: new Date().toISOString(), updated_by: context.userId });
    if (error) throw new Error("Could not save payment settings");
    return { ok: true };
  });

export const uploadPaymentQr = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => {
    if (!(d instanceof FormData)) throw new Error("Invalid upload");
    const file = d.get("file");
    if (!(file instanceof File)) throw new Error("Choose an image");
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) throw new Error("Use a PNG, JPG or WEBP image");
    if (file.size > 2 * 1024 * 1024) throw new Error("The image must be 2 MB or smaller");
    return { file };
  })
  .handler(async ({ data, context }) => {
    await assertAdmin(context as Ctx);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const ext = data.file.type === "image/png" ? "png" : data.file.type === "image/webp" ? "webp" : "jpg";
    const path = `qr-${Date.now()}.${ext}`;
    const { error } = await supabaseAdmin.storage.from("payment-qr").upload(path, await data.file.arrayBuffer(), { contentType: data.file.type });
    if (error) throw new Error("Could not upload the QR image");
    const { error: e2 } = await supabaseAdmin.from("payment_settings").upsert({ id: true, qr_image_path: path, updated_at: new Date().toISOString(), updated_by: context.userId });
    if (e2) throw new Error("Could not save the QR image");
    return { ok: true };
  });

export const listPaymentsToVerify = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context as Ctx);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: orders, error } = await supabaseAdmin
      .from("orders")
      .select("id, order_number, total_minor, updated_at")
      .eq("status", "payment_submitted")
      .order("updated_at", { ascending: true });
    if (error) throw new Error("Could not load payments to verify");
    const ids = (orders ?? []).map((o) => o.id);
    const proofs = ids.length
      ? (await supabaseAdmin.from("payment_proofs").select("id, order_id, transaction_ref, amount_minor, created_at, status").in("order_id", ids).eq("status", "submitted")).data ?? []
      : [];
    const references: { order_id: string; transaction_ref: string }[] = [];
    for (let offset = 0; ids.length; offset += 500) {
      const { data: page, error: referenceError } = await supabaseAdmin.from("payment_proofs").select("order_id, transaction_ref").order("id").range(offset, offset + 499);
      if (referenceError || !page) throw new Error("Could not check transaction references. Verification is unavailable.");
      references.push(...page);
      if (page.length < 500) break;
    }
    return (orders ?? []).map((o) => {
      const proof = proofs.filter((p) => p.order_id === o.id).sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null;
      return { ...o, proof: proof ? { id: proof.id, transaction_ref: proof.transaction_ref, created_at: proof.created_at, duplicateReference: hasDuplicatePaymentReference(o.id, proof.transaction_ref, references) } : null };
    });
  });

export const getPaymentProofUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ proofId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context as Ctx);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: proof } = await supabaseAdmin.from("payment_proofs").select("storage_path").eq("id", data.proofId).maybeSingle();
    if (!proof) throw new Error("Proof not found");
    const { data: signed, error } = await supabaseAdmin.storage.from("payment-proofs").createSignedUrl(proof.storage_path, 300);
    if (error || !signed) throw new Error("Could not open the screenshot");
    return { url: signed.signedUrl };
  });

const reviewSchema = z.object({
  proofId: z.string().uuid(),
  decision: z.enum(["verify", "reject"]),
  note: z.string().trim().max(500).optional(),
  askNewProof: z.boolean().optional(),
});

export const reviewPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => reviewSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context as Ctx);
    if (data.decision === "reject" && !data.note) throw new Error("Add a note explaining the rejection");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: proof } = await supabaseAdmin.from("payment_proofs").select("id, order_id, status, transaction_ref").eq("id", data.proofId).maybeSingle();
    if (!proof || proof.status !== "submitted") throw new Error("This proof has already been reviewed");
    const verified = data.decision === "verify";
    if (verified) {
      // Check all pages, including rejected proofs. Do not treat a rejected reference as reusable.
      // This blocks existing duplicates; concurrent insert protection still requires the held database constraint.
      for (let offset = 0; ; offset += 500) {
        const { data: references, error: referenceError } = await supabaseAdmin.from("payment_proofs").select("order_id, transaction_ref").order("id").range(offset, offset + 499);
        if (referenceError || !references) throw new Error("Could not check transaction references. Payment was not verified.");
        if (hasDuplicatePaymentReference(proof.order_id, proof.transaction_ref, references)) throw new Error(DUPLICATE_REFERENCE_ERROR);
        if (references.length < 500) break;
      }
    }
    const orderStatus = verified ? "verified" : data.askNewProof ? "pending_payment" : "rejected";
    const { data: moved, error } = await supabaseAdmin
      .from("orders")
      .update({ status: orderStatus, updated_at: new Date().toISOString() })
      .eq("id", proof.order_id)
      .eq("status", "payment_submitted")
      .select("id");
    if (error) throw new Error("Could not update the order");
    if (!moved?.length) throw new Error("This order is no longer waiting for verification");
    const { error: proofUpdateError } = await supabaseAdmin.from("payment_proofs").update({
      status: verified ? "verified" : "rejected",
      resubmit_requested: !verified && !!data.askNewProof,
      review_note: data.note ?? null,
      reviewed_by: context.userId,
      reviewed_at: new Date().toISOString(),
    }).eq("id", proof.id);
    if (proofUpdateError) throw new Error("Could not save the payment review. Fulfilment remains blocked until the proof is verified.");
    if (!verified && data.askNewProof) {
      await supabaseAdmin.from("order_status_events").insert({ order_id: proof.order_id, status: "rejected", note: data.note ?? null, created_by: context.userId });
    }
    await supabaseAdmin.from("order_status_events").insert({ order_id: proof.order_id, status: orderStatus, note: data.note ?? null, created_by: context.userId });
    return { ok: true, status: orderStatus };
  });
