import { useState } from "react";
import { StoreWorkspace, type StoreOperations } from "@/components/office/StoreWorkspace";
import type { OfficeProps } from "@/components/office/ui";
import { localPaymentDay } from "@/lib/club-office";
import { projectDemoOffice } from "@/lib/demo-matchday";
import { demoStoreFree, reservedDemoStoreUnits } from "@/lib/demo-store";
import type { PlatformRole } from "@/lib/platform";
import type { DemoWorkspace } from "@/lib/demo-training";

type Dispatch = (action: string, target?: string, value?: string, other?: string) => boolean;

export function DemoStoreDesk({
  workspace,
  practiceNow,
  role,
  dispatch,
}: {
  workspace: DemoWorkspace;
  practiceNow: number;
  role: PlatformRole;
  dispatch: Dispatch;
}) {
  const [error, setError] = useState("");
  const { club, data } = projectDemoOffice(workspace, role, practiceNow);
  const write = async (action: string, target: string, value: string, other = "") => {
    if (!dispatch(action, target, value, other)) {
      throw new Error(
        "Practice stock or permissions rejected this change. Check the current register.",
      );
    }
  };
  const operations: StoreOperations = {
    addItem: (item) =>
      write(
        "store:add",
        "",
        JSON.stringify([
          item.kind,
          item.name,
          item.description ?? null,
          item.price_minor ?? null,
          item.currency ?? null,
          item.sizes ?? [],
          item.stock ?? 0,
          item.loanable ?? false,
        ]),
      ),
    updateItem: (id, patch) =>
      typeof patch.stock === "number"
        ? write("store:stock", id, String(patch.stock))
        : write("store:active", id, String(patch.active)),
    order: (input) =>
      write(
        "store:order",
        input.itemId,
        input.playerId ?? "",
        JSON.stringify([input.quantity, input.size]),
      ),
    setOrder: (id, status) => write("store:order-status", id, status),
    issueEquipment: (_scope, input) =>
      write(
        "store:lend",
        input.itemId,
        input.playerId,
        JSON.stringify([input.quantity, input.due, localPaymentDay()]),
      ),
    returnEquipment: (_scope, loan, note) =>
      write("store:return", loan.id, note, localPaymentDay()),
  };
  const act: OfficeProps["act"] = async (action) => {
    try {
      await action();
      setError("");
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Practice change was not recorded.");
      return false;
    }
  };
  return (
    <div className="space-y-4">
      <section className="space-y-2 rounded-xl border border-primary/30 bg-card p-4">
        <p className="panel-kicker">Shared production screens</p>
        <h2 className="font-display text-xl font-bold">Practice club shop and equipment</h2>
        <p className="office-meta">
          Add items, order as a member, manage collection and lend equipment through the actual club
          shop and equipment register. All inventory and payment records are fictional.
        </p>
      </section>
      {error && (
        <p role="alert" className="text-sm text-foreground">
          {error}
        </p>
      )}
      <StoreWorkspace
        organisationId={workspace.id}
        role={role}
        club={club}
        data={data}
        act={act}
        writesDisabled={false}
        operations={operations}
        reservedUnits={reservedDemoStoreUnits(workspace.store)}
        freeUnits={Object.fromEntries(
          workspace.store.items.map((item) => [item.id, demoStoreFree(workspace.store, item)]),
        )}
        practice
      />
    </div>
  );
}
