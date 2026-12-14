import {
  evidencePageRequest,
  evidencePageSize,
  type EvidenceFilters,
} from "@/lib/evidence-library";
import {
  validateCoaching,
  emptyCoachingFields,
  type CoachingFields,
  type CoachingAnnotation,
} from "@/lib/coaching";
import { getCloudClient } from "@/lib/cloud";
import { collectVerifiedDashboardPages } from "./dashboard-load.ts";
import { requireAnalysisDeliveryOrder, requireAnalysisReadScope } from "./analysis-read-scope.ts";
import { verifyEvidencePage } from "./evidence-page-verification.ts";
import { signedRoomClipUrl } from "@/lib/camera-review-cloud";
import type { CameraClip } from "@/lib/camera-review";
import type { DeliveryEvidence, Discipline } from "@/lib/analysis";
export type EvidenceFile = {
  id: string;
  kind: "image" | "video";
  storage_path: string;
  label: string;
  includes_junior: boolean;
  created_by: string;
};
export type AnalysisNote = CoachingAnnotation & {
  id: string;
  discipline: Discipline;
  note: string;
  tags: string;
  delivery_id: string | null;
  created_at: string;
  evidence_file_id: string | null;
  evidence_time_seconds: number | null;
};
export async function loadAnalysis(organisationId: string, matchId: string, selectedSourceId = "") {
  const db = getCloudClient();
  const auth = await db.auth.getUser();
  if (auth.error || !auth.data.user) throw new Error("Account unavailable.");
  const actor = auth.data.user.id;
  const readScope = async (revision?: string) => {
    const result = await db
      .from("matches")
      .select("id,owner_organisation_id,updated_at")
      .eq("id", matchId)
      .eq("owner_organisation_id", organisationId)
      .single();
    if (result.error) throw result.error;
    return requireAnalysisReadScope(result.data, matchId, organisationId, revision);
  };
  const revision = await readScope();
  const deliveryRecords = await collectVerifiedDashboardPages((from, to) =>
    db
      .from("deliveries")
      .select(
        "id,match_id,innings_id,sequence,over_number,ball_in_over,striker_id,bowler_id,fielder_id,delivery_style,outcome,batter_runs,total_runs,legal_ball,wicket,shot_zone,fielding_zone,superseded_by,voided_by_event_id",
        { count: "exact" },
      )
      .eq("match_id", matchId)
      .is("superseded_by", null)
      .is("voided_by_event_id", null)
      .order("sequence")
      .order("id")
      .range(from, to),
  );
  requireAnalysisDeliveryOrder(deliveryRecords, matchId);
  const deliveries = deliveryRecords as DeliveryEvidence[];
  const clips: Array<{
    delivery_id: string;
    asset_id: string;
    offset_start_ms: number;
    offset_end_ms: number;
  }> = [];
  for (let start = 0; start < deliveries.length; start += 100) {
    for (let offset = 0; ; offset += 500) {
      const r = await db
        .from("delivery_media_links")
        .select("delivery_id,asset_id,offset_start_ms,offset_end_ms")
        .in(
          "delivery_id",
          deliveries.slice(start, start + 100).map((d) => d.id),
        )
        .order("delivery_id")
        .order("asset_id")
        .range(offset, offset + 499);
      if (r.error) throw r.error;
      clips.push(...r.data);
      if (r.data.length < 500) break;
      if (offset >= 9500) throw new Error("Too many linked clips.");
    }
  }
  const files = await db
    .from("criclume_analysis_files")
    .select("id,kind,storage_path,label,includes_junior,created_by")
    .eq("organisation_id", organisationId)
    .eq("match_id", matchId)
    .eq("analysis_consent", true)
    .gt("retention_expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .order("id")
    .limit(100);
  if (selectedSourceId && !files.error && !files.data?.some((f) => f.id === selectedSourceId)) {
    const selected = await readEvidenceFile(organisationId, matchId, selectedSourceId);
    if (selected) files.data?.push(selected);
  }
  let notes: AnalysisNote[] = [];
  let notesAvailable = true;
  try {
    const records = await collectVerifiedDashboardPages((from, to) =>
      db
        .from("criclume_analysis_notes")
        .select(
          "id,discipline,note,tags,delivery_id,created_at,shot_type,bowling_line,bowling_length,fielding_action,evidence_file_id,evidence_time_seconds",
          { count: "exact" },
        )
        .eq("organisation_id", organisationId)
        .eq("match_id", matchId)
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    );
    notes = records as AnalysisNote[];
  } catch {
    notesAvailable = false;
  }
  await readScope(revision);
  const after = await db.auth.getUser();
  if (after.error || after.data.user?.id !== actor)
    throw new Error("Account changed. Refresh the analysis.");
  return {
    deliveries,
    clips,
    files: (files.data ?? []) as EvidenceFile[],
    notes,
    workspaceAvailable: !files.error && notesAvailable,
    mediaIds: new Set(clips.map((c) => c.delivery_id)),
  };
}
export async function uploadEvidence(
  org: string,
  match: string,
  file: File,
  consent: boolean,
  junior: boolean,
) {
  if (!consent) throw new Error("Coaching permission is required.");
  const extensions: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "video/mp4": "mp4",
    "video/webm": "webm",
  };
  const ext = extensions[file.type];
  if (!ext || file.size < 1 || file.size > 52428800)
    throw new Error("Choose a supported photo or video up to 50 MB.");
  const db = getCloudClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) throw new Error("Sign in first.");
  const id = crypto.randomUUID(),
    path = `${org}/${match}/${id}.${ext}`;
  const r = await db.from("criclume_analysis_files").insert({
    id,
    organisation_id: org,
    match_id: match,
    kind: file.type.startsWith("image/") ? "image" : "video",
    storage_path: path,
    label: file.name.slice(0, 150),
    analysis_consent: true,
    includes_junior: junior,
    created_by: user.id,
  });
  if (r.error) throw r.error;
  const uploaded = await db.storage
    .from("criclume-evidence")
    .upload(path, file, { contentType: file.type, upsert: false });
  if (uploaded.error) {
    await db.from("criclume_analysis_files").delete().eq("id", id);
    throw uploaded.error;
  }
}
export async function evidenceUrl(file: EvidenceFile) {
  const r = await getCloudClient()
    .storage.from("criclume-evidence")
    .createSignedUrl(file.storage_path, 60);
  if (r.error) throw r.error;
  return r.data.signedUrl;
}
export async function removeEvidence(file: EvidenceFile) {
  const db = getCloudClient();
  const auth = await db.auth.getUser();
  if (auth.error || !auth.data.user || auth.data.user.id !== file.created_by)
    throw new Error("Only the uploader can remove this evidence.");
  const r = await db.storage.from("criclume-evidence").remove([file.storage_path]);
  if (r.error) throw r.error;
  const deleted = await db.from("criclume_analysis_files").delete().eq("id", file.id).select("id");
  if (deleted.error || deleted.data?.length !== 1)
    throw new Error("Evidence could not be removed.");
}
export async function clipUrl(id: string) {
  const db = getCloudClient();
  const result = await db
    .from("video_assets")
    .select(
      "id,device_id,started_at,ended_at,storage_path,status,recording_consent,retention_expires_at,blur_mode",
    )
    .eq("id", id)
    .single();
  if (result.error || !result.data) {
    throw new Error("Recording unavailable or access was denied.");
  }
  return signedRoomClipUrl(result.data as CameraClip);
}
export async function saveNote(
  org: string,
  match: string,
  discipline: Discipline,
  note: string,
  tags: string,
  deliveryId: string,
  fields: CoachingFields = emptyCoachingFields,
  evidenceId = "",
  seconds = "",
) {
  const db = getCloudClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) throw new Error("Sign in first.");
  const annotations = validateCoaching(fields, evidenceId, seconds);
  const r = await db.from("criclume_analysis_notes").insert({
    ...annotations,
    organisation_id: org,
    match_id: match,
    discipline,
    note,
    tags,
    delivery_id: deliveryId || null,
    created_by: user.id,
  });
  if (r.error) throw r.error;
}

