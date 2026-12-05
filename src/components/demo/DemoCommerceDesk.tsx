import { useState } from "react";
import { Package, Plus, ShoppingCart } from "lucide-react";
import {
  availableDemoUnits,
  canRequestDemoOrder,
  demoMoney,
  demoOrderActions,
  demoRoleLabels,
  orderTotalMinor,
  parseDemoPrice,
  visibleDemoCommerce,
  type DemoRole,
  type DemoOrderStatus,
} from "@/lib/demo-commerce";
import type { DemoWorkspace } from "@/lib/demo-training";

type Dispatch = (action: string, target?: string, value?: string, other?: string) => boolean;

const statusLabels: Record<DemoOrderStatus, string> = {
  requested: "Requested",
  accepted: "Reserved / accepted",
  fulfilled: "Fulfilled",
  received: "Received by club",
  settled: "Practice settlement recorded",
  cancelled: "Cancelled / declined",
};

const actionLabels = {
  accept: "Accept order",
  decline: "Decline order",
  fulfil: "Mark fulfilled",
  cancel: "Cancel request",
  receive: "Record receipt",
  settle: "Record practice settlement",
};

const nextRole: Record<DemoOrderStatus, string> = {
  requested: "Supplier: accept or decline",
  accepted: "Supplier: fulfil",
  fulfilled: "Club manager: receive",
  received: "Treasurer: record settlement",
  settled: "Complete",
  cancelled: "Closed; units released",
};

const card = "space-y-3 rounded-xl border border-border bg-card p-4";
const button = "action-secondary min-h-11";

