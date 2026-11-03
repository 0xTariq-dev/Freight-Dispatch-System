import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import { and, desc, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import { Router, type IRouter, type Request, type Response } from "express";
import { z } from "zod/v4";
import {
  auditEventsTable,
  clientsTable,
  customerAccessRequestsTable,
  customerPortalAccountsTable,
  customerPortalAuthTokensTable,
  customerPortalChallengesTable,
  customerPortalClientLinksTable,
  customerPortalSessionsTable,
  customerShipmentRequestsTable,
  db,
  deliveriesTable,
  deliveryMilestonesTable,
  deliveryProofsTable,
  receiptRefundsTable,
  receiptsTable,
  shipmentReturnsTable,
} from "@workspace/db";
import { userHasPermission } from "../lib/access-control";
import {
  CUSTOMER_PORTAL_COOKIE,
  getCustomerPortalCookieOptions,
} from "../lib/customer-portal-session";
import {
  enqueueCustomerNotification,
  getCustomerPortalUrl,
  hasCustomerEmailConfiguration,
  notificationEventKey,
  sendCustomerPortalEmail,
} from "../lib/customer-email";

const router: IRouter = Router();
const GUEST_SESSION_MS = 30 * 60_000;
const ACCOUNT_SESSION_MS = 14 * 24 * 60 * 60_000;
const CODE_TTL_MS = 10 * 60_000;
const TRACKING_CODE_MAX_ATTEMPTS = 5;
const MAX_PORTAL_SHIPMENTS = 500;
const RATE_WINDOW_MS = 10 * 60_000;
const MAX_RATE_BUCKETS = 20_000;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

const trackingRequestSchema = z.object({
  trackingNumber: z.string().trim().min(4).max(80),
});
const trackingVerifySchema = trackingRequestSchema.extend({
  code: z.string().regex(/^\d{6}$/),
});
const loginSchema = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(128),
});
const portalEmailSchema = z.object({ email: z.email().max(254) });
const verifyLinkSchema = z.object({
  token: z.string().min(32).max(256),
  password: z.string().min(12).max(128).optional(),
});
const accessReviewSchema = z.object({
  decision: z.enum(["approve", "reject"]),
  note: z.string().trim().max(500).optional(),
});
const customerRequestSchema = z.object({
  type: z.enum(["return", "address_change", "date_change", "cancellation"]),
  reason: z.string().trim().min(5).max(1000),
  requestedAddress: z.string().trim().max(500).optional(),
  requestedDate: z.iso.date().optional(),
  lineItemIndices: z.array(z.number().int().nonnegative()).max(100).optional(),
}).superRefine((input, ctx) => {
  if (input.type === "address_change" && !input.requestedAddress) {
    ctx.addIssue({ code: "custom", path: ["requestedAddress"], message: "A new destination address is required" });
  }
  if (input.type === "date_change" && !input.requestedDate) {
    ctx.addIssue({ code: "custom", path: ["requestedDate"], message: "A new delivery date is required" });
  }
  if (input.type === "return" && (!input.lineItemIndices?.length || new Set(input.lineItemIndices).size !== input.lineItemIndices.length)) {
    ctx.addIssue({ code: "custom", path: ["lineItemIndices"], message: "Choose at least one whole shipment item to return" });
  }
  if (input.type !== "return" && input.lineItemIndices?.length) {
    ctx.addIssue({ code: "custom", path: ["lineItemIndices"], message: "Items can only be selected for a return request" });
  }
});

const shipmentStatusLabels: Record<string, string> = {
  pending: "Pending",
  in_transit: "In transit",
  delivered: "Delivered",
  cancelled: "Cancelled",
};
const milestoneLabels: Record<string, string> = {
  shipment_created: "Shipment created",
  picked_up: "Picked up",
  hub_arrived: "Arrived at hub",
  hub_departed: "Departed hub",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  failed_delivery: "Delivery attempt failed",
};

function emailKey(email: string): string {
  return email.trim().toLowerCase();
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function secretHmac(value: string): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("session_secret_not_configured");
  return createHmac("sha256", secret).update(value).digest("hex");
}

function matchesHash(expected: string, received: string): boolean {
  const expectedBytes = Buffer.from(expected, "hex");
  const receivedBytes = Buffer.from(received, "hex");
  return expectedBytes.length === receivedBytes.length && timingSafeEqual(expectedBytes, receivedBytes);
}

function sourceIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || "unknown";
}

function allowRequest(key: string, maxCount: number): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    if (!bucket && rateBuckets.size >= MAX_RATE_BUCKETS) {
      for (const [bucketKey, value] of rateBuckets) {
        if (value.resetAt <= now) rateBuckets.delete(bucketKey);
      }
      if (rateBuckets.size >= MAX_RATE_BUCKETS) return false;
    }
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
  } else if (bucket.count >= maxCount) {
    return false;
  } else {
    bucket.count += 1;
  }
  if (rateBuckets.size > 10_000) {
    for (const [bucketKey, value] of rateBuckets) {
      if (value.resetAt <= now) rateBuckets.delete(bucketKey);
    }
  }
  return true;
}

async function createPortalSession(
  res: Response,
  values: { accountId?: string; guestDeliveryId?: number; guestClientId?: number },
  maxAge: number,
): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + maxAge);
  await db.insert(customerPortalSessionsTable).values({
    tokenHash: hashToken(token),
    accountId: values.accountId ?? null,
    guestDeliveryId: values.guestDeliveryId ?? null,
    guestClientId: values.guestClientId ?? null,
    expiresAt,
  });
  res.cookie(CUSTOMER_PORTAL_COOKIE, token, getCustomerPortalCookieOptions(expiresAt));
}

async function getPortalSession(req: Request) {
  const rawToken = req.cookies?.[CUSTOMER_PORTAL_COOKIE];
  if (typeof rawToken !== "string" || rawToken.length < 32 || rawToken.length > 128) return null;
  const [session] = await db.select().from(customerPortalSessionsTable)
    .where(and(
      eq(customerPortalSessionsTable.tokenHash, hashToken(rawToken)),
      gt(customerPortalSessionsTable.expiresAt, new Date()),
    )).limit(1);
  return session ?? null;
}

