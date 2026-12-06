import { useState } from "react";
import {
  UmpiresWorkspace,
  type UmpireOfficeOperations,
  type UmpireAct,
} from "@/components/office/UmpiresWorkspace";
import {
  UmpireSelfWorkspace,
  type UmpireSelfOperations,
} from "@/components/umpire/UmpireSelfWorkspace";
import {
  MyMatchRecordsView,
  UmpireReportsView,
  type ReportInput,
  type AssessmentInput,
} from "@/components/umpire/UmpireReportViews";
import { DemoTrainingEvidence } from "./DemoTrainingEvidence";
import { demoOfficialWork } from "@/lib/demo-officials";
import { officialAssessments } from "@/lib/demo-assessments";
import { projectDemoOffice } from "@/lib/demo-matchday";
import { can, type PlatformRole } from "@/lib/platform";
import type { DemoCommand, DemoWorkspace } from "@/lib/demo-training";

type Dispatch = (action: string, target?: string, value?: string, other?: string) => boolean;
const panel = "space-y-3 rounded-xl border border-border bg-card p-4";

function usePracticeActions(dispatch: Dispatch) {
  const [error, setError] = useState("");
  const write = async (action: string, target = "", value: unknown = "") => {
    if (!dispatch(action, target, typeof value === "string" ? value : JSON.stringify(value))) {
      throw new Error(
        "Practice action rejected. Check the current role, record status and eligibility.",
      );
    }
  };
  const act: UmpireAct = async (action) => {
    try {
      await action();
      setError("");
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Practice action failed.");
      return false;
    }
  };
  return { error, write, act };
}

function PracticeClock({
  workspace,
  canAdvance,
  dispatch,
}: {
  workspace: DemoWorkspace;
  canAdvance: boolean;
  dispatch: Dispatch;
}) {
  const now = Date.parse(workspace.officials.clock);
  const [days, setDays] = useState("1");
  const next = workspace.officials.appointments
    .filter((row) => row.status === "accepted" && row.starts_at >= workspace.officials.clock)
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0];
  return (
    <section className={panel}>
      <p className="panel-kicker">Officials scenario clock</p>
      <p className="text-sm font-semibold">
        {new Date(now).toLocaleString("en-GB", {
          timeZone: "Europe/London",
          dateStyle: "medium",
          timeStyle: "short",
        })}{" "}
        UK time
      </p>
      <p className="office-meta">
        Only the officials practice scenario uses this clock. Accept a future appointment first,
        then advance to after the match as the club administrator.
      </p>
      {canAdvance && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="block">
            <span className="office-label">Advance days</span>
            <input
              className="scorer-input w-24"
              type="number"
              min={1}
              max={365}
              step={1}
              value={days}
              onChange={(event) => setDays(event.target.value)}
            />
          </label>
          <button
            type="button"
            className="action-secondary min-h-11"
            disabled={!/^\d+$/.test(days) || Number(days) < 1 || Number(days) > 365}
            onClick={() =>
              dispatch(
                "officials:clock",
                "",
                new Date(now + Number(days) * 86_400_000).toISOString(),
              )
            }
          >
            Advance practice date
          </button>
          {next && (
            <button
              type="button"
              className="action-primary min-h-11"
              onClick={() =>
                dispatch(
                  "officials:clock",
                  "",
                  new Date(Date.parse(next.starts_at) + 4 * 3_600_000).toISOString(),
                )
              }
            >
              Advance past next accepted match
            </button>
          )}
        </div>
      )}
    </section>
  );
}

