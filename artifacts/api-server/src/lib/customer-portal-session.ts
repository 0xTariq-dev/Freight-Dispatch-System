export const CUSTOMER_PORTAL_COOKIE = "global_express_customer_session";

export function getCustomerPortalCookieOptions(
  expiresAt: Date,
  env: NodeJS.ProcessEnv = process.env,
) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: env.NODE_ENV === "production",
    path: "/api/customer-portal",
    expires: expiresAt,
  };
}