async function getPortalAccount(req: Request) {
  const session = await getPortalSession(req);
  if (!session?.accountId) return null;
  const [account] = await db.select().from(customerPortalAccountsTable)
    .where(and(
      eq(customerPortalAccountsTable.id, session.accountId),
      eq(customerPortalAccountsTable.isActive, true),
    )).limit(1);
  return account ? { account, session } : null;
}

async function getPortalAccountProfile(accountId: string) {
  const clients = await db.select({
    id: clientsTable.id,
    name: clientsTable.name,
  }).from(customerPortalClientLinksTable)
    .innerJoin(clientsTable, eq(customerPortalClientLinksTable.clientId, clientsTable.id))
    .where(eq(customerPortalClientLinksTable.accountId, accountId))
    .orderBy(clientsTable.name);
  const [account] = await db.select({ email: customerPortalAccountsTable.email })
    .from(customerPortalAccountsTable)
    .where(eq(customerPortalAccountsTable.id, accountId)).limit(1);
  return { email: account?.email ?? "", clients };
}

function toMilestone(milestone: typeof deliveryMilestonesTable.$inferSelect) {
  return {
    milestoneKey: milestone.milestoneKey,
    label: milestoneLabels[milestone.milestoneKey] ?? "Shipment update",
    occurredAt: milestone.occurredAt.toISOString(),
    notes: milestone.notes,
  };
}

async function getGuestTrackingView(deliveryId: number) {
  const [delivery] = await db.select().from(deliveriesTable)
    .where(eq(deliveriesTable.id, deliveryId)).limit(1);
  if (!delivery) return null;
  const milestones = await db.select().from(deliveryMilestonesTable)
    .where(eq(deliveryMilestonesTable.deliveryId, delivery.id))
    .orderBy(deliveryMilestonesTable.occurredAt, deliveryMilestonesTable.id)
    .limit(100);
  const [proof] = await db.select({ recipientName: deliveryProofsTable.recipientName })
    .from(deliveryProofsTable)
    .where(eq(deliveryProofsTable.deliveryId, delivery.id))
    .orderBy(desc(deliveryProofsTable.version))
    .limit(1);
  return {
    trackingNumber: delivery.trackingNumber,
    status: delivery.status,
    statusLabel: shipmentStatusLabels[delivery.status] ?? "Shipment update",
    scheduledDate: delivery.scheduledDate,
    deliveredAt: delivery.deliveredAt?.toISOString() ?? null,
    recipientName: proof?.recipientName ?? null,
    timeline: milestones.map(toMilestone),
  };
}

async function getVerifiedChallenge(
  req: Request,
  trackingNumber: string,
  code: string,
  challengeType: "guest" | "client_link",
  accountId?: string,
) {
  const ipDigest = secretHmac(`ip|${sourceIp(req)}`);
  const result = await db.transaction(async (tx) => {
    const [challenge] = await tx.select().from(customerPortalChallengesTable)
      .where(and(
        eq(customerPortalChallengesTable.challengeType, challengeType),
        eq(sql`lower(${customerPortalChallengesTable.trackingNumber})`, trackingNumber.toLowerCase()),
        accountId
          ? eq(customerPortalChallengesTable.accountId, accountId)
          : isNull(customerPortalChallengesTable.accountId),
        isNull(customerPortalChallengesTable.consumedAt),
        gt(customerPortalChallengesTable.expiresAt, new Date()),
      ))
      .orderBy(desc(customerPortalChallengesTable.createdAt))
      .limit(1)
      .for("update");
    if (!challenge || challenge.attempts >= TRACKING_CODE_MAX_ATTEMPTS) return null;
    const receivedHash = secretHmac(`${challengeType}|${challenge.trackingNumber}|${code}`);
    if (!matchesHash(challenge.codeHash, receivedHash) || !matchesHash(challenge.sourceIpHash, ipDigest)) {
      await tx.update(customerPortalChallengesTable)
        .set({ attempts: challenge.attempts + 1 })
        .where(eq(customerPortalChallengesTable.id, challenge.id));
      return null;
    }
    await tx.update(customerPortalChallengesTable)
      .set({ attempts: challenge.attempts + 1, consumedAt: new Date() })
      .where(eq(customerPortalChallengesTable.id, challenge.id));
    return challenge;
  });
  if (!result) return null;
  return result;
}

async function issueTrackingCode(
  req: Request,
  res: Response,
  input: z.infer<typeof trackingRequestSchema>,
  challengeType: "guest" | "client_link",
  accountId?: string,
): Promise<void> {
  const normalizedTracking = input.trackingNumber.trim();
  const ipDigest = secretHmac(`ip|${sourceIp(req)}`);
  const trackingDigest = secretHmac(`tracking|${normalizedTracking.toLowerCase()}|${challengeType}`);
  if (!allowRequest(`ip:${ipDigest}`, 8) || !allowRequest(`tracking:${trackingDigest}`, 3)) {
    res.setHeader("Retry-After", "600");
    res.status(429).json({ error: "Too many verification requests. Try again later." });
    return;
  }
  if (!(await hasCustomerEmailConfiguration())) {
    res.status(503).json({ error: "Email verification is temporarily unavailable. Try again later." });
    return;
  }

  const [match] = await db.select({
    id: deliveriesTable.id,
    trackingNumber: deliveriesTable.trackingNumber,
    clientId: deliveriesTable.clientId,
    email: clientsTable.email,
  }).from(deliveriesTable)
    .innerJoin(clientsTable, eq(deliveriesTable.clientId, clientsTable.id))
    .where(eq(sql`lower(${deliveriesTable.trackingNumber})`, normalizedTracking.toLowerCase()))
    .limit(1);
  // Always return the same accepted response for unknown tracking numbers.
  if (!match || !z.email().safeParse(match.email).success) {
    res.status(202).json({ message: "If the tracking details match, a verification code will be sent to the registered email." });
    return;
  }
  const code = String(randomInt(100_000, 1_000_000));
  const expiresAt = new Date(Date.now() + CODE_TTL_MS);
  const codeHash = secretHmac(`${challengeType}|${match.trackingNumber}|${code}`);
  await db.insert(customerPortalChallengesTable).values({
    challengeType,
    trackingNumber: match.trackingNumber,
    deliveryId: match.id,
    clientId: match.clientId,
    accountId: accountId ?? null,
    email: emailKey(match.email),
    codeHash,
    sourceIpHash: ipDigest,
    expiresAt,
  });
  try {
    await sendCustomerPortalEmail({
      to: match.email,
      subject: "Global Express verification code",
      text: `Your Global Express verification code is ${code}. It expires in 10 minutes. If you did not request it, ignore this email.`,
      idempotencyKey: `portal-otp-${codeHash}`,
    });
    res.status(202).json({ message: "If the tracking details match, a verification code will be sent to the registered email." });
  } catch (error) {
    await db.delete(customerPortalChallengesTable)
      .where(and(
        eq(customerPortalChallengesTable.codeHash, codeHash),
        isNull(customerPortalChallengesTable.consumedAt),
      ));
    req.log.error(
      { code: "customer_email_send_failed" },
      "Customer verification email could not be sent",
    );
    res.status(503).json({ error: "Email verification is temporarily unavailable. Try again later." });
  }
}

