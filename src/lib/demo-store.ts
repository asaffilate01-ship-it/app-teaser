import type { ClubItem, EquipmentLoan, ItemOrder } from "./club-office-cloud.ts";
import { availableToLend } from "./club-office.ts";
import { equipmentIssue, returnCondition } from "./equipment-loans.ts";
import { demoFeePlayer } from "./demo-finance.ts";
import { demoLinkedPlayers } from "./demo-family.ts";
import { can, type PlatformRole } from "./platform.ts";
import type { DemoCommand, DemoWorkspace } from "./demo-training.ts";

export type DemoStore = {
  items: ClubItem[];
  orders: ItemOrder[];
  loans: EquipmentLoan[];
};
const epoch = "2026-01-01T00:00:00.000Z";
const nextOrder: Record<string, string> = {
  requested: "approved",
  approved: "paid",
  paid: "ready",
  ready: "collected",
};

function realDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function numberIn(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}

function decode(raw: string, length: number): unknown[] | null {
  if (raw.length > 1600) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length === length ? parsed : null;
  } catch {
    return null;
  }
}

export function seedDemoStore(organisationId: string): DemoStore {
  const item = (
    id: string,
    name: string,
    kind: string,
    stock: number,
    loanable: boolean,
    price: number | null,
    sizes: string[],
  ): ClubItem => ({
    id,
    organisation_id: organisationId,
    name,
    kind,
    stock,
    loanable,
    price_minor: price,
    currency: price === null ? null : "GBP",
    sizes,
    description: "Fictional practice kit",
    active: true,
    created_at: epoch,
    updated_at: epoch,
  });
  return {
    items: [
      item("kit-shirt", "Practice playing shirt", "merchandise", 12, false, 2400, [
        "S",
        "M",
        "L",
        "XL",
      ]),
      item("kit-helmet", "Practice helmet", "equipment", 4, true, 4500, []),
      item("kit-pads", "Practice batting pads", "equipment", 8, true, null, []),
    ],
    orders: [],
    loans: [
      {
        id: "sample-loan",
        organisation_id: organisationId,
        item_id: "kit-helmet",
        player_id: "team-2-player-1",
        quantity: 1,
        created_at: epoch,
        issued_at: epoch,
        issued_by: "practice-team_manager",
        due_back_on: "2026-01-02",
        returned_at: null,
        condition_note: null,
      },
    ],
  };
}

/** Requested through ready orders reserve physical units; collected orders decrement stock. */
export function reservedDemoStoreUnits(store: DemoStore): Record<string, number> {
  const reserved: Record<string, number> = {};
  for (const order of store.orders) {
    if (!["collected", "cancelled"].includes(order.status)) {
      reserved[order.item_id] = (reserved[order.item_id] ?? 0) + order.quantity;
    }
  }
  return reserved;
}

export function demoStoreFree(store: DemoStore, item: ClubItem): number {
  return availableToLend(
    Math.max(0, item.stock - (reservedDemoStoreUnits(store)[item.id] ?? 0)),
    store.loans
      .filter((loan) => loan.item_id === item.id)
      .map((loan) => ({ quantity: loan.quantity, returnedAt: loan.returned_at })),
  );
}

export function visibleDemoStore(
  store: DemoStore,
  role: PlatformRole,
  organisationId: string,
  linked: readonly string[] = demoFeePlayer(role) ? [demoFeePlayer(role)!] : [],
): DemoStore {
  const manager = can(role, "store.manage");
  const userId = "practice-" + role;
  const orders = store.orders.filter(
    (order) => order.organisation_id === organisationId && (manager || (order.ordered_by === userId && (!order.player_id || linked.includes(order.player_id)))),
  );
  const loans = store.loans.filter(
    (loan) => loan.organisation_id === organisationId && (manager || linked.includes(loan.player_id)),
  );
  const referenced = new Set([
    ...orders.map((order) => order.item_id),
    ...loans.map((loan) => loan.item_id),
  ]);
  return {
    items: store.items.filter(
      (item) =>
        item.organisation_id === organisationId &&
        (manager || item.active || referenced.has(item.id)),
    ),
    orders,
    loans,
  };
}

