import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/legal-page";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy policy — InvoiceIQ" },
      { name: "description", content: "How InvoiceIQ handles your data." },
      { property: "og:title", content: "Privacy policy — InvoiceIQ" },
      { property: "og:description", content: "How InvoiceIQ handles your data." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Privacy,
});

function Privacy() {
  return (
    <LegalPage title="Privacy policy" updated="15 December 2026">
      <p>InvoiceIQ is a student project built for a university course. It turns bills, receipts and bank emails into records you can share with your tax filer. This page explains what we collect and what we do with it.</p>
      <section>
        <h2>What we collect</h2>
        <ul>
          <li>Your email address and login (or your name and email from Google if you choose "Continue with Google").</li>
          <li>The bills, receipts and bank statements you upload or forward, and the details we read from them (shop, date, amounts, categories).</li>
          <li>Settings you enter, such as your business name, cash balance, goals and team invites.</li>
          <li>Messages you send us through the Help page.</li>
        </ul>
      </section>
      <section>
        <h2>How we use it</h2>
        <ul>
          <li>To read your documents with an AI model and save the results to your records.</li>
          <li>To show your dashboard, reminders, insights and tax pack, and to email them when you ask.</li>
          <li>To answer your help messages.</li>
        </ul>
        <p>We do not sell your data or use it for advertising.</p>
      </section>
      <section>
        <h2>Where it is stored</h2>
        <p>Your data is stored in our database and file storage (Supabase). Documents are processed by an AI model through our automation service. Only you and the people you invite to your team can see your records; the project admin can see account-level information to keep the service running.</p>
      </section>
      <section>
        <h2>Your choices</h2>
        <ul>
          <li>You can edit or reject any record in the app.</li>
          <li>You can delete all your data, or your data and your account, at any time in Settings › Delete account.</li>
          <li>Questions? Use the Help button inside the app.</li>
        </ul>
      </section>
    </LegalPage>
  );
}