router.post("/customer-portal/tracking/request-code", async (req, res): Promise<void> => {
  const parsed = trackingRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Enter a valid tracking number" });
    return;
  }
  await issueTrackingCode(req, res, parsed.data, "guest");
});

router.post("/customer-portal/tracking/verify-code", async (req, res): Promise<void> => {
  const parsed = trackingVerifySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Enter the tracking number and six-digit code" });
    return;
  }
  const challenge = await getVerifiedChallenge(req, parsed.data.trackingNumber.trim(), parsed.data.code, "guest");
  if (!challenge) {
    res.status(400).json({ error: "The verification code is invalid, expired, or has reached its attempt limit." });
    return;
  }
  const view = await getGuestTrackingView(challenge.deliveryId);
  if (!view) {
    res.status(404).json({ error: "Shipment not found" });
    return;
  }
  await createPortalSession(res, {
    guestDeliveryId: challenge.deliveryId,
    guestClientId: challenge.clientId,
  }, GUEST_SESSION_MS);
  res.json(view);
});

router.post("/customer-portal/access-requests", async (req, res): Promise<void> => {
  const session = await getPortalSession(req);
  if (!session || session.accountId || !session.guestClientId || !session.guestDeliveryId) {
    res.status(401).json({ error: "Verify a tracking number before requesting account access" });
    return;
  }
  const ipDigest = secretHmac(`access-request-ip|${sourceIp(req)}`);
  const clientDigest = secretHmac(`access-request-client|${session.guestClientId}`);
  if (!allowRequest(`access-request-ip:${ipDigest}`, 8) || !allowRequest(`access-request-client:${clientDigest}`, 3)) {
    res.setHeader("Retry-After", String(RATE_WINDOW_MS / 1000));
    res.status(429).json({ error: "Too many access requests. Try again later." });
    return;
  }
  const [client] = await db.select().from(clientsTable)
    .where(eq(clientsTable.id, session.guestClientId)).limit(1);
  if (!client || !z.email().safeParse(client.email).success) {
    res.status(400).json({ error: "The registered client contact cannot request portal access" });
    return;
  }
  const email = emailKey(client.email);
  const [account] = await db.select().from(customerPortalAccountsTable)
    .where(eq(sql`lower(${customerPortalAccountsTable.email})`, email)).limit(1);
  const [existingLink] = account
    ? await db.select({ id: customerPortalClientLinksTable.id }).from(customerPortalClientLinksTable)
      .where(and(
        eq(customerPortalClientLinksTable.accountId, account.id),
        eq(customerPortalClientLinksTable.clientId, client.id),
      )).limit(1)
    : [];
  if (!existingLink) {
    await db.insert(customerAccessRequestsTable).values({
      requestType: account ? "client_link" : "account",
      email,
      clientId: client.id,
      deliveryId: session.guestDeliveryId,
      accountId: account?.id ?? null,
    }).onConflictDoNothing();
  }
  res.status(202).json({ message: "Your request was received for administrator review." });
});

router.post("/customer-portal/client-link/request-code", async (req, res): Promise<void> => {
  const portal = await getPortalAccount(req);
  if (!portal) {
    res.status(401).json({ error: "Sign in before requesting another client link" });
    return;
  }
  const parsed = trackingRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Enter a valid tracking number" });
    return;
  }
  await issueTrackingCode(req, res, parsed.data, "client_link", portal.account.id);
});

router.post("/customer-portal/client-link/verify-code", async (req, res): Promise<void> => {
  const portal = await getPortalAccount(req);
  if (!portal) {
    res.status(401).json({ error: "Sign in before requesting another client link" });
    return;
  }
  const parsed = trackingVerifySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Enter the tracking number and six-digit code" });
    return;
  }
  const challenge = await getVerifiedChallenge(
    req,
    parsed.data.trackingNumber.trim(),
    parsed.data.code,
    "client_link",
    portal.account.id,
  );
  if (!challenge) {
    res.status(400).json({ error: "The verification code is invalid, expired, or has reached its attempt limit." });
    return;
  }
  const [linked] = await db.select({ id: customerPortalClientLinksTable.id })
    .from(customerPortalClientLinksTable)
    .where(and(
      eq(customerPortalClientLinksTable.accountId, portal.account.id),
      eq(customerPortalClientLinksTable.clientId, challenge.clientId),
    )).limit(1);
  if (!linked) {
    await db.insert(customerAccessRequestsTable).values({
      requestType: "client_link",
      email: portal.account.email,
      clientId: challenge.clientId,
      deliveryId: challenge.deliveryId,
      accountId: portal.account.id,
    }).onConflictDoNothing();
  }
  res.status(202).json({ message: "Your client-link request was received for administrator review." });
});

