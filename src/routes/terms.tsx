import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/legal-page";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of service — InvoiceIQ" },
      { name: "description", content: "The terms for using InvoiceIQ." },
      { property: "og:title", content: "Terms of service — InvoiceIQ" },
      { property: "og:description", content: "The terms for using InvoiceIQ." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Terms,
});

function Terms() {
  return (
    <LegalPage title="Terms of service" updated="15 December 2026">
      <p>InvoiceIQ is a student project provided for demonstration and learning. By using it you agree to these terms.</p>
      <section>
        <h2>What InvoiceIQ does</h2>
        <p>InvoiceIQ organises your bills and bank records and prepares a pack for your tax filer. It does not file tax returns and does not give tax, legal or financial advice. Always check figures with a qualified tax filer.</p>
      </section>
      <section>
        <h2>Your responsibilities</h2>
        <ul>
          <li>Only upload documents you are allowed to share.</li>
          <li>Check what the AI reads; it can make mistakes, which is why Review exists.</li>
          <li>Keep your login safe.</li>
        </ul>
      </section>
      <section>
        <h2>The service</h2>
        <p>The service is provided as is, without guarantees of availability or accuracy, and may change or stop at any time. Paid plans shown in the app are for demonstration.</p>
      </section>
      <section>
        <h2>Ending your account</h2>
        <p>You can delete your data or your account at any time in Settings › Delete account.</p>
      </section>
    </LegalPage>
  );
}
