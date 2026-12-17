import { createFileRoute } from "@tanstack/react-router";
import { PublicPageShell, ProductPageLinks } from "@/components/promo/PublicProductPage";
import { publicPageHead } from "@/lib/public-product-pages";
import phone from "@/assets/shot-phone-scoring.webp";
import match from "@/assets/shot-match-centre.webp";
import club from "@/assets/shot-club-dashboard.webp";
import ground from "@/assets/shot-ground-score.webp";

const page = {
  path: "/screens",
  title: "Cricket scoring and dashboard screens",
  description:
    "Explore sample cricket scoreboards and interactive scoring, club and league workspaces on phones, tablets, desktop and ground displays.",
};

const screens = [
  {
    title: "Phones · scoring",
    image: phone,
    width: 768,
    height: 1408,
    body: "Record deliveries, review the score and use the installed web app. Test offline behaviour in practice before a real match.",
    href: "/app",
    label: "Open scorer",
  },
  {
    title: "Tablets · match centre",
    image: match,
    width: 1600,
    height: 1000,
    body: "Review the innings and select match tasks in a larger responsive workspace.",
    href: "/demo",
    label: "Practise a match",
  },
  {
    title: "Desktop · club and league",
    image: club,
    width: 1600,
    height: 1000,
    body: "Manage teams, fixtures, members and competition operations from the organisation workspace.",
    href: "/cricket-club-management",
    label: "Explore club management",
  },
  {
    title: "Ground displays · scoreboard",
    image: ground,
    width: 1600,
    height: 900,
    body: "Preview score display options and the broadcast workflow. Live access requires an authorised match and publish settings.",
    href: "/cricket-scoreboard-overlay",
    label: "Explore scoreboards",
  },
] as const;

export const Route = createFileRoute("/screens")({
  head: () => publicPageHead(page),
  component: ScreensPage,
});

function ScreensPage() {
  return (
    <PublicPageShell>
      <section className="space-y-4">
        <h1 className="font-display text-4xl font-bold">
          Explore CricLume on your matchday screen
        </h1>
        <p className="max-w-2xl text-muted-foreground">{page.description}</p>
        <a href="/demo" className="action-primary min-h-11">
          Open interactive training
        </a>
      </section>
      <div className="grid gap-5 md:grid-cols-2">
        {screens.map((screen) => (
          <article
            key={screen.title}
            className="surface-card flex flex-col gap-4 overflow-hidden p-5"
          >
            <h2 className="font-display text-2xl font-bold">{screen.title}</h2>
            <figure className="flex flex-col items-center gap-2 rounded-lg border border-border bg-card p-2">
              <img
                src={screen.image}
                width={screen.width}
                height={screen.height}
                alt={screen.title + " sample product interface"}
                className="h-64 w-full object-contain"
                loading="lazy"
              />
              <figcaption className="text-xs text-muted-foreground">
                Sample product preview
              </figcaption>
            </figure>
            <p className="text-sm text-muted-foreground">{screen.body}</p>
            <a className="action-secondary mt-auto min-h-11" href={screen.href}>
              {screen.label}
            </a>
          </article>
        ))}
      </div>
      <p className="surface-card p-4 text-sm text-muted-foreground">
        The browser and installable PWA share the same application. Signed iOS and Android store
        builds require separate device and release verification.
      </p>
      <ProductPageLinks />
    </PublicPageShell>
  );
}