router.post("/customer-portal/auth/login", async (req, res): Promise<void> => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Enter a valid email and password" });
    return;
  }
  const ipDigest = secretHmac(`portal-login|${sourceIp(req)}`);
  if (!allowRequest(`portal-login:${ipDigest}`, 8)) {
    res.setHeader("Retry-After", "600");
    res.status(429).json({ error: "Too many sign-in attempts. Try again later." });
    return;
  }
  const email = emailKey(parsed.data.email);
  const emailDigest = secretHmac(`portal-login-email|${email}`);
  if (!allowRequest(`portal-login-email:${emailDigest}`, 8)) {
    res.setHeader("Retry-After", String(RATE_WINDOW_MS / 1000));
    res.status(429).json({ error: "Too many sign-in attempts. Try again later." });
    return;
  }
  const [account] = await db.select().from(customerPortalAccountsTable)
    .where(eq(sql`lower(${customerPortalAccountsTable.email})`, email)).limit(1);
  const passwordMatches = account?.passwordHash
    ? await bcrypt.compare(parsed.data.password, account.passwordHash)
    : false;
  if (!account?.isActive || !passwordMatches) {
    res.status(401).json({ error: "Email or password is incorrect" });
    return;
  }
  await createPortalSession(res, { accountId: account.id }, ACCOUNT_SESSION_MS);
  res.json({ account: await getPortalAccountProfile(account.id) });
});

router.post("/customer-portal/auth/request-link", async (req, res): Promise<void> => {
  const parsed = portalEmailSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Enter a valid email address" });
    return;
  }
  const email = emailKey(parsed.data.email);
  const ipDigest = secretHmac(`portal-link-ip|${sourceIp(req)}`);
  const emailDigest = secretHmac(`portal-link-email|${email}`);
  if (!allowRequest(`portal-link-ip:${ipDigest}`, 5) || !allowRequest(`portal-link-email:${emailDigest}`, 3)) {
    res.setHeader("Retry-After", String(RATE_WINDOW_MS / 1000));
    res.status(429).json({ error: "Too many sign-in link requests. Try again later." });
    return;
  }
  if (!(await hasCustomerEmailConfiguration())) {
    res.status(503).json({ error: "Customer email sign-in is not configured yet." });
    return;
  }
  const [account] = await db.select().from(customerPortalAccountsTable)
    .where(and(
      eq(sql`lower(${customerPortalAccountsTable.email})`, email),
      eq(customerPortalAccountsTable.isActive, true),
    )).limit(1);
  if (account) {
    const rawToken = randomBytes(32).toString("base64url");
    const purpose = account.passwordHash ? "sign_in" : "activation";
    await db.insert(customerPortalAuthTokensTable).values({
      tokenHash: hashToken(rawToken),
      accountId: account.id,
      purpose,
      expiresAt: new Date(Date.now() + 20 * 60_000),
    });
    const portalUrl = getCustomerPortalUrl(`portal?token=${encodeURIComponent(rawToken)}`);
    if (portalUrl) {
      try {
        await sendCustomerPortalEmail({
          to: account.email,
          subject: purpose === "activation" ? "Activate your Global Express account" : "Your Global Express sign-in link",
          text: purpose === "activation"
            ? `Your customer portal access is approved. Set a password and sign in using this secure link: ${portalUrl}\nThe link expires in 20 minutes.`
            : `Use this secure link to sign in to Global Express: ${portalUrl}\nThe link expires in 20 minutes.`,
          idempotencyKey: `portal-link-${hashToken(rawToken)}`,
        });
      } catch (error) {
        await db.delete(customerPortalAuthTokensTable)
          .where(eq(customerPortalAuthTokensTable.tokenHash, hashToken(rawToken)));
        req.log.error(
          { code: "customer_email_send_failed" },
          "Customer portal sign-in link could not be sent",
        );
      }
    }
  }
  res.status(202).json({ message: "If an approved account exists, a sign-in link will be sent to that email." });
});

router.post("/customer-portal/auth/verify-link", async (req, res): Promise<void> => {
  const parsed = verifyLinkSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "The sign-in link is invalid or expired" });
    return;
  }
  const ipDigest = secretHmac(`portal-link-verify|${sourceIp(req)}`);
  if (!allowRequest(`portal-link-verify:${ipDigest}`, 20)) {
    res.setHeader("Retry-After", String(RATE_WINDOW_MS / 1000));
    res.status(429).json({ error: "Too many sign-in attempts. Try again later." });
    return;
  }
  const outcome = await db.transaction(async (tx) => {
    const [token] = await tx.select().from(customerPortalAuthTokensTable)
      .where(and(
        eq(customerPortalAuthTokensTable.tokenHash, hashToken(parsed.data.token)),
        isNull(customerPortalAuthTokensTable.consumedAt),
        gt(customerPortalAuthTokensTable.expiresAt, new Date()),
      ))
      .limit(1)
      .for("update");
    if (!token) return null;
    const [account] = await tx.select().from(customerPortalAccountsTable)
      .where(and(
        eq(customerPortalAccountsTable.id, token.accountId),
        eq(customerPortalAccountsTable.isActive, true),
      )).limit(1);
    if (!account) return null;
    if (!account.passwordHash) {
      if (token.purpose !== "activation" || !parsed.data.password) return { needsPassword: true as const };
      const passwordHash = await bcrypt.hash(parsed.data.password, 12);
      await tx.update(customerPortalAccountsTable).set({
        passwordHash,
        emailVerifiedAt: new Date(),
        updatedAt: new Date(),
      }).where(eq(customerPortalAccountsTable.id, account.id));
    }
    await tx.update(customerPortalAuthTokensTable)
      .set({ consumedAt: new Date() })
      .where(eq(customerPortalAuthTokensTable.tokenHash, token.tokenHash));
    return { accountId: account.id, needsPassword: false as const };
  });
  if (!outcome) {
    res.status(400).json({ error: "The sign-in link is invalid or expired" });
    return;
  }
  if (outcome.needsPassword) {
    res.status(400).json({ error: "Set a password to activate your account" });
    return;
  }
  await createPortalSession(res, { accountId: outcome.accountId }, ACCOUNT_SESSION_MS);
  res.json({ account: await getPortalAccountProfile(outcome.accountId) });
});