export function DemoOfficialsDesk({
  workspace,
  role,
  dispatch,
}: {
  workspace: DemoWorkspace;
  role: PlatformRole;
  dispatch: Dispatch;
}) {
  const { error, write, act } = usePracticeActions(dispatch);
  const now = Date.parse(workspace.officials.clock);
  const data = workspace.officials;
  const { club } = projectDemoOffice(workspace, role, now);
  const operations: UmpireOfficeOperations = {
    saveRules: (_id, rules) => write("officials:rules", "", rules),
    addUmpire: (row) => write("officials:add", "", row),
    updateUmpire: (id, patch) => write("officials:edit", id, patch),
    appoint: (row) => write("officials:appoint", "", row),
    updateAppointment: (id, patch) => write("officials:status", id, patch),
    removeAppointment: (id) => write("officials:remove", id),
    setPayment: (id, status, reference) =>
      write("officials:pay", id, { status, reference: reference ?? "" }),
    updateLogistics: (ids, patch) => write("officials:logistics", "", { ids, patch }),
  };
  const onAssess = (row: AssessmentInput) => write("officials:assess", row.umpire_id, row);
  return (
    <div className="space-y-4">
      <section className={panel}>
        <p className="panel-kicker">Shared production workspace</p>
        <h2 className="font-display text-2xl font-bold">Practice officials management</h2>
        <p className="office-meta">
          Add officials and fictional checks, configure rules, offer a match and switch to the Match
          official persona to respond. The treasurer can record approval and settlement after
          sign-off. Use invented names and .invalid email addresses only.
        </p>
      </section>
      <PracticeClock
        workspace={workspace}
        canAdvance={can(role, "umpires.manage")}
        dispatch={dispatch}
      />
      {error && (
        <p role="alert" className="text-sm">
          {error}
        </p>
      )}
      <UmpiresWorkspace
        organisationId={workspace.id}
        role={role}
        club={{ ...club, members: [] }}
        data={data}
        act={act}
        operations={operations}
        now={now}
        practice
        reports={
          <UmpireReportsView
            organisationId={workspace.id}
            umpires={data.umpires}
            appointments={data.appointments}
            act={act}
            reports={data.reports.filter((row) => Boolean(row.submitted_at))}
            assessments={data.assessments}
            onAssess={onAssess}
            now={now}
            practice
          />
        }
      />
    </div>
  );
}

export function DemoOfficialSelfDesk({
  workspace,
  officialId,
  dispatch,
  journal,
}: {
  workspace: DemoWorkspace;
  officialId: string;
  dispatch: Dispatch;
  journal: readonly DemoCommand[];
}) {
  const { error, write, act } = usePracticeActions(dispatch);
  const data = demoOfficialWork(workspace, officialId);
  const now = Date.parse(workspace.officials.clock);
  if (!data) return <p role="alert">Choose a fictional official.</p>;
  const operations: UmpireSelfOperations = {
    respond: (id, accept, note) => write("officials:reply", id, { accept, note }),
    claim: (id, km, amount, note) => write("officials:claim", id, { km, amount, note }),
    setDay: (_userId, day, status) => write("officials:days", "", { days: [day], status }),
    setDays: (_userId, days, status) =>
      days.length ? write("officials:days", "", { days, status }) : Promise.resolve(),
    updateDetails: (id, phone, area, km) => write("officials:details", id, { phone, area, km }),
  };
  const onSave = (row: ReportInput, reportId?: string) =>
    write("officials:report", row.appointment_id, {
      ...row,
      submit: Boolean(row.submitted_at),
      reportId: reportId ?? null,
    });
  return (
    <div className="space-y-4">
      <PracticeClock workspace={workspace} canAdvance={false} dispatch={dispatch} />
      {error && (
        <p role="alert" className="text-sm">
          {error}
        </p>
      )}
      <UmpireSelfWorkspace
        data={data}
        act={act}
        now={now}
        operations={operations}
        practice
        reports={
          <MyMatchRecordsView
            appointments={data.appointments}
            act={act}
            reports={workspace.officials.reports.filter((row) => row.umpire_id === officialId)}
            assessments={workspace.officials.assessments.filter(
              (row) => row.umpire_id === officialId,
            )}
            marks={[]}
            onSave={onSave}
            now={now}
            practice
          />
        }
      />
      <DemoTrainingEvidence tasks={officialAssessments(workspace, officialId, journal)} />
    </div>
  );
}
