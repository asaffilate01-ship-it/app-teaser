import { ArrowRight, Check, ChevronLeft } from "lucide-react";
import { BrandLogo } from "@/components/theme/BrandLogo";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { productPageList, type ProductPage } from "@/lib/public-product-pages";
import shotScore from "@/assets/shot-match-centre.webp";
import shotClub from "@/assets/shot-club-dashboard.webp";
import shotLeague from "@/assets/shot-league-stats.jpg";
import shotReview from "@/assets/shot-review.jpg";
import shotGround from "@/assets/shot-ground-score.webp";

const screenshots = {
  score: { src: shotScore, alt: "Sample cricket match centre", width: 1600, height: 1000 },
  club: { src: shotClub, alt: "Sample club dashboard", width: 1600, height: 1000 },
  league: { src: shotLeague, alt: "Sample league statistics", width: 1600, height: 1008 },
  review: { src: shotReview, alt: "Sample video review screen", width: 1600, height: 1008 },
  ground: { src: shotGround, alt: "Sample ground scoreboard", width: 1600, height: 900 },
};

export function ProductPageLinks({ current }: { current?: string }) {
  return (
    <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {productPageList
        .filter((page) => page.path !== current)
        .map((page) => (
          <li key={page.path}>
            <a
              href={page.path}
              className="surface-card flex min-h-14 items-center justify-between gap-3 rounded-xl p-4 text-sm font-semibold hover:border-primary focus-visible:outline-2 focus-visible:outline-primary"
            >
              {page.label}
              <ArrowRight className="size-4 shrink-0 text-gold" aria-hidden="true" />
            </a>
          </li>
        ))}
    </ul>
  );
}

export function PublicPageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-8">
          <a href="/" aria-label="CricLume home">
            <BrandLogo />
          </a>
          <nav
            aria-label="Public navigation"
            className="flex flex-wrap items-center gap-3 text-sm font-semibold"
          >
            <a href="/features" className="inline-flex min-h-11 items-center">
              Features
            </a>
            <a href="/pricing" className="inline-flex min-h-11 items-center">
              Pricing
            </a>
            <a href="/training-centre" className="inline-flex min-h-11 items-center">
              Training
            </a>
            <ThemeToggle />
          </nav>
        </div>
      </header>
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-6xl space-y-12 px-4 py-8 sm:px-8 md:py-14"
      >
        {children}
      </main>
      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-5 px-4 py-6 text-sm sm:px-8">
          <a href="/" className="inline-flex min-h-11 items-center gap-1">
            <ChevronLeft className="size-4" aria-hidden="true" />
            CricLume home
          </a>
          <a href="/privacy">Privacy</a>
          <a href="/terms">Terms</a>
          <a href="/faq">FAQs</a>
        </div>
      </footer>
    </div>
  );
}

export function PublicProductPage({ page }: { page: ProductPage }) {
  const image = screenshots[page.preview];
  return (
    <PublicPageShell>
      <section className="grid items-center gap-8 lg:grid-cols-2">
        <div className="min-w-0 space-y-5">
          <p className="panel-kicker">{page.audience}</p>
          <h1 className="font-display text-4xl font-bold leading-tight tracking-tight md:text-5xl">
            {page.heading}
          </h1>
          <p className="max-w-xl text-base leading-relaxed text-muted-foreground">
            {page.description}
          </p>
          <div className="flex flex-wrap gap-3">
            <a href={page.action.href} className="action-primary min-h-12">
              {page.action.label}
              <ArrowRight className="size-4" aria-hidden="true" />
            </a>
            {page.action.href !== "/demo" && (
              <a href="/demo" className="action-secondary min-h-12">
                Practise with fictional data
              </a>
            )}
          </div>
        </div>
        <figure className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card">
          <img {...image} decoding="async" className="h-auto w-full" />
          <figcaption className="border-t border-border p-3 text-xs text-muted-foreground">
            Sample match · CricLume product preview
          </figcaption>
        </figure>
      </section>
      <section aria-labelledby="workflow-heading" className="space-y-4">
        <h2 id="workflow-heading" className="font-display text-2xl font-bold">
          How it works
        </h2>
        <ol className="grid gap-4 md:grid-cols-3">
          {page.steps.map((step) => (
            <li key={step.title} className="surface-card space-y-2 p-5">
              <Check className="size-5 text-gold" aria-hidden="true" />
              <h3 className="font-semibold">{step.title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{step.body}</p>
            </li>
          ))}
        </ol>
        <p className="rounded-xl border border-border bg-card p-4 text-sm leading-relaxed text-muted-foreground">
          {page.readiness}
        </p>
      </section>
      <section aria-labelledby="other-solutions" className="space-y-4">
        <h2 id="other-solutions" className="font-display text-2xl font-bold">
          Explore CricLume
        </h2>
        <ProductPageLinks current={page.path} />
      </section>
    </PublicPageShell>
  );
}