router.post("/customer-portal/auth/logout", async (req, res): Promise<void> => {
  const token = req.cookies?.[CUSTOMER_PORTAL_COOKIE];
  if (typeof token === "string") {
    await db.delete(customerPortalSessionsTable)
      .where(eq(customerPortalSessionsTable.tokenHash, hashToken(token)));
  }
  res.clearCookie(CUSTOMER_PORTAL_COOKIE, {
    ...getCustomerPortalCookieOptions(new Date(0)),
    expires: new Date(0),
  });
  res.json({ message: "Signed out" });
});

router.get("/customer-portal/me", async (req, res): Promise<void> => {
  const portal = await getPortalAccount(req);
  if (!portal) {
    res.status(401).json({ error: "Sign in to view your customer account" });
    return;
  }
  res.json(await getPortalAccountProfile(portal.account.id));
});

async function getLinkedClientIds(accountId: string): Promise<number[]> {
  const links = await db.select({ clientId: customerPortalClientLinksTable.clientId })
    .from(customerPortalClientLinksTable)
    .where(eq(customerPortalClientLinksTable.accountId, accountId));
  return links.map((link) => link.clientId);
}

router.get("/customer-portal/shipments", async (req, res): Promise<void> => {
  const portal = await getPortalAccount(req);
  if (!portal) {
    res.status(401).json({ error: "Sign in to view shipments" });
    return;
  }
  const clientIds = await getLinkedClientIds(portal.account.id);
  if (!clientIds.length) {
    res.json([]);
    return;
  }
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - 12);
  const shipments = await db.select().from(deliveriesTable)
    .where(and(
      inArray(deliveriesTable.clientId, clientIds),
      gt(deliveriesTable.createdAt, cutoff),
    ))
    .orderBy(desc(deliveriesTable.createdAt))
    .limit(MAX_PORTAL_SHIPMENTS);
  const receipts = shipments.length
    ? await db.select().from(receiptsTable).where(inArray(receiptsTable.clientId, clientIds))
    : [];
  const refunds = receipts.length
    ? await db.select().from(receiptRefundsTable).where(inArray(receiptRefundsTable.receiptId, receipts.map((receipt) => receipt.id)))
    : [];
  const receiptStatusesByDelivery = new Map<number, Set<string>>();
  for (const receipt of receipts) {
    const statusLabel = ({
      issued: "Issued",
      paid: "Paid",
      refund_full: "Fully refunded",
      refund_partial: "Partially refunded",
    } as Record<string, string>)[receipt.status] ?? "Receipt update";
    const relatedIds = receipt.deliveryIds?.length ? receipt.deliveryIds : [receipt.deliveryId];
    for (const deliveryId of relatedIds) {
      if (!shipments.some((shipment) => shipment.id === deliveryId)) continue;
      const statuses = receiptStatusesByDelivery.get(deliveryId) ?? new Set<string>();
      statuses.add(statusLabel);
      const refundCount = refunds.filter((refund) => refund.receiptId === receipt.id).length;
      if (refundCount && !statusLabel.toLowerCase().includes("refund")) statuses.add("Refund in progress");
      receiptStatusesByDelivery.set(deliveryId, statuses);
    }
  }
  const requests = await db.select({
    deliveryId: customerShipmentRequestsTable.deliveryId,
  }).from(customerShipmentRequestsTable)
    .where(and(
      eq(customerShipmentRequestsTable.accountId, portal.account.id),
      inArray(customerShipmentRequestsTable.clientId, clientIds),
      eq(customerShipmentRequestsTable.status, "pending"),
    ));
  const requestCounts = new Map<number, number>();
  for (const request of requests) requestCounts.set(request.deliveryId, (requestCounts.get(request.deliveryId) ?? 0) + 1);
  res.json(shipments.map((shipment) => ({
    id: shipment.id,
    trackingNumber: shipment.trackingNumber,
    status: shipment.status,
    statusLabel: shipmentStatusLabels[shipment.status] ?? "Shipment update",
    scheduledDate: shipment.scheduledDate,
    createdAt: shipment.createdAt.toISOString(),
    deliveredAt: shipment.deliveredAt?.toISOString() ?? null,
    clientName: shipment.clientName,
    receiptStatuses: [...(receiptStatusesByDelivery.get(shipment.id) ?? [])],
    openRequestCount: requestCounts.get(shipment.id) ?? 0,
  })));
});

router.get("/customer-portal/shipments/:id", async (req, res): Promise<void> => {
  const portal = await getPortalAccount(req);
  const id = z.coerce.number().int().positive().safeParse(req.params.id);
  if (!portal) {
    res.status(401).json({ error: "Sign in to view shipment details" });
    return;
  }
  if (!id.success) {
    res.status(400).json({ error: "Invalid shipment id" });
    return;
  }
  const clientIds = await getLinkedClientIds(portal.account.id);
  const [shipment] = await db.select().from(deliveriesTable)
    .where(and(
      eq(deliveriesTable.id, id.data),
      inArray(deliveriesTable.clientId, clientIds.length ? clientIds : [-1]),
    )).limit(1);
  if (!shipment) {
    res.status(404).json({ error: "Shipment not found" });
    return;
  }
  const milestones = await db.select().from(deliveryMilestonesTable)
    .where(eq(deliveryMilestonesTable.deliveryId, shipment.id))
    .orderBy(deliveryMilestonesTable.occurredAt, deliveryMilestonesTable.id)
    .limit(100);
  const [proof] = await db.select({ recipientName: deliveryProofsTable.recipientName })
    .from(deliveryProofsTable)
    .where(eq(deliveryProofsTable.deliveryId, shipment.id))
    .orderBy(desc(deliveryProofsTable.version))
    .limit(1);
  const receipts = await db.select({ status: receiptsTable.status })
    .from(receiptsTable)
    .where(and(
      eq(receiptsTable.clientId, shipment.clientId),
      or(
        eq(receiptsTable.deliveryId, shipment.id),
        sql`${receiptsTable.deliveryIds} @> ARRAY[${shipment.id}]::integer[]`,
      ),
    ));
  res.json({
    id: shipment.id,
    trackingNumber: shipment.trackingNumber,
    status: shipment.status,
    statusLabel: shipmentStatusLabels[shipment.status] ?? "Shipment update",
    scheduledDate: shipment.scheduledDate,
    createdAt: shipment.createdAt.toISOString(),
    deliveredAt: shipment.deliveredAt?.toISOString() ?? null,
    clientName: shipment.clientName,
    receiptStatuses: receipts.map((receipt) => ({
      issued: "Issued",
      paid: "Paid",
      refund_full: "Fully refunded",
      refund_partial: "Partially refunded",
    } as Record<string, string>)[receipt.status] ?? "Receipt update"),
    openRequestCount: 0,
    originAddress: shipment.originAddress,
    destinationAddress: shipment.destinationAddress,
    recipientName: proof?.recipientName ?? null,
    timeline: milestones.map(toMilestone),
  });
});

