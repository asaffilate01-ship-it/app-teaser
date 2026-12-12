type BoardIdentity = {
  id: string;
  organisation_id: string | null;
  created_by: string;
  kind: string;
  status: string;
};

type BoardDraft = {
  kind: string;
  title: string;
  detail: string;
  country: string;
  region: string;
  town: string;
  date: string;
  format: string;
  contact: string;
};

/** Personal posting stays paused pending a trusted adult-eligibility policy. */
export function boardDraftInput(
  form: BoardDraft,
  organisationId: string,
  organisationName: string,
  userId: string,
  manager: boolean,
  id: string,
) {
  const title = form.title.trim();
  const name = organisationName.trim();
  const country = form.country.trim().toUpperCase();
  if (
    !manager ||
    !organisationId ||
    !userId ||
    !id ||
    !["players_wanted", "match_wanted"].includes(form.kind) ||
    title.length < 3 ||
    title.length > 120 ||
    !name ||
    name.length > 120 ||
    (country && !/^[A-Z]{2}$/.test(country)) ||
    form.detail.length > 1000 ||
    form.region.length > 80 ||
    form.town.length > 80 ||
    form.format.length > 40 ||
    form.contact.length > 200
  )
    return null;
  if (form.date) {
    const timestamp = Date.parse(form.date);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(form.date) ||
      !Number.isFinite(timestamp) ||
      new Date(timestamp).toISOString().slice(0, 10) !== form.date
    )
      return null;
  }
  return {
    id,
    organisation_id: organisationId,
    created_by: userId,
    kind: form.kind,
    status: "open",
    title,
    poster_name: name,
    detail: form.detail.trim() || null,
    country_code: country || null,
    region: form.region.trim() || null,
    town: form.town.trim() || null,
    play_date: form.date || null,
    format: form.format.trim() || null,
    contact: form.contact.trim() || null,
  };
}

export function boardCanClose(
  row: BoardIdentity,
  organisationId: string,
  userId: string,
  manager: boolean,
): boolean {
  return Boolean(
    row.id &&
    userId &&
    row.status === "open" &&
    (row.created_by === userId || (manager && row.organisation_id === organisationId)),
  );
}

export function boardReceiptMatches(
  receipt: BoardIdentity | null,
  expected: BoardIdentity,
  status: "open" | "closed",
): boolean {
  return Boolean(
    receipt &&
    receipt.id === expected.id &&
    receipt.organisation_id === expected.organisation_id &&
    receipt.created_by === expected.created_by &&
    receipt.kind === expected.kind &&
    receipt.status === status,
  );
}

type BoardDraftReceipt = Omit<NonNullable<ReturnType<typeof boardDraftInput>>, "organisation_id"> &
  BoardIdentity;

/** A recovered create must match the entire original submitted draft, not just its ID. */
export function boardDraftReceiptMatches(
  receipt: BoardDraftReceipt | null,
  expected: NonNullable<ReturnType<typeof boardDraftInput>>,
): boolean {
  if (!receipt || !boardReceiptMatches(receipt, expected, "open")) return false;
  const fields = [
    "title",
    "poster_name",
    "detail",
    "country_code",
    "region",
    "town",
    "play_date",
    "format",
    "contact",
  ] as const;
  return fields.every((field) => receipt[field] === expected[field]);
}