/** Practice data only. Reject invalid transitions before saving the journal. */
export function applyDemoStore(
  workspace: DemoWorkspace,
  command: DemoCommand,
  sequence: string,
): DemoStore | null {
  if (command.role === "supplier") return null;
  const { action, target, value, other, role } = command;
  const store = workspace.store;
  const manager = can(role, "store.manage");
  const userId = "practice-" + role;
  const linked = demoLinkedPlayers(workspace, role);
  const playerExists = (id: string) =>
    workspace.teams.some((team) => team.players.some((player) => player.id === id));

  if (action === "store:add") {
    if (!manager || store.items.length >= 80) return null;
    const input = decode(value, 8);
    if (!input) return null;
    const [kind, name, description, price, currency, sizes, stock, loanable] = input;
    if (
      (kind !== "equipment" && kind !== "merchandise") ||
      typeof name !== "string" ||
      !name.trim() ||
      name.trim().length > 120 ||
      (description !== null && (typeof description !== "string" || description.length > 500)) ||
      (price !== null && !numberIn(price, 1, 100_000_000)) ||
      (price === null
        ? currency !== null
        : typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency)) ||
      !Array.isArray(sizes) ||
      sizes.length > 20 ||
      sizes.some((size) => typeof size !== "string" || !size.trim() || size.length > 40) ||
      !numberIn(stock, 0, 10000) ||
      typeof loanable !== "boolean" ||
      (loanable && kind !== "equipment")
    )
      return null;
    if (store.items.some((item) => item.name.toLowerCase() === name.trim().toLowerCase()))
      return null;
    const item: ClubItem = {
      id: "kit-new-" + sequence,
      organisation_id: workspace.id,
      name: name.trim(),
      description,
      kind,
      price_minor: price,
      currency: typeof currency === "string" ? currency : null,
      sizes: [...new Set(sizes as string[])],
      stock,
      loanable,
      active: true,
      created_at: epoch,
      updated_at: epoch,
    };
    return { ...store, items: [...store.items, item] };
  }
  if (action === "store:order-status") {
    const order = store.orders.find((item) => item.id === target);
    if (!order || order.organisation_id !== workspace.id) return null;
    const cancelling =
      value === "cancelled" &&
      ((order.status === "requested" && order.ordered_by === userId && (!order.player_id || linked.includes(order.player_id))) ||
        (manager && ["requested", "approved"].includes(order.status)));
    if (!cancelling && (!manager || nextOrder[order.status] !== value)) return null;
    const item = store.items.find((row) => row.id === order.item_id);
    if (!item) return null;
    if (value === "collected" && item.stock < order.quantity) return null;
    return {
      ...store,
      items:
        value === "collected"
          ? store.items.map((row) =>
              row.id === item.id ? { ...row, stock: row.stock - order.quantity } : row,
            )
          : store.items,
      orders: store.orders.map((row) => (row.id === order.id ? { ...row, status: value } : row)),
    };
  }
  if (action === "store:return") {
    if (!manager || !realDay(other)) return null;
    const loan = store.loans.find((row) => row.id === target);
    const condition = returnCondition(value);
    if (!loan || loan.organisation_id !== workspace.id || loan.returned_at || !condition)
      return null;
    if (other < loan.issued_at.slice(0, 10)) return null;
    return {
      ...store,
      loans: store.loans.map((row) =>
        row.id === target
          ? { ...row, returned_at: other + "T12:00:00Z", condition_note: condition }
          : row,
      ),
    };
  }
  const item = store.items.find((row) => row.id === target && row.organisation_id === workspace.id);
  if (!item) return null;
  if (action === "store:stock") {
    if (!manager || !/^\d{1,5}$/.test(value)) return null;
    const stock = Number(value);
    const committed =
      (reservedDemoStoreUnits(store)[item.id] ?? 0) +
      store.loans
        .filter((loan) => loan.item_id === item.id && !loan.returned_at)
        .reduce((sum, loan) => sum + loan.quantity, 0);
    if (!numberIn(stock, committed, 10000) || stock === item.stock) return null;
    return {
      ...store,
      items: store.items.map((row) => (row.id === target ? { ...row, stock } : row)),
    };
  }
  if (action === "store:active") {
    if (!manager || !["true", "false"].includes(value) || item.active === (value === "true"))
      return null;
    return {
      ...store,
      items: store.items.map((row) =>
        row.id === target ? { ...row, active: value === "true" } : row,
      ),
    };
  }
  if (action === "store:order") {
    const input = decode(other, 2);
    if (!input || !item.active || store.orders.length >= 200) return null;
    const [quantity, size] = input;
    if (!numberIn(quantity, 1, 50) || quantity > demoStoreFree(store, item)) return null;
    if (value && (!linked.includes(value) || !playerExists(value))) return null;
    if (item.sizes.length ? typeof size !== "string" || !item.sizes.includes(size) : size !== null)
      return null;
    const order: ItemOrder = {
      id: "kit-order-" + sequence,
      organisation_id: workspace.id,
      item_id: target,
      ordered_by: userId,
      player_id: value || null,
      quantity,
      size: typeof size === "string" ? size : null,
      status: "requested",
      note: null,
      created_at: epoch,
      updated_at: epoch,
    };
    return { ...store, orders: [...store.orders, order] };
  }
  if (action === "store:lend") {
    if (!manager || !playerExists(value) || store.loans.length >= 200) return null;
    const input = decode(other, 3);
    if (!input) return null;
    const [quantity, due, today] = input;
    if (!numberIn(quantity, 1, 20) || (due !== null && !realDay(due)) || !realDay(today))
      return null;
    const effectiveStock = item.stock - (reservedDemoStoreUnits(store)[item.id] ?? 0);
    const issue = equipmentIssue(
      { ...item, stock: effectiveStock },
      store.loans
        .filter((loan) => loan.item_id === item.id)
        .map((loan) => ({ quantity: loan.quantity, returnedAt: loan.returned_at })),
      quantity,
      due,
      today,
    );
    if (issue) return null;
    const loan: EquipmentLoan = {
      id: "kit-loan-" + sequence,
      organisation_id: workspace.id,
      item_id: item.id,
      player_id: value,
      quantity,
      due_back_on: due,
      issued_at: today + "T12:00:00Z",
      issued_by: userId,
      created_at: today + "T12:00:00Z",
      returned_at: null,
      condition_note: null,
    };
    return { ...store, loans: [...store.loans, loan] };
  }
  return null;
}
