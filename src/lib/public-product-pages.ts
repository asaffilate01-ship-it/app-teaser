/** Public discovery content. Intentionally excludes private match and player data. */
export type ProductPage = {
  path: string;
  label: string;
  title: string;
  heading: string;
  description: string;
  audience: string;
  steps: readonly { title: string; body: string }[];
  readiness: string;
  action: { href: "/app" | "/platform" | "/demo" | "/live"; label: string };
  preview: "score" | "club" | "league" | "review" | "ground";
};

export const productPages = {
  scoring: {
    path: "/cricket-scoring-app",
    label: "Score a match",
    title: "Free cricket scoring app",
    heading: "Score cricket, one ball at a time",
    description:
      "Create a cricket match, record runs, wickets and extras, review the scorecard and export a private backup with CricLume.",
    audience: "Scorers, captains and volunteers",
    steps: [
      {
        title: "Set up your match",
        body: "Choose the teams, batting order and match rules. Start on your phone without creating a club account.",
      },
      {
        title: "Record every delivery",
        body: "Enter runs, wickets and extras, undo the latest ball when necessary and compare the completed over with your scorebook.",
      },
      {
        title: "Keep a record",
        body: "Review the scorecard and download a private match backup. Approved cloud matches can use public score links.",
      },
    ],
    readiness:
      "Local scoring and export are available without a club account. Cloud sync, sharing and multi-device scoring depend on the organisation setup and field acceptance.",
    action: { href: "/app", label: "Start free scoring" },
    preview: "score",
  },
  club: {
    path: "/cricket-club-management",
    label: "Manage a club or team",
    title: "Cricket club and team management",
    heading: "Run your cricket club, not a dozen spreadsheets",
    description:
      "Organise cricket teams, fixtures, availability, member fees, selection, volunteers and facilities in one club workspace.",
    audience: "Club secretaries, captains and treasurers",
    steps: [
      {
        title: "Set up your club",
        body: "Invite authorised people, organise squads and give members the right access. Use the fictional training centre to practise first.",
      },
      {
        title: "Prepare matchday",
        body: "Review player availability, select a team, arrange grounds and officials and share the team sheet with eligible members.",
      },
      {
        title: "Manage the season",
        body: "Review fees, bookings, equipment, volunteer rotas and approved club website content. Keep financial decisions with the authorised officers.",
      },
    ],
    readiness:
      "An enrolled organisation is required for real club data. Paid subscriptions, transfers and provider services require separate verification.",
    action: { href: "/platform", label: "Open club workspace" },
    preview: "club",
  },
  league: {
    path: "/cricket-league-management",
    label: "Run a league or tournament",
    title: "Cricket league and tournament management",
    heading: "From fixture planning to signed-off standings",
    description:
      "Explore cricket competition setup, fixtures, official appointments, results review, tables and tournament workflows.",
    audience: "League secretaries and competition organisers",
    steps: [
      {
        title: "Plan the competition",
        body: "Define the competition and teams, configure cricket rules and use the fixture builder to prepare the schedule.",
      },
      {
        title: "Coordinate the matches",
        body: "Assign match officials, review fixture changes and follow approved live scores from participating clubs.",
      },
      {
        title: "Approve the results",
        body: "Review reported results and sign them off before updating official standings. Live placings are provisional.",
      },
    ],
    readiness:
      "Practice using a fictional league. Third-party data imports and live competition operations require operator authorisation and acceptance.",
    action: { href: "/demo", label: "Explore a practice league" },
    preview: "league",
  },
  academy: {
    path: "/cricket-academy-management",
    label: "Coach players or run an academy",
    title: "Cricket academy and school management",
    heading: "Make player development a repeatable process",
    description:
      "Explore cricket coaching sessions, attendance, player records, training plans and safeguarding workflows for schools and academies.",
    audience: "Coaches, schools, academies and families",
    steps: [
      {
        title: "Organise groups",
        body: "Create practice squads, allocate sessions and maintain appropriate player and guardian access.",
      },
      {
        title: "Coach and review",
        body: "Plan drills, record attendance and review player development evidence against the session objectives.",
      },
      {
        title: "Share responsibly",
        body: "Review consent and permissions before sharing feedback; keep identifiable junior records and video private.",
      },
    ],
    readiness:
      "Coaching previews are available in the training centre. Paid AI and junior-specific video analysis remain subject to separate approval.",
    action: { href: "/demo", label: "Explore a practice academy" },
    preview: "review",
  },
  video: {
    path: "/cricket-video-analysis",
    label: "Review match video",
    title: "Cricket video analysis and coaching",
    heading: "Review the delivery, not just the score",
    description:
      "Explore cricket clip review, delivery-linked evidence, replay, coaching analysis and consent-aware multi-camera workflows.",
    audience: "Coaches, analysts and match directors",
    steps: [
      {
        title: "Prepare the recording",
        body: "Check permissions, match scope and capture setup before collecting footage.",
      },
      {
        title: "Connect clips to deliveries",
        body: "Review available match evidence and use the score revision to identify stale or incomplete material.",
      },
      {
        title: "Review with a coach",
        body: "Use observations and experimental tracking as advisory evidence. A human reviews conclusions; the official score is never changed automatically.",
      },
    ],
    readiness:
      "Private cloud capture, replay archives and paid AI require approved provider setup and field verification. Tracking is advisory, not an officiating or DRS system.",
    action: { href: "/demo", label: "Explore coaching workflows" },
    preview: "review",
  },
  scoreboard: {
    path: "/cricket-scoreboard-overlay",
    label: "Display and follow scores",
    title: "Cricket scoreboard and stream overlays",
    heading: "Bring the cricket score to the ground and the fans",
    description:
      "Explore public cricket score links, big-screen scoreboards and broadcast overlays from approved match score data.",
    audience: "Ground operators, broadcasters and supporters",
    steps: [
      {
        title: "Score the match",
        body: "Record the deliveries in CricLume and check the match state before sharing.",
      },
      {
        title: "Choose a display",
        body: "Use the public score link or supported ground and stream display layouts for eligible configured matches.",
      },
      {
        title: "Protect players",
        body: "Publish only approved data. Public feeds do not expose private rosters or recordings by default.",
      },
    ],
    readiness:
      "Public boards require a configured and authorised cloud match. The live centre may show no matches when none are published.",
    action: { href: "/live", label: "Open live scores" },
    preview: "ground",
  },
  training: {
    path: "/training-centre",
    label: "Try the training centre",
    title: "Cricket scoring and club management training",
    heading: "Practise cricket operations before matchday",
    description:
      "Try a fictional CricLume club, league, school or academy. Practise scoring, coaching, finance and administration without a live account.",
    audience: "New users, volunteers and administrators",
    steps: [
      {
        title: "Choose a practice role",
        body: "Explore a fictional workspace as a scorer, coach, official, administrator, member or supplier.",
      },
      {
        title: "Complete a task",
        body: "Record deliveries, prepare a fixture or try an authorised administrative task in a practice workspace.",
      },
      {
        title: "Start again safely",
        body: "Reset or end practice whenever you like. Use fictional information only; practice never publishes a real score or sends a payment.",
      },
    ],
    readiness:
      "Practice changes are kept in this browser tab. Training is not certification of an enrolled organisation or production service.",
    action: { href: "/demo", label: "Enter free training" },
    preview: "score",
  },
} as const satisfies Record<string, ProductPage>;

export const productPageList: readonly ProductPage[] = Object.values(productPages);

export const publicSiteOrigin = "https://criclume.com";
export const homeTitle = "Free Cricket Scoring App & Club Management | CricLume";
export const homeDescription =
  "Score cricket matches, manage teams and leagues, and explore coaching and video tools with CricLume. Try the free practice scorer.";

export function publicPageHead(page: Pick<ProductPage, "path" | "title" | "description">) {
  const title = page.title + " | CricLume";
  const url = publicSiteOrigin + page.path;
  return {
    meta: [
      { title },
      { name: "description", content: page.description },
      { property: "og:title", content: title },
      { property: "og:description", content: page.description },
      { property: "og:url", content: url },
      { property: "og:type", content: "website" },
    ],
    links: [{ rel: "canonical", href: url }],
  };
}

export const publicSectionLinks = {
  home: "/",
  features: "/features",
  screens: "/screens",
  pricing: "/pricing",
  faq: "/faq",
  login: "/#home-login",
} as const;
