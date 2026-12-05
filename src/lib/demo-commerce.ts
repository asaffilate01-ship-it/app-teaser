import { can, platformRoles, roleLabels, type PlatformRole } from "./platform.ts";

export const demoRoles = [...platformRoles, "supplier"] as const;
export type DemoRole = (typeof demoRoles)[number];
export const demoRoleLabels: Record<DemoRole, string> = {
  ...roleLabels,
  supplier: "Supplier (practice)",
};

export type DemoSupplierRef = { id: string; name: string; category: string };
export type DemoOffer = {
  id: string;
  supplierId: string;
  title: string;
  unitMinor: number;
  capacity: number;
};
export type DemoOrderStatus =
  "requested" | "accepted" | "fulfilled" | "received" | "settled" | "cancelled";
export type DemoOrder = {
  id: string;
  supplierId: string;
  offerId: string;
  title: string;
  quantity: number;
  unitMinor: number;
  status: DemoOrderStatus;
  requestedBy: PlatformRole;
};
export type DemoCommerce = { offers: DemoOffer[]; orders: DemoOrder[] };
export type CommerceCommand = {
  role: DemoRole;
  supplierId?: string;
  action: string;
  target: string;
  value: string;
  other: string;
};

const sampleOffers: Record<string, readonly [string, string]> = {
  Equipment: ["Training ball pack", "Practice kit bag"],
  Grounds: ["Nets session voucher", "Ground hire voucher"],
  Coaching: ["Group coaching place", "Individual coaching voucher"],
  Media: ["Match photography package", "Highlights editing package"],
  Transport: ["Team minibus voucher", "Equipment transport voucher"],
  Catering: ["Match tea pack", "Refreshment pack"],
};

export function supplierOffers(supplier: DemoSupplierRef): DemoOffer[] {
  const names = sampleOffers[supplier.category] ?? ["Practice item", "Practice service"];
  return names.map((title, index) => ({
    id: supplier.id + "-offer-" + (index + 1),
    supplierId: supplier.id,
    title,
    unitMinor: index === 0 ? 1200 : 2500,
    capacity: 24,
  }));
}

export function seedDemoCommerce(suppliers: readonly DemoSupplierRef[]): DemoCommerce {
  const offers = suppliers.flatMap(supplierOffers);
  const orders: DemoOrder[] = [];
  for (const [index, status] of ["requested", "fulfilled"].entries()) {
    const offer = offers[index * 2];
    if (!offer) continue;
    orders.push({
      id: "sample-order-" + (index + 1),
      supplierId: offer.supplierId,
      offerId: offer.id,
      title: offer.title,
      quantity: index + 1,
      unitMinor: offer.unitMinor,
      status: status as DemoOrderStatus,
      requestedBy: "team_manager",
    });
  }
  return { offers, orders };
}

export function availableDemoUnits(commerce: DemoCommerce, offer: DemoOffer): number {
  const allocated = commerce.orders
    .filter((order) => order.offerId === offer.id && order.status !== "cancelled")
    .reduce((sum, order) => sum + order.quantity, 0);
  return Math.max(0, offer.capacity - allocated);
}

export const orderTotalMinor = (order: DemoOrder) => order.quantity * order.unitMinor;
export const demoMoney = (minor: number) => "£" + (minor / 100).toFixed(2);

