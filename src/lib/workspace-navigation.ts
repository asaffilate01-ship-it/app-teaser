export type NavigationGroup<T extends string> = {
  label: string;
  sections: readonly T[];
};

/** Partition supplied destinations, never invent or remove a destination. */
export function groupWorkspaceNavigation<T extends string, Item extends readonly [T, ...unknown[]]>(
  items: readonly Item[],
  groups: readonly NavigationGroup<T>[],
  mobilePrimary?: readonly T[],
) {
  const unique = new Map<T, Item>();
  for (const item of items) if (!unique.has(item[0])) unique.set(item[0], item);
  const primary: Item[] = [];
  const remaining = new Map(unique);
  for (const key of mobilePrimary ?? [...unique.keys()].slice(0, 4)) {
    const item = remaining.get(key);
    if (!item || primary.length >= 4) continue;
    primary.push(item);
    remaining.delete(key);
  }
  const secondary: { label: string; items: Item[] }[] = [];
  for (const group of groups) {
    const entries: Item[] = [];
    for (const key of group.sections) {
      const item = remaining.get(key);
      if (!item) continue;
      entries.push(item);
      remaining.delete(key);
    }
    if (entries.length) secondary.push({ label: group.label, items: entries });
  }
  if (remaining.size) secondary.push({ label: "Other sections", items: [...remaining.values()] });
  return { primary, secondary };
}

/** Common cricket vocabulary, used only to search destinations already supplied by the workspace. */
const sectionAliases: Record<string, readonly string[]> = {
  overview: ["dashboard", "match day", "home"],
  office: ["membership", "fees", "availability", "equipment", "selection", "guardians"],
  training: ["practice", "attendance", "sessions", "drills"],
  messages: ["chat", "communication", "announcements"],
  leaguedesk: ["officials", "umpires", "administration"],
  board: ["recruitment", "opportunities", "looking for"],
  competitions: ["tournament", "fixtures", "standings", "schedule"],
  league: ["results", "tables", "fixtures", "matches"],
  website: ["club site", "news", "publication"],
  capture: ["camera", "broadcast", "streaming", "recording"],
  players: ["squad", "roster", "player profiles"],
  academy: ["coaching", "development", "athletes"],
  safety: ["safeguarding", "consent", "privacy"],
  analysis: ["statistics", "video review", "performance", "analytics"],
  intelligence: ["AI", "agent", "Omniqora", "insights"],
  operations: ["billing", "integrations", "configuration", "settings"],
  myday: ["personal schedule", "action list", "my matches", "guardian"],
  planning: ["availability", "responses", "fixtures", "squad planning"],
  events: ["calendar", "training", "matches", "availability reply"],
  selection: ["lineup", "team sheet", "captain", "batting order"],
  fees: ["payments", "subscriptions", "dues"],
  bookings: ["grounds", "nets", "facilities"],
  travel: ["carpool", "lifts", "transport"],
  store: ["equipment", "loans", "kit"],
  tickets: ["admission", "gate"],
  volunteers: ["duties", "rota"],
  umpires: ["officials", "umpire payments"],
  reminders: ["notifications", "follow up"],
  people: ["membership", "join requests"],
  ads: ["sponsors", "advertising", "earnings"],
  access: ["guardian", "family", "permissions"],
  activity: ["audit", "history"],
};

export function workspaceSearchKeywords(id: string, label: string, group: string): string[] {
  const aliases = Object.hasOwn(sectionAliases, id) ? sectionAliases[id] : [];
  return [label, group, ...(aliases ?? [])];
}
