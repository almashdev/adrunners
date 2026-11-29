// This site's brand for emails and the Admin portal (header and tagline as in
// the almash build's BRAND_EMAIL_CONFIG.adrunners; accent is the site's blue).
// Addresses can be changed per environment without a code change (see .env.example).
export const BRAND = {
  name: "AdRunners",
  website: "https://adrunners.ca",
  tagline: "Door hanger campaigns that generate local customers.",
  headerBg: "#0D0D0D",
  headerTextColor: "#FFFFFF",
  accentColor: "#2B92D9",
  ctaTextColor: "#FFFFFF",
  from: process.env.EMAIL_FROM ?? "AdRunners <sales@adrunners.ca>",
  replyTo: process.env.EMAIL_REPLY_TO ?? "sales@adrunners.ca",
  notifyTo: process.env.LEAD_NOTIFY_TO ?? process.env.CONTACT_EMAIL ?? "sales@adrunners.ca",
}

export type Brand = typeof BRAND
