import { useState } from "react";
import { can, platformRoles, roleLabels } from "@/lib/platform";
import { officeAccess, officeAreas, type AccessLevel } from "@/lib/club-office";
import { createGuardianLink, removeGuardianLink } from "@/lib/guardian-links-cloud";
import { guardianLinkIssue } from "@/lib/guardian-links";
import { Empty, OfficeCard, Pill, nameOfMember, nameOfPlayer, type OfficeProps } from "./ui";

const levelText: Record<AccessLevel, string> = {
  manage: "Runs it",
  request: "Can request",
  own: "Own / family only",
};
const levelTone: Record<AccessLevel, "good" | "warn" | undefined> = {
  manage: "good",
  request: "warn",
  own: undefined,
};

export function AccessPanel(props: OfficeProps & { writesDisabled: boolean }) {
  const { role } = props;
  const mine = officeAccess(role);
  return (
    <div className="space-y-4">
      <OfficeCard
        title="Your access"
        description={`You're signed in as ${roleLabels[role]}. Every rule below is enforced by the club's database, not just hidden on screen.`}
      >
        <div className="flex flex-wrap gap-1.5">
          {officeAreas.map(([area, label]) => (
            <Pill key={area} tone={levelTone[mine[area]]}>
              {label}: {levelText[mine[area]]}
            </Pill>
          ))}
        </div>
      </OfficeCard>
      <OfficeCard
        title="Who can do what"
        description="Change someone's role from Operations → Members. Admins can only manage roles below their own, and nobody can change their own role."
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead>
              <tr>
                <th className="office-label py-2 pr-3">Role</th>
                {officeAreas.map(([area, label]) => (
                  <th key={area} className="office-label py-2 pr-3">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {platformRoles.map((item) => {
                const access = officeAccess(item);
                return (
                  <tr key={item} className="border-t border-border">
                    <td className="py-2 pr-3 font-bold">{roleLabels[item]}</td>
                    {officeAreas.map(([area]) => (
                      <td key={area} className="py-2 pr-3">
                        <Pill tone={levelTone[access[area]]}>{levelText[access[area]]}</Pill>
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="office-meta mt-3">
          Junior lifts also need a driver approved by an owner or safeguarding officer, plus a
          parent's yes. Team sheets stay hidden until published. Other clubs never see who booked
          your ground.
        </p>
      </OfficeCard>
      {can(role, "guardians.manage") && <Family {...props} />}
    </div>
  );
}

function Family({
  data,
  club,
  organisationId,
  act,
  writesDisabled,
}: OfficeProps & { writesDisabled: boolean }) {
  const [playerId, setPlayerId] = useState("");
  const [userId, setUserId] = useState("");
  const [relationship, setRelationship] = useState("parent");
  const [search, setSearch] = useState("");
  const players = [...club.players].sort(
    (a, b) => Number(b.isJunior) - Number(a.isJunior) || a.name.localeCompare(b.name),
  );
  const scope = { userId: data.userId, organisationId };
  const members = club.members.filter((member) => member.status === "active");
  const links = data.guardians.filter((link) => link.organisation_id === organisationId);
  const issue = guardianLinkIssue({
    playerId: players.some((player) => player.id === playerId) ? playerId : "",
    memberId: userId,
    memberStatus: members.find((member) => member.userId === userId)?.status,
    relationship,
    existing: links.some((link) => link.player_id === playerId && link.user_id === userId),
  });
  const query = search.trim().toLowerCase();
  const visible = links.filter((link) =>
    [
      nameOfMember(club, link.user_id),
      nameOfPlayer(club, link.player_id),
      link.relationship,
    ]
      .join(" ")
      .toLowerCase()
      .includes(query),
  );
  return (
    <OfficeCard
      title="Parents and guardians"
      description="Link a parent's login to their child so they can answer availability, see fees and book lifts. Invite the parent as a Member / parent first and wait for their membership to become active. Verify their relationship independently before granting access."
    >
      <form
        className="mb-3 grid gap-2 sm:grid-cols-[1.2fr_1.2fr_9rem_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          if (writesDisabled || issue) return;
          if (!window.confirm("Confirm you have verified this guardian's relationship and access."))
            return;
          void act(
            () => createGuardianLink(scope, { playerId, memberId: userId, relationship }),
            "Guardian linked",
          ).then((ok) => ok && setUserId(""));
        }}
      >
        <select
          aria-label="Player"
          required
          className="scorer-input"
          value={playerId}
          onChange={(event) => setPlayerId(event.target.value)}
        >
          <option value="">Choose player</option>
          {players.map((player) => (
            <option key={player.id} value={player.id}>
              {player.name}
              {player.isJunior ? " (junior)" : ""}
            </option>
          ))}
        </select>
        <select
          aria-label="Parent or guardian"
          required
          className="scorer-input"
          value={userId}
          onChange={(event) => setUserId(event.target.value)}
        >
          <option value="">Choose member</option>
          {members.map((member) => (
            <option key={member.userId} value={member.userId}>
              {member.displayName}
            </option>
          ))}
        </select>
        <select
          aria-label="Relationship"
          className="scorer-input"
          value={relationship}
          onChange={(event) => setRelationship(event.target.value)}
        >
          <option value="parent">Parent</option>
          <option value="guardian">Guardian</option>
          <option value="carer">Carer</option>
        </select>
        <button className="action-primary" disabled={writesDisabled || Boolean(issue)}>
          Link
        </button>
      </form>
      {issue && playerId && userId && <p className="office-meta mb-3">{issue}</p>}
      <label className="mb-3 block">
        <span className="office-label">Search family links</span>
        <input
          type="search"
          className="scorer-input w-full"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Player or guardian"
        />
      </label>
      {visible.length === 0 ? (
        <Empty>No family links match this view.</Empty>
      ) : (
        <div className="space-y-2">
          {visible.map((link) => (
            <div key={link.id} className="office-row">
              <span>
                <span className="font-bold">{nameOfMember(club, link.user_id)}</span>
                <span className="office-meta block">
                  {link.relationship} of {nameOfPlayer(club, link.player_id)}
                </span>
              </span>
              <button
                type="button"
                className="app-chip-button"
                disabled={writesDisabled}
                onClick={() => {
                  if (!window.confirm("Remove this guardian's link to the player?")) return;
                  void act(() => removeGuardianLink(scope, link), "Link removed");
                }}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      )}
    </OfficeCard>
  );
}