router.post("/customer-portal/shipments/:id/requests", async (req, res): Promise<void> => {
  const portal = await getPortalAccount(req);
  const id = z.coerce.number().int().positive().safeParse(req.params.id);
  const input = customerRequestSchema.safeParse(req.body);
  if (!portal) {
    res.status(401).json({ error: "Sign in to submit a shipment request" });
    return;
  }
  if (!id.success || !input.success) {
    res.status(400).json({ error: input.success ? "Invalid shipment id" : input.error.issues[0]?.message ?? "Invalid request" });
    return;
  }
  const ipDigest = secretHmac(`customer-shipment-request-ip|${sourceIp(req)}`);
  const accountDigest = secretHmac(`customer-shipment-request-account|${portal.account.id}`);
  if (!allowRequest(`customer-shipment-request-ip:${ipDigest}`, 12)
    || !allowRequest(`customer-shipment-request-account:${accountDigest}`, 5)) {
    res.setHeader("Retry-After", String(RATE_WINDOW_MS / 1000));
    res.status(429).json({ error: "Too many shipment requests. Try again later." });
    return;
  }
  const clientIds = await getLinkedClientIds(portal.account.id);
  const [shipment] = await db.select().from(deliveriesTable)
    .where(and(
      eq(deliveriesTable.id, id.data),
      inArray(deliveriesTable.clientId, clientIds.length ? clientIds : [-1]),
    )).limit(1);
  if (!shipment) {
    res.status(404).json({ error: "Shipment not found" });
    return;
  }
  const request = input.data;
  if (request.type === "return") {
    if (shipment.status !== "delivered") {
      res.status(409).json({ error: "Returns can only be requested for delivered shipments" });
      return;
    }
    const lineItems = Array.isArray(shipment.lineItems) ? shipment.lineItems as Array<{ itemId?: number }> : [];
    if (!request.lineItemIndices?.every((index) => index < lineItems.length)) {
      res.status(400).json({ error: "Choose items that belong to this shipment" });
      return;
    }
  }
  if (request.type === "address_change" || request.type === "date_change") {
    if (shipment.status !== "pending") {
      res.status(409).json({ error: "Shipment details can only be requested while the shipment is pending" });
      return;
    }
  }
  if (request.type === "cancellation") {
    if (shipment.status !== "pending" && shipment.status !== "in_transit") {
      res.status(409).json({ error: "This shipment can no longer be cancelled" });
      return;
    }
    const [receipt] = await db.select({ id: receiptsTable.id }).from(receiptsTable)
      .where(or(
        eq(receiptsTable.deliveryId, shipment.id),
        sql`${receiptsTable.deliveryIds} @> ARRAY[${shipment.id}]::integer[]`,
      )).limit(1);
    if (receipt) {
      res.status(409).json({ error: "A shipment with a receipt cannot be cancelled" });
      return;
    }
  }

  const [created] = await db.insert(customerShipmentRequestsTable).values({
    accountId: portal.account.id,
    clientId: shipment.clientId,
    deliveryId: shipment.id,
    type: request.type,
    reason: request.reason,
    requestedAddress: request.requestedAddress ?? null,
    requestedDate: request.requestedDate ?? null,
    lineItemIndices: request.lineItemIndices ?? [],
  }).returning();
  if (!created) {
    res.status(500).json({ error: "Unable to save the request" });
    return;
  }
  await enqueueCustomerNotification(
    notificationEventKey("customer_request", created.id, "created"),
    {
      to: portal.account.email,
      subject: "Global Express received your shipment request",
      text: `We received your ${request.type.replaceAll("_", " ")} request for shipment ${shipment.trackingNumber}. It is waiting for staff review.`,
    },
  );
  res.status(201).json({
    id: created.id,
    deliveryId: shipment.id,
    trackingNumber: shipment.trackingNumber,
    type: created.type,
    status: created.status,
    reason: created.reason,
    requestedAddress: created.requestedAddress,
    requestedDate: created.requestedDate,
    lineItemIndices: created.lineItemIndices,
    reviewNote: created.reviewNote,
    createdAt: created.createdAt.toISOString(),
  });
});

router.get("/customer-portal/requests", async (req, res): Promise<void> => {
  const portal = await getPortalAccount(req);
  if (!portal) {
    res.status(401).json({ error: "Sign in to view your requests" });
    return;
  }
  const clientIds = await getLinkedClientIds(portal.account.id);
  if (!clientIds.length) {
    res.json([]);
    return;
  }
  const requests = await db.select({
    request: customerShipmentRequestsTable,
    trackingNumber: deliveriesTable.trackingNumber,
  }).from(customerShipmentRequestsTable)
    .innerJoin(deliveriesTable, eq(customerShipmentRequestsTable.deliveryId, deliveriesTable.id))
    .where(and(
      eq(customerShipmentRequestsTable.accountId, portal.account.id),
      eq(customerShipmentRequestsTable.clientId, deliveriesTable.clientId),
      inArray(customerShipmentRequestsTable.clientId, clientIds),
      inArray(deliveriesTable.clientId, clientIds),
    ))
    .orderBy(desc(customerShipmentRequestsTable.createdAt))
    .limit(200);
  res.json(requests.map(({ request, trackingNumber }) => ({
    id: request.id,
    deliveryId: request.deliveryId,
    trackingNumber,
    type: request.type,
    status: request.status,
    reason: request.reason,
    requestedAddress: request.requestedAddress,
    requestedDate: request.requestedDate,
    lineItemIndices: request.lineItemIndices,
    reviewNote: request.reviewNote,
    createdAt: request.createdAt.toISOString(),
  })));
});