const evidenceColumns = "id,kind,storage_path,label,includes_junior,created_by";
export async function listEvidence(
  org: string,
  match: string,
  filters: EvidenceFilters,
  page: number,
) {
  const bounds = evidencePageRequest(filters, page);
  const db = getCloudClient();
  const auth = await db.auth.getUser();
  if (auth.error || !auth.data.user) throw new Error("Sign in to browse private evidence.");
  const accountId = auth.data.user.id;
  let query = db
    .from("criclume_analysis_files")
    .select(evidenceColumns, { count: "exact" })
    .eq("organisation_id", org)
    .eq("match_id", match)
    .eq("analysis_consent", true)
    .gt("retention_expires_at", new Date().toISOString());
  if (filters.kind !== "all") query = query.eq("kind", filters.kind);
  if (filters.people !== "all") query = query.eq("includes_junior", filters.people === "junior");
  if (bounds.pattern) query = query.ilike("label", bounds.pattern);
  const result = await query
    .order("created_at", { ascending: false })
    .order("id")
    .range(bounds.from, bounds.to);
  if (result.error) throw result.error;
  const verified = verifyEvidencePage(
    result.data as EvidenceFile[] | null,
    result.count,
    bounds.from,
    evidencePageSize,
  );
  const after = await db.auth.getUser();
  if (after.error || after.data.user?.id !== accountId)
    throw new Error("Account changed. Refresh the private evidence library.");
  return { ...verified, accountId };
}
export async function readEvidenceFile(
  org: string,
  match: string,
  id: string,
): Promise<EvidenceFile | null> {
  const result = await getCloudClient()
    .from("criclume_analysis_files")
    .select(evidenceColumns)
    .eq("id", id)
    .eq("organisation_id", org)
    .eq("match_id", match)
    .eq("analysis_consent", true)
    .gt("retention_expires_at", new Date().toISOString())
    .maybeSingle();
  if (result.error) throw result.error;
  return result.data as EvidenceFile | null;
}