export function parseDemoPrice(value: string): number | null {
  const parts = value.trim().match(/^(\d{1,5})(?:\.(\d{1,2}))?$/);
  if (!parts) return null;
  const minor = Number(parts[1]) * 100 + Number((parts[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(minor) && minor > 0 && minor <= 1_000_000 ? minor : null;
}

function boundedInt(value: string, maximum: number): number | null {
  if (!/^\d{1,7}$/.test(value)) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 1 && number <= maximum ? number : null;
}

export function canRequestDemoOrder(role: DemoRole) {
  return role !== "supplier" && can(role, "store.manage");
}

type OrderAction = "accept" | "decline" | "fulfil" | "cancel" | "receive" | "settle";

export function demoOrderActions(
  order: DemoOrder,
  role: DemoRole,
  supplierId?: string,
): OrderAction[] {
  if (role === "supplier") {
    if (supplierId !== order.supplierId) return [];
    if (order.status === "requested") return ["accept", "decline"];
    if (order.status === "accepted") return ["fulfil", "decline"];
    return [];
  }
  if (order.status === "requested" && canRequestDemoOrder(role)) return ["cancel"];
  if (order.status === "fulfilled" && canRequestDemoOrder(role)) return ["receive"];
  if (order.status === "received" && can(role, "fees.manage")) return ["settle"];
  return [];
}

export function visibleDemoCommerce(
  commerce: DemoCommerce,
  role: DemoRole,
  supplierId?: string,
): DemoCommerce {
  if (role === "supplier") {
    return {
      offers: commerce.offers.filter((offer) => offer.supplierId === supplierId),
      orders: commerce.orders.filter((order) => order.supplierId === supplierId),
    };
  }
  return {
    offers: commerce.offers,
    orders: canRequestDemoOrder(role) || can(role, "fees.manage") ? commerce.orders : [],
  };
}

/** Local training only. Single-line orders reserve units until cancelled, then consume them.
 * Prices are captured at request time. No funds, messages or production inventory move. */
export function applyDemoCommerce(
  commerce: DemoCommerce,
  suppliers: readonly DemoSupplierRef[],
  command: CommerceCommand,
  sequence: string,
): DemoCommerce | null {
  const { role, supplierId, action, target, value, other } = command;
  if (!demoRoles.includes(role)) return null;
  const supplier = suppliers.find((item) => item.id === supplierId);
  if (role === "supplier" && !supplier) return null;
  const ownedOffer = (offer: DemoOffer) => role === "supplier" && offer.supplierId === supplierId;
  if (action === "commerce:offer") {
    if (role !== "supplier" || target !== supplierId || !supplier) return null;
    const title = value.trim().replace(/\s+/g, " ");
    const [price = "", capacity = "", ...extra] = other.split(":");
    const unitMinor = boundedInt(price, 1_000_000);
    const units = boundedInt(capacity, 1000);
    if (!title || title.length > 80 || !unitMinor || !units || extra.length) return null;
    if (commerce.offers.length >= 200) return null;
    if (
      commerce.offers.some(
        (offer) =>
          offer.supplierId === supplierId && offer.title.toLowerCase() === title.toLowerCase(),
      )
    )
      return null;
    return {
      ...commerce,
      offers: [
        ...commerce.offers,
        { id: "offer-new-" + sequence, supplierId: supplier.id, title, unitMinor, capacity: units },
      ],
    };
  }
  if (action === "commerce:restock") {
    const offer = commerce.offers.find((item) => item.id === target);
    const units = boundedInt(value, 1000);
    if (!offer || !ownedOffer(offer) || !units || offer.capacity + units > 1000) return null;
    return {
      ...commerce,
      offers: commerce.offers.map((item) =>
        item.id === target ? { ...item, capacity: item.capacity + units } : item,
      ),
    };
  }
  if (action === "commerce:request") {
    const offer = commerce.offers.find((item) => item.id === target);
    const quantity = boundedInt(value, 100);
    if (
      role === "supplier" ||
      !canRequestDemoOrder(role) ||
      !offer ||
      !quantity ||
      commerce.orders.length >= 200
    )
      return null;
    if (!suppliers.some((item) => item.id === offer.supplierId)) return null;
    if (quantity > availableDemoUnits(commerce, offer)) return null;
    return {
      ...commerce,
      orders: [
        ...commerce.orders,
        {
          id: "order-new-" + sequence,
          supplierId: offer.supplierId,
          offerId: offer.id,
          title: offer.title,
          quantity,
          unitMinor: offer.unitMinor,
          status: "requested",
          requestedBy: role,
        },
      ],
    };
  }
  if (action !== "commerce:transition") return null;
  const order = commerce.orders.find((item) => item.id === target);
  if (!order || !demoOrderActions(order, role, supplierId).some((item) => item === value))
    return null;
  const next: Record<OrderAction, DemoOrderStatus> = {
    accept: "accepted",
    decline: "cancelled",
    fulfil: "fulfilled",
    cancel: "cancelled",
    receive: "received",
    settle: "settled",
  };
  return {
    ...commerce,
    orders: commerce.orders.map((item) =>
      item.id === order.id ? { ...item, status: next[value as OrderAction] } : item,
    ),
  };
}