router.get("/admin/customer-access-requests", async (req, res): Promise<void> => {
  if (!req.isAuthenticated() || req.user?.role !== "admin") {
    res.status(req.isAuthenticated() ? 403 : 401).json({ error: "Administrator access required" });
    return;
  }
  const rows = await db.select({
    request: customerAccessRequestsTable,
    clientName: clientsTable.name,
    trackingNumber: deliveriesTable.trackingNumber,
  }).from(customerAccessRequestsTable)
    .innerJoin(clientsTable, eq(customerAccessRequestsTable.clientId, clientsTable.id))
    .innerJoin(deliveriesTable, eq(customerAccessRequestsTable.deliveryId, deliveriesTable.id))
    .where(eq(customerAccessRequestsTable.status, "pending"))
    .orderBy(customerAccessRequestsTable.createdAt)
    .limit(300);
  res.json(rows.map(({ request, clientName, trackingNumber }) => ({
    id: request.id,
    email: request.email,
    clientId: request.clientId,
    clientName,
    trackingNumber,
    status: request.status,
    requestType: request.requestType,
    createdAt: request.createdAt.toISOString(),
  })));
});

router.post("/admin/customer-access-requests/:id/review", async (req, res): Promise<void> => {
  if (!req.isAuthenticated() || req.user?.role !== "admin") {
    res.status(req.isAuthenticated() ? 403 : 401).json({ error: "Administrator access required" });
    return;
  }
  const id = z.coerce.number().int().positive().safeParse(req.params.id);
  const input = accessReviewSchema.safeParse(req.body);
  if (!id.success || !input.success) {
    res.status(400).json({ error: input.success ? "Invalid request id" : input.error.issues[0]?.message ?? "Invalid review" });
    return;
  }
  const result = await db.transaction(async (tx) => {
    const [request] = await tx.select().from(customerAccessRequestsTable)
      .where(and(
        eq(customerAccessRequestsTable.id, id.data),
        eq(customerAccessRequestsTable.status, "pending"),
      )).for("update").limit(1);
    if (!request) return null;
    let accountId = request.accountId;
    if (input.data.decision === "approve") {
      const [account] = await tx.insert(customerPortalAccountsTable).values({
        email: emailKey(request.email),
        emailVerifiedAt: new Date(),
      }).onConflictDoUpdate({
        target: customerPortalAccountsTable.email,
        set: { isActive: true, emailVerifiedAt: new Date(), updatedAt: new Date() },
      }).returning({ id: customerPortalAccountsTable.id });
      if (!account) throw new Error("customer_account_create_failed");
      accountId = account.id;
      await tx.insert(customerPortalClientLinksTable).values({
        accountId,
        clientId: request.clientId,
        approvedBy: req.user?.id ?? null,
      }).onConflictDoNothing();
    }
    await tx.update(customerAccessRequestsTable).set({
      status: input.data.decision === "approve" ? "approved" : "rejected",
      reviewedBy: req.user?.id ?? null,
      reviewNote: input.data.note?.trim() || null,
      reviewedAt: new Date(),
    }).where(eq(customerAccessRequestsTable.id, request.id));
    await tx.insert(auditEventsTable).values({
      actorUserId: req.user?.id ?? null,
      action: `customer_access.${input.data.decision}`,
      entityType: "customer_access_request",
      entityId: request.id,
      entityLabel: request.email,
      details: { clientId: request.clientId, requestType: request.requestType },
    });
    return { request, accountId };
  });
  if (!result) {
    res.status(404).json({ error: "Pending customer access request not found" });
    return;
  }
  if (input.data.decision === "approve") {
    const portalUrl = getCustomerPortalUrl("portal");
    if (portalUrl) {
      await enqueueCustomerNotification(
        notificationEventKey("customer_access", result.request.id, "approved"),
        {
          to: result.request.email,
          subject: "Global Express customer access approved",
          text: `Your customer access request has been approved. Open the portal to sign in: ${portalUrl}\nIf you have not set a password, request an email sign-in link from the portal.`,
        },
      );
    }
  } else {
    await enqueueCustomerNotification(
      notificationEventKey("customer_access", result.request.id, "rejected"),
      {
        to: result.request.email,
        subject: "Global Express customer access request update",
        text: `Your customer access request was not approved. Contact your freight representative if you need help.`,
      },
    );
  }
  res.json({ message: input.data.decision === "approve" ? "Customer access approved" : "Customer access rejected" });
});

router.get("/customer-shipment-requests", async (req, res): Promise<void> => {
  if (!req.isAuthenticated() || !req.user) {
    res.status(401).json({ error: "Sign in to review customer requests" });
    return;
  }
  if (req.user.role !== "admin" && !(await userHasPermission(req.user.id, req.user.role, "deliveries", "view"))) {
    res.status(403).json({ error: "Shipment view access is required" });
    return;
  }
  const rows = await db.select({
    request: customerShipmentRequestsTable,
    trackingNumber: deliveriesTable.trackingNumber,
    clientName: clientsTable.name,
  }).from(customerShipmentRequestsTable)
    .innerJoin(deliveriesTable, eq(customerShipmentRequestsTable.deliveryId, deliveriesTable.id))
    .innerJoin(clientsTable, eq(customerShipmentRequestsTable.clientId, clientsTable.id))
    .where(eq(customerShipmentRequestsTable.status, "pending"))
    .orderBy(customerShipmentRequestsTable.createdAt)
    .limit(300);
  res.json(rows.map(({ request, trackingNumber, clientName }) => ({
    id: request.id,
    deliveryId: request.deliveryId,
    trackingNumber,
    clientName,
    type: request.type,
    status: request.status,
    reason: request.reason,
    requestedAddress: request.requestedAddress,
    requestedDate: request.requestedDate,
    lineItemIndices: request.lineItemIndices,
    reviewNote: request.reviewNote,
    createdAt: request.createdAt.toISOString(),
  })));
});

