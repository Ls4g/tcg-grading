// Who runs the site and how to reach them, shown on the legal pages and in the
// footer. Set NEXT_PUBLIC_OPERATOR_NAME and NEXT_PUBLIC_CONTACT_EMAIL in Vercel;
// until then the pages show a visible placeholder.

export const LEGAL_UPDATED = "24 December 2026";
export const OPERATOR_NAME = process.env.NEXT_PUBLIC_OPERATOR_NAME?.trim() || "[operator name]";
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || "[contact email]";
export const SITE_NAME = "Slabrador";
/** Printed on share images. Change to slabrador.app once that domain is live. */
export const SITE_HOST = "slabornot.app";
