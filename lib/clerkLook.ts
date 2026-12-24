// Clerk's sign-in and sign-up boxes, dressed like the rest of the app. The
// colours are our own CSS variables, so they follow dark mode too.
export const CLERK_VARIABLES = {
  colorPrimary: "var(--action)",
  colorPrimaryForeground: "#ffffff",
  colorBackground: "var(--surface)",
  colorForeground: "var(--fg)",
  colorMutedForeground: "var(--muted)",
  colorNeutral: "var(--fg)",
  colorInput: "var(--surface)",
  colorInputForeground: "var(--fg)",
  borderRadius: "14px",
  fontFamily: "var(--font-body)",
};

const CONTINUE = "to continue to Slabrador";

// Written out because Clerk otherwise fills in the app name from its dashboard,
// which was set up under the old name.
export const CLERK_TEXT = {
  signIn: {
    start: { title: "Sign in", titleCombined: "Sign in", subtitle: "Welcome back to Slabrador", subtitleCombined: "Welcome back to Slabrador" },
    emailCode: { subtitle: CONTINUE },
    emailCodeMfa: { subtitle: CONTINUE },
    emailLink: { subtitle: CONTINUE },
  },
  signUp: { start: { title: "Create your account", subtitle: "It's free while Slabrador is in beta" } },
};

export const CLERK_BOX = {
  elements: {
    rootBox: { width: "100%" },
    cardBox: { width: "100%", backgroundColor: "var(--surface)", maxWidth: "100%", border: "2px solid var(--ink)", borderRadius: "24px", boxShadow: "5px 5px 0 var(--ink)" },
    // The dog is on top of the box already, so no second logo inside it.
    logoBox: { display: "none" },
    card: { boxShadow: "none", border: "none" },
    headerTitle: { fontFamily: "var(--font-display)", fontWeight: 800, fontSize: "1.375rem" },
    footerActionLink: { color: "var(--fg)", fontWeight: 800, textDecoration: "underline" },
    formButtonPrimary: { border: "2px solid var(--ink) !important", borderRadius: "999px", boxShadow: "3px 3px 0 var(--ink) !important", fontWeight: 800, fontSize: "1rem", padding: "0.625rem 1.25rem" },
  },
};
