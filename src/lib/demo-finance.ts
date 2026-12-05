import { parseDemoPrice, type DemoRole } from "./demo-commerce.ts";
import { can } from "./platform.ts";

export type DemoFee = {
  id: string;
  playerId: string;
  title: string;
  amountMinor: number;
};
export type DemoFeeClaim = {
  id: string;
  feeId: string;
  amountMinor: number;
  status: "pending" | "approved" | "rejected";
  submittedBy: "player" | "viewer";
};
export type DemoFeeReceipt = {
  id: string;
  feeId: string;
  amountMinor: number;
  claimId: string | null;
};
export type DemoFinance = {
  fees: DemoFee[];
  claims: DemoFeeClaim[];
  receipts: DemoFeeReceipt[];
};
type TeamRef = { players: readonly { id: string }[] };
type Command = { role: DemoRole; action: string; target: string; value: string; other: string };

export function demoFeePlayer(role: DemoRole): string | null {
  if (role === "player") return "team-1-player-1";
  if (role === "viewer") return "team-2-player-1";
  return null;
}

export function managesDemoFinance(role: DemoRole): boolean {
  return role !== "supplier" && can(role, "fees.manage");
}

export function canViewDemoFinance(role: DemoRole): boolean {
  return managesDemoFinance(role) || demoFeePlayer(role) !== null;
}

export function seedDemoFinance(): DemoFinance {
  return {
    fees: [
      {
        id: "fee-1",
        playerId: "team-1-player-1",
        title: "Practice match fee",
        amountMinor: 1200,
      },
      {
        id: "fee-2",
        playerId: "team-2-player-1",
        title: "Practice coaching fee",
        amountMinor: 1800,
      },
    ],
    claims: [],
    receipts: [],
  };
}

export function demoFeeBalance(finance: DemoFinance, fee: DemoFee) {
  const paidMinor = finance.receipts
    .filter((receipt) => receipt.feeId === fee.id)
    .reduce((sum, receipt) => sum + receipt.amountMinor, 0);
  const pendingMinor = finance.claims
    .filter((claim) => claim.feeId === fee.id && claim.status === "pending")
    .reduce((sum, claim) => sum + claim.amountMinor, 0);
  return {
    paidMinor,
    pendingMinor,
    outstandingMinor: Math.max(0, fee.amountMinor - paidMinor),
    claimableMinor: Math.max(0, fee.amountMinor - paidMinor - pendingMinor),
  };
}

export function visibleDemoFinance(finance: DemoFinance, role: DemoRole, linked: readonly string[] = demoFeePlayer(role) ? [demoFeePlayer(role)!] : []): DemoFinance {
  if (managesDemoFinance(role)) return finance;
  const fees = finance.fees.filter((fee) => linked.includes(fee.playerId));
  const ids = new Set(fees.map((fee) => fee.id));
  return {
    fees,
    claims: finance.claims.filter((claim) => ids.has(claim.feeId)),
    receipts: finance.receipts.filter((receipt) => ids.has(receipt.feeId)),
  };
}

/** Fictional claims and receipts only. No payment provider or production identity is used. */
export function applyDemoFinance(
  finance: DemoFinance,
  teams: readonly TeamRef[],
  command: Command,
  sequence: string,
  linked: readonly string[] = demoFeePlayer(command.role) ? [demoFeePlayer(command.role)!] : [],
): DemoFinance | null {
  const { role, action, target, value, other } = command;
  const manager = managesDemoFinance(role);
  if (action === "finance:charge") {
    const title = value.trim().replace(/\s+/g, " ");
    const amountMinor = parseDemoPrice(other);
    if (!manager || !title || title.length > 80 || !amountMinor || finance.fees.length >= 100)
      return null;
    if (!teams.some((team) => team.players.some((player) => player.id === target))) return null;
    return {
      ...finance,
      fees: [...finance.fees, { id: "fee-new-" + sequence, playerId: target, title, amountMinor }],
    };
  }
  if (action === "finance:review") {
    const claim = finance.claims.find((item) => item.id === target);
    if (!manager || !claim || claim.status !== "pending") return null;
    if (value !== "approve" && value !== "reject") return null;
    const fee = finance.fees.find((item) => item.id === claim.feeId);
    if (!fee) return null;
    if (
      value === "approve" &&
      (finance.receipts.length >= 200 ||
        claim.amountMinor > demoFeeBalance(finance, fee).outstandingMinor)
    )
      return null;
    return {
      ...finance,
      claims: finance.claims.map((item) =>
        item.id === target
          ? { ...item, status: value === "approve" ? "approved" : "rejected" }
          : item,
      ),
      receipts:
        value === "approve"
          ? [
              ...finance.receipts,
              {
                id: "receipt-" + sequence,
                feeId: fee.id,
                amountMinor: claim.amountMinor,
                claimId: claim.id,
              },
            ]
          : finance.receipts,
    };
  }
  if (action !== "finance:claim" && action !== "finance:record") return null;
  const fee = finance.fees.find((item) => item.id === target);
  const amountMinor = parseDemoPrice(value);
  if (!fee || !amountMinor || amountMinor > demoFeeBalance(finance, fee).claimableMinor)
    return null;
  if (action === "finance:claim") {
    if (
      (role !== "player" && role !== "viewer") ||
      !linked.includes(fee.playerId) ||
      finance.claims.length >= 200
    )
      return null;
    return {
      ...finance,
      claims: [
        ...finance.claims,
        {
          id: "claim-" + sequence,
          feeId: fee.id,
          amountMinor,
          status: "pending",
          submittedBy: role,
        },
      ],
    };
  }
  if (!manager || finance.receipts.length >= 200) return null;
  return {
    ...finance,
    receipts: [
      ...finance.receipts,
      { id: "receipt-" + sequence, feeId: fee.id, amountMinor, claimId: null },
    ],
  };
}