router.post("/customer-shipment-requests/:id/review", async (req, res): Promise<void> => {
  if (!req.isAuthenticated() || !req.user) {
    res.status(401).json({ error: "Sign in to review customer requests" });
    return;
  }
  const id = z.coerce.number().int().positive().safeParse(req.params.id);
  const input = z.object({
    decision: z.enum(["approve", "reject"]),
    note: z.string().trim().min(3).max(500),
  }).safeParse(req.body);
  if (!id.success || !input.success) {
    res.status(400).json({ error: input.success ? "Invalid request id" : input.error.issues[0]?.message ?? "Invalid review" });
    return;
  }
  const result = await db.transaction(async (tx) => {
    const [customerRequest] = await tx.select().from(customerShipmentRequestsTable)
      .where(and(
        eq(customerShipmentRequestsTable.id, id.data),
        eq(customerShipmentRequestsTable.status, "pending"),
      )).for("update").limit(1);
    if (!customerRequest) return { kind: "not-found" as const };
    const isReturn = customerRequest.type === "return";
    if (isReturn && req.user?.role !== "admin") return { kind: "forbidden" as const };
    if (!isReturn && req.user?.role !== "admin"
      && !(await userHasPermission(req.user!.id, req.user!.role, "deliveries", "edit"))) {
      return { kind: "forbidden" as const };
    }
    const [shipment] = await tx.select().from(deliveriesTable)
      .where(eq(deliveriesTable.id, customerRequest.deliveryId)).for("update").limit(1);
    if (!shipment) return { kind: "not-found" as const };
    if (input.data.decision === "approve") {
      if (customerRequest.type === "address_change") {
        if (shipment.status !== "pending" || !customerRequest.requestedAddress) return { kind: "stale" as const };
        await tx.update(deliveriesTable).set({
          destinationAddress: customerRequest.requestedAddress,
          updatedAt: new Date(),
        }).where(eq(deliveriesTable.id, shipment.id));
      } else if (customerRequest.type === "date_change") {
        if (shipment.status !== "pending" || !customerRequest.requestedDate) return { kind: "stale" as const };
        await tx.update(deliveriesTable).set({
          scheduledDate: customerRequest.requestedDate,
          updatedAt: new Date(),
        }).where(eq(deliveriesTable.id, shipment.id));
      } else if (customerRequest.type === "cancellation") {
        if (shipment.status !== "pending" && shipment.status !== "in_transit") return { kind: "stale" as const };
        const [receipt] = await tx.select({ id: receiptsTable.id }).from(receiptsTable)
          .where(or(
            eq(receiptsTable.deliveryId, shipment.id),
            sql`${receiptsTable.deliveryIds} @> ARRAY[${shipment.id}]::integer[]`,
          )).limit(1);
        if (receipt) return { kind: "stale" as const };
        await tx.update(deliveriesTable).set({ status: "cancelled", updatedAt: new Date() })
          .where(eq(deliveriesTable.id, shipment.id));
      } else if (customerRequest.type === "return") {
        if (shipment.status !== "delivered") return { kind: "stale" as const };
        const lines = Array.isArray(shipment.lineItems)
          ? shipment.lineItems as Array<{ itemId: number; itemName: string; quantity: number; unitPrice: number; total?: number }>
          : [];
        const selected = new Set(Array.isArray(customerRequest.lineItemIndices) ? customerRequest.lineItemIndices as number[] : []);
        const existingReturns = await tx.select({ lineItemIndex: shipmentReturnsTable.lineItemIndex })
          .from(shipmentReturnsTable).where(eq(shipmentReturnsTable.deliveryId, shipment.id));
        const alreadyReturned = new Set(existingReturns.map((record) => record.lineItemIndex));
        const toReturn = lines.map((line, lineItemIndex) => ({ line, lineItemIndex }))
          .filter(({ lineItemIndex }) => selected.has(lineItemIndex) && !alreadyReturned.has(lineItemIndex));
        if (!selected.size || toReturn.length !== selected.size) return { kind: "stale" as const };
        await tx.insert(shipmentReturnsTable).values(toReturn.map(({ line, lineItemIndex }) => ({
          deliveryId: shipment.id,
          lineItemIndex,
          itemId: line.itemId,
          itemName: line.itemName,
          quantity: String(line.quantity),
          unitPrice: String(line.unitPrice),
          subtotal: String(line.total ?? line.unitPrice * line.quantity),
          notes: customerRequest.reason,
          conditionStatus: "pending_inspection",
        })));
      }
    }
    await tx.update(customerShipmentRequestsTable).set({
      status: input.data.decision === "approve" ? "approved" : "rejected",
      reviewNote: input.data.note,
      reviewedBy: req.user?.id ?? null,
      updatedAt: new Date(),
    }).where(eq(customerShipmentRequestsTable.id, customerRequest.id));
    await tx.insert(auditEventsTable).values({
      actorUserId: req.user?.id ?? null,
      action: `customer_shipment_request.${input.data.decision}`,
      entityType: "shipment",
      entityId: shipment.id,
      entityLabel: shipment.trackingNumber,
      details: { requestId: customerRequest.id, requestType: customerRequest.type },
    });
    return { kind: "reviewed" as const, customerRequest, shipment };
  });
  if (result.kind === "forbidden") {
    res.status(403).json({ error: "Only administrators may approve return requests" });
    return;
  }
  if (result.kind === "not-found") {
    res.status(404).json({ error: "Pending request or shipment not found" });
    return;
  }
  if (result.kind === "stale") {
    res.status(409).json({ error: "The shipment changed and this request can no longer be applied" });
    return;
  }
  const [account] = await db.select({ email: customerPortalAccountsTable.email })
    .from(customerPortalAccountsTable)
    .where(eq(customerPortalAccountsTable.id, result.customerRequest.accountId)).limit(1);
  if (account) {
    await enqueueCustomerNotification(
      notificationEventKey("customer_request", result.customerRequest.id, input.data.decision),
      {
        to: account.email,
        subject: "Global Express shipment request update",
        text: `Your ${result.customerRequest.type.replaceAll("_", " ")} request for shipment ${result.shipment.trackingNumber} was ${input.data.decision === "approve" ? "approved" : "not approved"}. Staff note: ${input.data.note}`,
      },
    );
  }
  res.json({ message: "Customer request reviewed" });
});

export default router;
