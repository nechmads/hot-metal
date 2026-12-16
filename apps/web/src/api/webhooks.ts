/**
 * Clerk webhook handler.
 *
 * Receives Clerk webhook events, verifies the Svix signature,
 * and sends email notifications via Resend.
 *
 * Setup:
 * 1. Go to Clerk Dashboard > Webhooks > Add Endpoint
 * 2. URL: https://hotmetalapp.com/webhooks/clerk
 * 3. Subscribe to: waitlist_entry.created and user.created
 * 4. Copy the Signing Secret → `wrangler secret put CLERK_WEBHOOK_SECRET`
 * 5. Set RESEND_API_KEY via `wrangler secret put RESEND_API_KEY`
 * 6. Set NOTIFICATION_EMAIL in wrangler.jsonc vars (not a secret)
 */

import { z } from "zod";
import { Hono } from "hono";
import { Webhook } from "svix";
import { Resend } from "resend";
import { logger } from "@hotmetal/shared";
import type { AppEnv } from "../server";

const webhooks = new Hono<AppEnv>();

webhooks.post("/clerk", async (c) => {
  const secret = c.env.CLERK_WEBHOOK_SECRET;
  if (!secret) {
    logger("web").error("CLERK_WEBHOOK_SECRET not configured", {
      component: "webhooks",
    });
    return c.json({ error: "Webhook not configured" }, 500);
  }

  const svixId = c.req.header("svix-id");
  const svixTimestamp = c.req.header("svix-timestamp");
  const svixSignature = c.req.header("svix-signature");

  if (!svixId || !svixTimestamp || !svixSignature) {
    return c.json({ error: "Missing svix headers" }, 400);
  }

  const body = await c.req.text();

  let payload: { type: string; data: Record<string, unknown> };
  try {
    const wh = new Webhook(secret);
    wh.verify(body, {
      "svix-id": svixId,
      "svix-timestamp": svixTimestamp,
      "svix-signature": svixSignature,
    });
    payload = z
      .object({
        type: z.string(),
        data: z.record(z.string(), z.unknown()),
      })
      .parse(JSON.parse(body));
  } catch (err) {
    logger("web").error("Webhook signature verification failed", {
      component: "webhooks",
      error: err instanceof Error ? err.message : String(err),
    });
    return c.json({ error: "Invalid signature" }, 400);
  }

  if (payload.type === "user.created") {
    const user = z.object({
      id: z.string().regex(/^user_[A-Za-z0-9]+$/).max(128),
      created_at: z.number().int().positive().max(8_640_000_000_000_000),
    }).safeParse(payload.data);
    if (!user.success) return c.json({ error: "Invalid user.created event" }, 400);
    try {
      await c.env.VISION_SIGNUP.getByName(user.data.id).deliver(
        user.data.id,
        new Date(user.data.created_at).toISOString(),
      );
    } catch {
      // This is asynchronous to Clerk signup; ask Clerk to retry the webhook.
      logger("web").warn("Vision signup delivery failed", { component: "webhooks" });
      return c.json({ error: "Signup delivery unavailable" }, 503);
    }
    return c.json({ received: true });
  }

  if (payload.type === "waitlistEntry.created") {
    const email = (payload.data.email_address ?? payload.data.emailAddress) as
      string | undefined;
    logger("web").info("New waitlist entry", {
      component: "webhooks",
      email: email ?? "unknown",
      data: JSON.stringify(payload.data),
    });

    try {
      await sendWaitlistNotification(c.env, email);
    } catch (err) {
      logger("web").error("Failed to send waitlist notification email", {
        component: "webhooks",
        error: err instanceof Error ? err.message : String(err),
      });
      // Don't return error to Clerk — we received the webhook successfully
    }
  } else {
    logger("web").info("Unhandled webhook event type", {
      component: "webhooks",
      eventType: payload.type,
    });
  }

  return c.json({ received: true });
});

async function sendWaitlistNotification(
  env: Pick<Env, "RESEND_API_KEY" | "NOTIFICATION_EMAIL">,
  email?: string,
): Promise<void> {
  if (!env.RESEND_API_KEY || !env.NOTIFICATION_EMAIL) {
    logger("web").warn(
      "RESEND_API_KEY or NOTIFICATION_EMAIL not configured, skipping email",
      { component: "webhooks" },
    );
    return;
  }

  const resend = new Resend(env.RESEND_API_KEY);
  await resend.emails.send({
    from: "Hot Metal <subscriptions@mail.hotmetalapp.com>",
    to: env.NOTIFICATION_EMAIL,
    subject: `New waitlist signup${email ? `: ${email}` : ""}`,
    text: [
      "Someone just joined the Hot Metal waitlist!",
      "",
      email ? `Email: ${email}` : "Email not available in webhook payload.",
      "",
      `Time: ${new Date().toISOString()}`,
    ].join("\n"),
  });
}

export default webhooks;
