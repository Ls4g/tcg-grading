import LegalPage from "@/components/legal/LegalPage";
import { CONTACT_EMAIL, OPERATOR_NAME, SITE_NAME } from "@/lib/legal";

export const metadata = { title: `Privacy policy · ${SITE_NAME}` };

export default function PrivacyPage() {
  const email = CONTACT_EMAIL.includes("@") ? <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> : CONTACT_EMAIL;
  return (
    <LegalPage title="Privacy policy">
      <p>
        This policy explains what personal data {SITE_NAME} collects, why, and your rights. {OPERATOR_NAME} is the data controller
        under UK data protection law (UK GDPR and the Data Protection Act 2018). Contact: {email}.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li><strong>Account details:</strong> your email address, and your name or profile picture if you add them. Passwords are handled by our sign-in provider (Clerk); we never see them.</li>
        <li><strong>Beta access:</strong> which beta code your account used, and when.</li>
        <li><strong>Your checks:</strong> the cards you price (card, version, market, time and the sold prices found), saved to your account so you can look back at them. You can delete them any time with &ldquo;Clear all&rdquo; under Your checks (take the star off any favourites first, as those are kept), or ask us to.</li>
        <li><strong>Usage counts:</strong> how many new lookups were made each day across the site and, for accounts with a limited number of checks, any plan or pack you have and which cards used a check and when, so the limits work.</li>
        <li><strong>Technical data:</strong> our hosting provider keeps short-term server logs (such as IP address, browser type and time of request) for security and fixing errors.</li>
      </ul>
      <p>
        Apart from &ldquo;Your checks&rdquo;, which only you can see, we don&apos;t link the cards you search to your account. Card lookups are also
        saved for everyone (without your details) so repeat lookups are faster and cheaper. Your settings in the app, such as costs, odds and market, are saved only in your own browser.
      </p>

      <h2>Why we use it</h2>
      <ul>
        <li>To provide your account and the app (to perform our agreement with you).</li>
        <li>To keep the app secure, stop abuse and apply fair-use limits (our legitimate interests).</li>
        <li>To reply when you contact us.</li>
      </ul>
      <p>We don&apos;t sell your data, show ads or use advertising or analytics trackers.</p>

      <h2>Cookies</h2>
      <p>
        We only use cookies that are needed to keep you signed in (set by Clerk). They are strictly necessary, so they don&apos;t
        need consent. There are no advertising or tracking cookies.
      </p>

      <h2>Who we share it with</h2>
      <ul>
        <li><strong>Clerk</strong> (sign-in and accounts) and <strong>Vercel</strong> (hosting and storage) process data for us under data processing agreements.</li>
        <li>
          To look up prices, we send card names and numbers, never your personal data, to CompSniper (eBay sold listings),
          CompsAPI (PSA population), TCGdex and OPTCG API (card details) and Frankfurter (exchange rates).
        </li>
        <li>Card and listing pictures load straight from those databases and from eBay, so those sites can see your IP address, as with any website.</li>
      </ul>
      <p>
        Clerk and Vercel may store data in the United States. Where they do, the transfer is protected by the UK&apos;s approved safeguards
        (such as the UK International Data Transfer Addendum or the UK-US data bridge).
      </p>

      <h2>How long we keep it</h2>
      <ul>
        <li>Account details, beta access, usage counts and your checks: while your account exists. They are deleted when you delete your account or ask us to.</li>
        <li>Server logs: kept by Vercel for a short period, usually days to weeks.</li>
      </ul>

      <h2>Your rights</h2>
      <p>
        You can ask to see, correct, delete or move your data, or object to how we use it. Email {email} and we&apos;ll reply within one
        month. You can delete your account yourself from the account menu. If you&apos;re unhappy with how we handle your data, you can
        complain to the Information Commissioner&apos;s Office (ico.org.uk).
      </p>

      <h2>Children</h2>
      <p>The app isn&apos;t for children under 13. If you think a child under 13 has an account, contact us and we&apos;ll delete it.</p>

      <h2>Changes</h2>
      <p>We&apos;ll update this policy if what we collect or how we use it changes. The date at the top shows the latest version.</p>
    </LegalPage>
  );
}