export function DemoCommerceDesk({
  workspace,
  role,
  supplierId,
  onSelectSupplier,
  dispatch,
}: {
  workspace: DemoWorkspace;
  role: DemoRole;
  supplierId: string;
  onSelectSupplier: (id: string) => void;
  dispatch: Dispatch;
}) {
  const [tab, setTab] = useState<"catalogue" | "orders">("orders");
  const [filter, setFilter] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [offerName, setOfferName] = useState("");
  const [price, setPrice] = useState("");
  const [units, setUnits] = useState("12");
  const commerce = visibleDemoCommerce(workspace.commerce, role, supplierId);
  const supplier = workspace.suppliers.find((item) => item.id === supplierId);
  const supplierName = (id: string) =>
    workspace.suppliers.find((item) => item.id === id)?.name ?? "Practice supplier";
  const visibleOffers = commerce.offers.filter(
    (item) =>
      (!filter || item.supplierId === filter) &&
      (item.title + " " + supplierName(item.supplierId))
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  const orders = commerce.orders.filter(
    (item) => (!status || item.status === status) && (!filter || item.supplierId === filter),
  );
  const allowed = canRequestDemoOrder(role);
  const money = parseDemoPrice(price);
  return (
    <section className="space-y-4">
      <div className={card}>
        <p className="panel-kicker">Practice procurement</p>
        <h2 className="font-display text-2xl font-bold">
          {role === "supplier" ? "Supplier dashboard" : "Club orders and suppliers"}
        </h2>
        <p className="office-meta">
          Create a request, switch to its supplier, accept and fulfil it, then record club receipt
          and treasurer settlement. All amounts and inventory are fictional.
        </p>
        {role === "supplier" ? (
          <label className="block">
            <span className="office-label">Act as practice supplier</span>
            <select
              className="scorer-input"
              value={supplierId}
              onChange={(event) => {
                onSelectSupplier(event.target.value);
                setFilter("");
                setSearch("");
              }}
            >
              {workspace.suppliers.map((item) => (
                <option key={item.id} value={item.id}>
 ·  ·  ·  ·  ·  · {item.name} · {item.category}
 ·  ·  ·  ·  ·  </option>
              ))}
            </select>
          </label>
        ) : (
          <label className="block">
            <span className="office-label">Filter by supplier</span>
            <select
              className="scorer-input"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            >
              <option value="">All practice suppliers</option>
              {workspace.suppliers.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            ["Catalogue items", commerce.offers.length],
            [
              "Orders to action",
              commerce.orders.filter((item) => demoOrderActions(item, role, supplierId).length > 0)
                .length,
            ],
            [
              "Received / settled",
              commerce.orders.filter(
                (item) => item.status === "received" || item.status === "settled",
              ).length,
            ],
            [
              "Settled (practice)",
              demoMoney(
                commerce.orders
                  .filter((item) => item.status === "settled")
                  .reduce((sum, item) => sum + orderTotalMinor(item), 0),
              ),
            ],
          ].map(([label, value]) => (
            <div key={label} className="office-stat min-w-0">
              <span className="office-label">{label}</span>
              <strong className="break-words tabular-nums">{value}</strong>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            className={button}
            aria-pressed={tab === "orders"}
            onClick={() => setTab("orders")}
          >
            <ShoppingCart className="size-4" aria-hidden="true" /> Order desk
          </button>
          <button
            type="button"
            className={button}
            aria-pressed={tab === "catalogue"}
            onClick={() => setTab("catalogue")}
          >
            <Package className="size-4" aria-hidden="true" /> Catalogue
          </button>
        </div>
      </div>
      {tab === "catalogue" ? (
        <>
          {role === "supplier" && supplier && (
            <form
              className={card}
              onSubmit={(event) => {
                event.preventDefault();
                if (
                  money !== null &&
                  dispatch("commerce:offer", supplier.id, offerName, money + ":" + units)
                ) {
                  setOfferName("");
                  setPrice("");
                }
              }}
            >
              <h3 className="font-semibold">Add a product or service</h3>
              <div className="grid gap-2 sm:grid-cols-3">
                <label className="block">
                  <span className="office-label">Item name</span>
                  <input
                    className="scorer-input"
                    value={offerName}
                    onChange={(event) => setOfferName(event.target.value)}
                    maxLength={80}
                    required
                  />
                </label>
                <label className="block">
                  <span className="office-label">Practice unit price (£)</span>
                  <input
                    className="scorer-input"
                    value={price}
                    inputMode="decimal"
                    onChange={(event) => setPrice(event.target.value)}
                    required
                  />
                </label>
                <label className="block">
                  <span className="office-label">Available units</span>
                  <input
                    className="scorer-input"
                    type="number"
                    min={1}
                    max={1000}
                    step={1}
                    value={units}
                    onChange={(event) => setUnits(event.target.value)}
                    required
                  />
                </label>
              </div>
              <button type="submit" disabled={money === null} className="action-primary min-h-11">
                <Plus className="size-4" aria-hidden="true" /> Add catalogue item
              </button>
            </form>
          )}
          <div className={card}>
            <label className="block">
              <span className="office-label">Find catalogue items</span>
              <input
                className="scorer-input"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
            <p className="office-meta" role="status">
              {visibleOffers.length} catalogue items shown
            </p>
            <div className="grid gap-2 xl:grid-cols-2">
              {visibleOffers.map((offer) => (
                <OfferCard
                  key={offer.id}
                  offer={offer}
                  supplierName={supplierName(offer.supplierId)}
                  available={availableDemoUnits(workspace.commerce, offer)}
                  role={role}
                  allowed={allowed}
                  dispatch={dispatch}
                  onOrder={() => {
                    setStatus("");
                    setTab("orders");
                  }}
                />
              ))}
            </div>
            {!visibleOffers.length && <p className="office-meta">No items match this view.</p>}
          </div>
        </>
      ) : (
        <section className={card}>
          <h3 className="font-semibold">Order handover queue</h3>
          <label className="block">
            <span className="office-label">Order status</span>
            <select
              className="scorer-input"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="">All statuses</option>
              {Object.entries(statusLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <div className="grid gap-3 xl:grid-cols-2">
            {[...orders].reverse().map((order) => (
              <div key={order.id} className="min-w-0 space-y-2 rounded-lg border border-border p-3">
                <p className="office-label">
 ·  ·  ·  ·  ·  · {order.id} · {supplierName(order.supplierId)}
 ·  ·  ·  ·  ·  </p>
                <h4 className="break-words font-semibold">{order.title}</h4>
                <p className="text-sm">
 ·  ·  ·  ·  ·  · {order.quantity} × {demoMoney(order.unitMinor)} ·{" "}
 ·  ·  ·  ·  ·  · <strong>{demoMoney(orderTotalMinor(order))}</strong>
 ·  ·  ·  ·  ·  </p>
                <p className="text-sm font-semibold">{statusLabels[order.status]}</p>
                <p className="office-meta">Requested by {demoRoleLabels[order.requestedBy]}</p>
                <p className="office-meta">Next: {nextRole[order.status]}</p>
                <div className="flex flex-wrap gap-2">
                  {demoOrderActions(order, role, supplierId).map((action) => (
                    <button
                      key={action}
                      type="button"
                      className={button}
                      onClick={() => dispatch("commerce:transition", order.id, action)}
                    >
                      {actionLabels[action]}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          {!orders.length && (
            <p className="office-meta">
              No orders visible in this role or filter. Use the catalogue to create a practice order
              as an authorised club role.
            </p>
          )}
        </section>
      )}
      <p className="office-meta">
        Practice stock is capacity only, not a timed booking. A requested order reserves units;
        cancellation releases them. Settlement records are not invoices, card charges or bank
        transfers.
      </p>
    </section>
  );
}

function OfferCard({
  offer,
  supplierName,
  available,
  role,
  allowed,
  dispatch,
  onOrder,
}: {
  offer: DemoWorkspace["commerce"]["offers"][number];
  supplierName: string;
  available: number;
  role: DemoRole;
  allowed: boolean;
  dispatch: Dispatch;
  onOrder: () => void;
}) {
  const [quantity, setQuantity] = useState("1");
  const count = Number(quantity);
  const valid =
    /^\d+$/.test(quantity) &&
    Number.isSafeInteger(count) &&
    count >= 1 &&
    count <= (role === "supplier" ? 1000 - offer.capacity : Math.min(available, 100));
  return (
    <div className="min-w-0 space-y-2 rounded-lg border border-border p-3">
      <p className="office-label">{supplierName}</p>
      <h4 className="break-words font-semibold">{offer.title}</h4>
      <p className="text-sm">
 ·  ·   {demoMoney(offer.unitMinor)} per unit · {available} available
 ·    </p>
      {(allowed || role === "supplier") && (
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!valid) return;
            if (
              dispatch(
                role === "supplier" ? "commerce:restock" : "commerce:request",
                offer.id,
                quantity,
              )
            ) {
              setQuantity("1");
              if (role !== "supplier") onOrder();
            }
          }}
        >
          <label className="block">
            <span className="office-label">
              {role === "supplier" ? "Add capacity" : "Order quantity"}
            </span>
            <input
              className="scorer-input"
              type="number"
              min={1}
              step={1}
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              required
            />
          </label>
          <button
            type="submit"
            disabled={!valid}
            className="action-primary min-h-11 w-full justify-center"
          >
            {role === "supplier"
              ? "Restock practice item"
              : "Request order · " + demoMoney(offer.unitMinor * (valid ? count : 0))}
          </button>
        </form>
      )}
    </div>
  );
}
