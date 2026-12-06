import { useCallback, useEffect, useState } from "react";
import { getCloudClient } from "@/lib/cloud";
import type { AppointmentRow } from "@/lib/umpires-cloud";
import {
  MyMatchRecordsView,
  UmpireReportsView,
  type ReportRow,
  type AssessmentRow,
  type ReportInput,
  type AssessmentInput,
} from "./UmpireReportViews";
type Act = (action: () => Promise<void>, done?: string) => Promise<boolean>;

export function MyMatchRecords({
  appointments,
  act,
}: {
  appointments: AppointmentRow[];
  act: Act;
}) {
  const db = getCloudClient();
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [marks, setMarks] = useState<{ mark: number }[]>([]);
  const [assessments, setAssessments] = useState<AssessmentRow[]>([]);
  const [failure, setFailure] = useState("");
  const load = useCallback(async () => {
    try {
      const now = Date.now();
      const ids = appointments
        .filter(
          (row) =>
            ["accepted", "completed"].includes(row.status) &&
            Date.parse(row.starts_at) <= now + 6 * 3_600_000 &&
            Date.parse(row.starts_at) > now - 90 * 86_400_000,
        )
        .map((row) => row.id);
      const [r, m, a] = await Promise.all([
        ids.length
          ? db
              .from("umpire_match_reports")
              .select(
                "id,appointment_id,decisions,incidents,pitch_comment,conduct_concern,submitted_at",
              )
              .in("appointment_id", ids)
          : Promise.resolve({ data: [], error: null }),
        db.rpc("my_umpire_marks"),
        db
          .from("umpire_assessments")
          .select("*")
          .order("assessed_on", { ascending: false })
          .limit(20),
      ]);
      if (r.error || m.error || a.error) throw new Error("Match records could not be verified.");
      setReports((r.data ?? []) as ReportRow[]);
      setMarks(Array.isArray(m.data) ? (m.data as { mark: number }[]) : []);
      setAssessments((a.data ?? []) as AssessmentRow[]);
      setFailure("");
    } catch {
      setFailure("Match records could not be verified. Refresh before editing.");
    }
  }, [db, appointments]);
  useEffect(() => void load(), [load]);
  const onSave = async (row: ReportInput, id?: string) => {
    const record = { ...row, decisions: row.decisions as unknown as never };
    const { data, error } = id
      ? await db
          .from("umpire_match_reports")
          .update(record)
          .eq("id", id)
          .eq("appointment_id", row.appointment_id)
          .eq("organisation_id", row.organisation_id)
          .select("id")
          .single()
      : await db.from("umpire_match_reports").insert(record).select("id").single();
    if (error || !data) throw new Error(error?.message ?? "Report write not confirmed.");
    await load();
  };
  if (failure)
    return (
      <p role="alert" className="office-meta">
        {failure}{" "}
        <button type="button" className="app-chip-button" onClick={() => void load()}>
          Retry
        </button>
      </p>
    );
  return (
    <MyMatchRecordsView
      appointments={appointments}
      act={act}
      reports={reports}
      marks={marks}
      assessments={assessments}
      onSave={onSave}
      now={Date.now()}
    />
  );
}

export function UmpireReportsDesk({
  organisationId,
  umpires,
  appointments,
  act,
}: {
  organisationId: string;
  umpires: { id: string; display_name: string; grade: string }[];
  appointments: AppointmentRow[];
  act: Act;
}) {
  const db = getCloudClient();
  const [reports, setReports] = useState<(ReportRow & { umpire_id: string })[]>([]);
  const [assessments, setAssessments] = useState<AssessmentRow[]>([]);
  const [failure, setFailure] = useState("");
  const load = useCallback(async () => {
    try {
      const [r, a] = await Promise.all([
        db
          .from("umpire_match_reports")
          .select(
            "id,appointment_id,umpire_id,decisions,incidents,pitch_comment,conduct_concern,submitted_at",
          )
          .eq("organisation_id", organisationId)
          .not("submitted_at", "is", null)
          .order("submitted_at", { ascending: false })
          .limit(50),
        db
          .from("umpire_assessments")
          .select("*")
          .eq("organisation_id", organisationId)
          .order("assessed_on", { ascending: false })
          .limit(50),
      ]);
      if (r.error || a.error) throw new Error("Reports could not be verified.");
      setReports((r.data ?? []) as (ReportRow & { umpire_id: string })[]);
      setAssessments((a.data ?? []) as AssessmentRow[]);
      setFailure("");
    } catch {
      setFailure("Reports could not be verified. Refresh before editing.");
    }
  }, [db, organisationId]);
  useEffect(() => void load(), [load]);
  const onAssess = async (row: AssessmentInput) => {
    const { data, error } = await db
      .from("umpire_assessments")
      .insert({ ...row, scores: row.scores as never })
      .select("id")
      .single();
    if (error || !data) throw new Error(error?.message ?? "Assessment write not confirmed.");
    await load();
  };
  if (failure)
    return (
      <p role="alert" className="office-meta">
        {failure}{" "}
        <button type="button" className="app-chip-button" onClick={() => void load()}>
          Retry
        </button>
      </p>
    );
  return (
    <UmpireReportsView
      organisationId={organisationId}
      umpires={umpires}
      appointments={appointments}
      act={act}
      reports={reports}
      assessments={assessments}
      onAssess={onAssess}
      now={Date.now()}
    />
  );
}
