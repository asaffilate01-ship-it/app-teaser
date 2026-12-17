import { createFileRoute } from "@tanstack/react-router";
import { ProductPageLinks, PublicPageShell } from "@/components/promo/PublicProductPage";
import { publicPageHead } from "@/lib/public-product-pages";

export const Route = createFileRoute("/faq")({
  head: () =>
    publicPageHead({
      path: "/faq",
      title: "Cricket scoring and club platform FAQs",
      description:
        "Learn about free scoring, offline preparation, practice sessions, team plans, published scores and video consent.",
    }),
  component: FAQPage,
});

const questions = [
  [
    "Can I score without registering?",
    "Yes. Start a local match in the free scorer. To collaborate in an enrolled club or publish cloud scores, use an authorised account.",
  ],
  [
    "What should I do before an offline match?",
    "Open the scoring app and prepare the match while connected, confirm storage is working and download a private backup if appropriate. Verify any queued changes before leaving the device.",
  ],
  [
    "Can I practise without real players?",
    "Yes. The public training centre uses fictional organisations and keeps practice changes in your browser tab.",
  ],
  [
    "How are clubs charged?",
    "The Club price is per team in your selected market. League and video prices vary. Public paid enquiries are currently paused; no purchase is made by viewing pricing.",
  ],
  [
    "Are all matches public?",
    "No. Local matches are private to the device; cloud score publication is controlled by authorised organisations. Public feeds are limited to approved information.",
  ],
  [
    "Does AI make official match decisions?",
    "No. Coaching and analysis are advisory. Official scores and decisions remain under the authority of the match officials and authorised scorers. Paid AI and private cloud video require separate setup and acceptance.",
  ],
];

function FAQPage() {
  return (
    <PublicPageShell>
      <section className="max-w-3xl space-y-4">
        <h1 className="font-display text-4xl font-bold">Frequently asked questions</h1>
        {questions.map(([question, answer]) => (
          <details key={question} className="surface-card rounded-xl p-4">
            <summary className="min-h-10 cursor-pointer font-semibold">{question}</summary>
            <p className="mt-2 leading-relaxed text-muted-foreground">{answer}</p>
          </details>
        ))}
        <a href="/?section=faq" className="action-secondary min-h-11">
          Search the full help centre
        </a>
      </section>
      <ProductPageLinks />
    </PublicPageShell>
  );
}
