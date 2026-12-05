import { useState } from "react";
import { demoMoney, type DemoRole } from "@/lib/demo-commerce";
import {
  demoFeeBalance,
  managesDemoFinance,
  visibleDemoFinance,
  type DemoFee,
  type DemoFinance,
} from "@/lib/demo-finance";
import type { DemoWorkspace } from "@/lib/demo-training";
import { demoLinkedPlayers } from "@/lib/demo-family";

type Dispatch = (action: string, target?: string, value?: string, other?: string) => boolean;
const panel = "space-y-3 rounded-xl border border-border bg-card p-4";
const button = "action-secondary min-h-11";

export function DemoFinanceDesk({
  workspace,
  role,
  dispatch,
}: {
  workspace: DemoWorkspace;
  role: DemoRole;
  dispatch: Dispatch;
}) {
  const finance = visibleDemoFinance(workspace.finance, role, demoLinkedPlayers(workspace, role));
  const manager = managesDemoFinance(role);
  const [playerId, setPlayerId] = useState(workspace.teams[0]?.players[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const players = workspace.teams.flatMap((team) =>
    team.players.map((player) => ({ ...player, team: team.name })),
  );
  const playerName = (id: string) => {
    const player = players.find((item) => item.id === id);
    return player ? player.name + " / " + player.team : "Practice player";
  };
  const totals = finance.fees.reduce(
    (sum, fee) => {
      const balance = demoFeeBalance(finance, fee);
      return {
        billed: sum.billed + fee.amountMinor,
        received: sum.received + balance.paidMinor,
        pending: sum.pending + balance.pendingMinor,
      };
    },
    { billed: 0, received: 0, pending: 0 },
  );
  const cards: [string, number][] = [
    ["Billed", totals.billed],
    ["Received", totals.received],
    ["Outstanding", totals.billed - totals.received],
    ["Awaiting review", totals.pending],
  ];
  return (
    <>
      <section className={panel}>
        <p className="panel-kicker">Club finance</p>
        <h2 className="font-display text-xl font-bold">
          {manager ? "Practice fee ledger" : "My practice fees"}
        </h2>
        <p className="office-meta">
          Fictional charges, partial receipts and payment claims. No money is collected.
        </p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {cards.map(([label, value]) => (
            <div key={label} className="office-stat">
              <span className="office-label">{label}</span>
              <strong className="tabular-nums">{demoMoney(value)}</strong>
            </div>
          ))}
        </div>
      </section>
      {manager && (
        <form
          className={panel}
          onSubmit={(event) => {
            event.preventDefault();
            if (dispatch("finance:charge", playerId, title, amount)) {
              setTitle("");
              setAmount("");
            }
          }}
        >
          <h3 className="font-semibold">Create a practice charge</h3>
          <label className="block">
            <span className="office-label">Player</span>
            <select
              className="scorer-input"
              value={playerId}
              onChange={(event) => setPlayerId(event.target.value)}
            >
              {players.map((player) => (
                <option key={player.id} value={player.id}>
                  {player.name} / {player.team}
                </option>
              ))}
            </select>
          </label>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="block">
              <span className="office-label">Charge description</span>
              <input
                className="scorer-input"
                value={title}
                maxLength={80}
                required
                onChange={(event) => setTitle(event.target.value)}
              />
            </label>
            <label className="block">
              <span className="office-label">Amount in GBP</span>
              <input
                className="scorer-input"
                inputMode="decimal"
                value={amount}
                maxLength={8}
                required
                onChange={(event) => setAmount(event.target.value)}
              />
            </label>
          </div>
          <button type="submit" className="action-primary min-h-11">
            Add charge
          </button>
        </form>
      )}
      <div className="grid items-start gap-3 xl:grid-cols-2">
        {finance.fees.map((fee) => (
          <FeeCard
            key={fee.id}
            fee={fee}
            player={playerName(fee.playerId)}
            finance={finance}
            manager={manager}
            dispatch={dispatch}
          />
        ))}
      </div>
      {finance.fees.length === 0 && <p className="office-meta">No charges for this persona.</p>}
    </>
  );
}

function FeeCard({
  fee,
  player,
  finance,
  manager,
  dispatch,
}: {
  fee: DemoFee;
  player: string;
  finance: DemoFinance;
  manager: boolean;
  dispatch: Dispatch;
}) {
  const [amount, setAmount] = useState("");
  const balance = demoFeeBalance(finance, fee);
  const claims = finance.claims.filter((claim) => claim.feeId === fee.id);
  const receipts = finance.receipts.filter((receipt) => receipt.feeId === fee.id);
  return (
    <section className={panel}>
      <p className="office-label">{fee.id}</p>
      <h3 className="break-words font-semibold">{fee.title}</h3>
      <p className="office-meta">{player}</p>
      <p className="text-sm font-bold">
        {demoMoney(balance.outstandingMinor)} outstanding of {demoMoney(fee.amountMinor)}
      </p>
      <p className="office-meta">
        {demoMoney(balance.pendingMinor)} pending; {demoMoney(balance.claimableMinor)} available to
        claim or record.
      </p>
      {balance.claimableMinor > 0 && (
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            const action = manager ? "finance:record" : "finance:claim";
            if (dispatch(action, fee.id, amount)) setAmount("");
          }}
        >
          <label className="block">
            <span className="office-label">Practice amount in GBP</span>
            <input
              className="scorer-input"
              value={amount}
              maxLength={8}
              inputMode="decimal"
              required
              onChange={(event) => setAmount(event.target.value)}
            />
          </label>
          <button type="submit" className="action-primary min-h-11">
            {manager ? "Record receipt" : "Submit practice payment claim"}
          </button>
        </form>
      )}
      {claims.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-sm font-semibold">Payment claims</h4>
          {claims.map((claim) => (
            <div key={claim.id} className="space-y-2 rounded-lg border border-border p-2">
              <p className="text-sm">
                {demoMoney(claim.amountMinor)} / {claim.status}
              </p>
              {manager && claim.status === "pending" && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={button}
                    onClick={() => dispatch("finance:review", claim.id, "approve")}
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    className={button}
                    onClick={() => dispatch("finance:review", claim.id, "reject")}
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {receipts.length > 0 && (
        <div className="space-y-1">
          <h4 className="text-sm font-semibold">Recorded practice receipts</h4>
          {receipts.map((receipt) => (
            <p key={receipt.id} className="office-meta">
              {receipt.id} / {demoMoney(receipt.amountMinor)}
            </p>
          ))}
        </div>
      )}
    </section>
  );
}
