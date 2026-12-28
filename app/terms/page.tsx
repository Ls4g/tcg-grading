import Link from "next/link";
import LegalPage from "@/components/legal/LegalPage";
import { CONTACT_EMAIL, OPERATOR_NAME, SITE_NAME } from "@/lib/legal";

export const metadata = { title: `Terms of use · ${SITE_NAME}` };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of use">
      <p>
        These terms cover your use of {SITE_NAME} (&ldquo;the app&rdquo;), run by {OPERATOR_NAME} in the United Kingdom
        (&ldquo;we&rdquo;, &ldquo;us&rdquo;). By creating an account or using the app you agree to them. If you don&apos;t agree, don&apos;t use the app.
      </p>

      <h2>1. What the app does</h2>
      <p>
        The app looks up past sold prices of trading cards on eBay and estimates whether grading a card with PSA, CGC or Beckett (BGS)
        is likely to make more money than selling it ungraded.
      </p>

      <h2>2. Not financial advice</h2>
      <ul>
        <li>Everything the app shows is an estimate based on past sales. It is not financial, investment or professional advice.</li>
        <li>Past prices don&apos;t guarantee future prices. Grades are never guaranteed: only the grading company decides a grade.</li>
        <li>Sales data comes from third parties and can be incomplete, wrong or out of date. Fees, wait times and exchange rates change.</li>
        <li>You decide what to do with your cards, and you are responsible for that decision. Check the sales shown before you act.</li>
      </ul>

      <h2>3. Beta</h2>
      <p>
        The app is in beta and is free during the beta. Accounts without a beta code may need one to use the app, or may get a limited number of
        free checks each week, which don&apos;t carry over. Features, limits and prices may change, and we may pause or end the
        beta at any time. We&apos;ll tell you before we start charging, and you won&apos;t be charged without agreeing to it first.
      </p>

      <h2>4. Your account</h2>
      <ul>
        <li>You must be at least 13 years old to create an account.</li>
        <li>One account per person. Don&apos;t open extra accounts to get more free checks. Keep your password safe; you&apos;re responsible for what happens on your account.</li>
        <li>Beta codes are personal and work on one account. Don&apos;t share or sell them.</li>
        <li>You can delete your account at any time from the account menu, or by emailing us.</li>
      </ul>

      <h2>5. Fair use</h2>
      <p>New lookups have daily limits, for the whole site and for some accounts. You must not:</p>
      <ul>
        <li>use bots, scripts or scraping to access the app, or try to get around the limits;</li>
        <li>copy, resell or republish the app&apos;s data in bulk;</li>
        <li>try to break, overload or gain unauthorised access to the app or its services;</li>
        <li>use the app for anything unlawful.</li>
      </ul>
      <p>We may suspend or close an account, or switch off its beta code, if these terms are broken.</p>

      <h2>6. Other people&apos;s content and trademarks</h2>
      <ul>
        <li>
          Pokémon, One Piece, PSA, CGC, Beckett, BGS and eBay are trademarks of their owners. The app is not affiliated with,
          endorsed or sponsored by The Pokémon Company, Nintendo, Bandai, PSA, CGC, Beckett or eBay.
        </li>
        <li>Card pictures come from public card databases and are shown only so you can identify your card. They belong to their owners.</li>
        <li>Links to eBay listings and other sites are provided for checking. We don&apos;t control those sites and aren&apos;t responsible for them.</li>
      </ul>

      <h2>7. Our liability</h2>
      <ul>
        <li>The app is provided &ldquo;as is&rdquo;. We try to keep it accurate and available but can&apos;t promise it will be error-free or always online.</li>
        <li>
          As far as the law allows, we aren&apos;t liable for any loss from decisions you make using the app, including grading fees,
          lower-than-expected grades, sale prices or lost profit.
        </li>
        <li>
          Nothing in these terms limits liability for death or personal injury caused by negligence, for fraud, or for anything else
          that can&apos;t be limited by law. Your statutory rights as a consumer are not affected.
        </li>
      </ul>

      <h2>8. Changes</h2>
      <p>
        We may update these terms. If a change is important, we&apos;ll tell you in the app or by email. The date at the top shows the
        latest version. Continuing to use the app after a change means you accept it.
      </p>

      <h2>9. Law</h2>
      <p>These terms are governed by the law of England and Wales. If you live elsewhere in the UK, you can also use your local courts.</p>

      <h2>10. Contact</h2>
      <p>
        Questions or problems: {CONTACT_EMAIL.includes("@") ? <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> : CONTACT_EMAIL}.
        How we handle your data is in the <Link href="/privacy">privacy policy</Link>.
      </p>
    </LegalPage>
  );
}
