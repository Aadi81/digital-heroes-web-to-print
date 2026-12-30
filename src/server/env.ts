import "server-only";

/** All configuration in one place. Missing required values fail with a message that names the variable. */
function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing environment variable ${name}. See .env.example.`);
  return value;
}

export const env = {
  get supabaseUrl() { return required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL); },
  get supabasePublishableKey() { return required("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY); },
  get supabaseSecretKey() { return required("SUPABASE_SECRET_KEY", process.env.SUPABASE_SECRET_KEY); },
  stripeSecretKey: process.env.STRIPE_SECRET_KEY ?? "",
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? "",
  /** The test payment page only exists when this is "true" AND no Stripe key is set. */
  get testPayments() { return process.env.ENABLE_TEST_PAYMENTS === "true" && !process.env.STRIPE_SECRET_KEY; },
  setupToken: process.env.SETUP_TOKEN ?? "",
  resendApiKey: process.env.RESEND_API_KEY ?? "",
  smtpUrl: process.env.SMTP_URL ?? "",
  emailFrom: process.env.EMAIL_FROM ?? "Sixfold Print Works <onboarding@resend.dev>",
  get siteUrl() {
    const host = process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
    return (host || "http://localhost:3000").replace(/\/$/, "");
  },
};
