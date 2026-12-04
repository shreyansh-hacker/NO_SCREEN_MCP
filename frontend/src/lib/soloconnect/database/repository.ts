/**
 * SoloConnect — Persistent Repository Layer
 * Primary production/preview implementation: SupabaseSoloConnectRepository (PostgreSQL via @supabase/supabase-js).
 * Test-only isolated implementation: FixtureSoloConnectRepository (explicitly instantiated in automated tests only).
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { getSoloConnectSupabaseClient } from "./client";
import { buildSyntheticSeedDataset } from "./seed";
import {
  AssistanceRequestRecord,
  CircleMembership,
  ConnectionRequestRecord,
  ConnectionStatus,
  ConsentEventRecord,
  JourneySegment,
  ModerationReportRecord,
  SafetyCheckinRecord,
  SoloConnectError,
  SoloProfile,
  TravelCircle,
  TravellerPreferences,
} from "../types";
import { clampLimit } from "../security/validation";
import { isProfileDiscoverable } from "../security/consent";

export interface JoinCircleResult {
  action: "JOINED" | "ALREADY_MEMBER";
  circle: TravelCircle;
  membership: CircleMembership;
}

export interface LeaveCircleResult {
  action: "LEFT" | "NOT_A_MEMBER";
  circle: TravelCircle;
}

export interface WithdrawConsentResult {
  profile: SoloProfile;
  expired_connections_count: number;
  removed_circle_memberships_count: number;
}

export interface SoloConnectRepository {
  readonly repositoryKind: "supabase" | "test_fixture";
  ensureWorkspaceSeeded(workspaceId: string): Promise<void>;
  createProfile(params: {
    profile: SoloProfile;
    preferences: TravellerPreferences;
    segments: JourneySegment[];
    consentEvent: ConsentEventRecord;
  }): Promise<SoloProfile>;
  getProfileById(workspaceId: string, profileId: string): Promise<SoloProfile | null>;
  updateProfile(params: {
    workspaceId: string;
    profileId: string;
    profilePatch: Partial<SoloProfile>;
    preferencesPatch?: Partial<TravellerPreferences> | null;
    replaceSegments?: JourneySegment[] | null;
    consentEvent?: ConsentEventRecord | null;
  }): Promise<SoloProfile>;
  listDiscoverableProfiles(params: {
    workspaceId: string;
    destinationNormalized?: string;
    nowIso: string;
  }): Promise<SoloProfile[]>;
  getBlockedProfileIds(workspaceId: string, profileId: string): Promise<Set<string>>;
  findActiveOrBlockedConnectionBetween(
    workspaceId: string,
    profileA: string,
    profileB: string
  ): Promise<ConnectionRequestRecord | null>;
  createConnectionRequest(record: ConnectionRequestRecord): Promise<ConnectionRequestRecord>;
  getConnectionById(workspaceId: string, connectionId: string): Promise<ConnectionRequestRecord | null>;
  updateConnectionStatus(params: {
    workspaceId: string;
    connectionId: string;
    status: ConnectionStatus;
    respondedAt: string | null;
  }): Promise<ConnectionRequestRecord>;
  listConnectionsForProfile(
    workspaceId: string,
    profileId: string,
    statusFilter?: ConnectionStatus
  ): Promise<ConnectionRequestRecord[]>;
  listTravelCircles(params: {
    workspaceId: string;
    destinationNormalized?: string;
    interestTag?: string;
    limit?: number;
    nowIso: string;
  }): Promise<TravelCircle[]>;
  getCircleById(workspaceId: string, circleId: string): Promise<TravelCircle | null>;
  joinTravelCircle(params: {
    workspaceId: string;
    circleId: string;
    profileId: string;
    membershipId: string;
  }): Promise<JoinCircleResult>;
  leaveTravelCircle(params: {
    workspaceId: string;
    circleId: string;
    profileId: string;
  }): Promise<LeaveCircleResult>;
  withdrawConsent(params: {
    workspaceId: string;
    profileId: string;
    eventId: string;
    reason: string;
  }): Promise<WithdrawConsentResult>;
  createSafetyCheckin(record: SafetyCheckinRecord): Promise<SafetyCheckinRecord>;
  createAssistanceRequest(record: AssistanceRequestRecord): Promise<AssistanceRequestRecord>;
  createModerationReport(record: ModerationReportRecord): Promise<ModerationReportRecord>;
}

function handleSupabaseError(error: { message?: string; code?: string; details?: string } | null, context: string): never {
  const msg = error?.message || `Database operation failed during ${context}`;
  const lower = msg.toLowerCase();
  if (lower.includes("timeout") || lower.includes("timed out") || lower.includes("abort")) {
    throw new SoloConnectError("SOLOCONNECT_DB_TIMEOUT", `Database timeout during ${context}.`);
  }
  if (error?.code === "23505") {
    throw new SoloConnectError("DUPLICATE_RESOURCE", `Duplicate record conflict during ${context}.`);
  }
  if (error?.code === "23514" || error?.code === "22P02") {
    throw new SoloConnectError("VALIDATION_ERROR", `Database constraint validation failed during ${context}: ${msg}`);
  }
  throw new SoloConnectError("SOLOCONNECT_DB_UNAVAILABLE", `Database error during ${context}: ${msg}`);
}

export class SupabaseSoloConnectRepository implements SoloConnectRepository {
  readonly repositoryKind = "supabase" as const;

  private getClient(): SupabaseClient {
    return getSoloConnectSupabaseClient();
  }

  private async attachProfileRelations(
    workspaceId: string,
    profiles: SoloProfile[]
  ): Promise<SoloProfile[]> {
    if (profiles.length === 0) return [];
    const client = this.getClient();
    const ids = profiles.map((p) => p.id);

    const [prefRes, segRes] = await Promise.all([
      client
        .from("soloconnect_preferences")
        .select("*")
        .eq("workspace_id", workspaceId)
        .in("profile_id", ids),
      client
        .from("soloconnect_journey_segments")
        .select("*")
        .eq("workspace_id", workspaceId)
        .in("profile_id", ids)
        .order("travel_date", { ascending: true }),
    ]);

    if (prefRes.error) handleSupabaseError(prefRes.error, "fetch preferences");
    if (segRes.error) handleSupabaseError(segRes.error, "fetch journey segments");

    const prefByProfile = new Map<string, TravellerPreferences>();
    for (const row of (prefRes.data || []) as TravellerPreferences[]) {
      prefByProfile.set(row.profile_id, row);
    }

    const segsByProfile = new Map<string, JourneySegment[]>();
    for (const seg of (segRes.data || []) as JourneySegment[]) {
      const list = segsByProfile.get(seg.profile_id) || [];
      list.push(seg);
      segsByProfile.set(seg.profile_id, list);
    }

    return profiles.map((p) => ({
      ...p,
      budget_min: p.budget_min !== null && p.budget_min !== undefined ? Number(p.budget_min) : null,
      budget_max: p.budget_max !== null && p.budget_max !== undefined ? Number(p.budget_max) : null,
      is_synthetic_demo: true,
      preferences: prefByProfile.get(p.id) || null,
      journey_segments: segsByProfile.get(p.id) || [],
    }));
  }

  async ensureWorkspaceSeeded(workspaceId: string): Promise<void> {
    const client = this.getClient();
    const { data, error } = await client
      .from("soloconnect_profiles")
      .select("id")
      .eq("workspace_id", workspaceId)
      .eq("participant_kind", "SYNTHETIC_PEER")
      .limit(1);

    if (error) handleSupabaseError(error, "check workspace seed state");
    if (data && data.length > 0) return;

    const seed = buildSyntheticSeedDataset(workspaceId);
    const { error: pErr } = await client
      .from("soloconnect_profiles")
      .upsert(seed.profiles, { onConflict: "id", ignoreDuplicates: true });
    if (pErr) handleSupabaseError(pErr, "seed synthetic profiles");

    const { error: prefErr } = await client
      .from("soloconnect_preferences")
      .upsert(seed.preferences, { onConflict: "profile_id", ignoreDuplicates: true });
    if (prefErr) handleSupabaseError(prefErr, "seed synthetic preferences");

    const { error: segErr } = await client
      .from("soloconnect_journey_segments")
      .upsert(seed.segments, { onConflict: "id", ignoreDuplicates: true });
    if (segErr) handleSupabaseError(segErr, "seed synthetic journey segments");

    const { error: circErr } = await client
      .from("soloconnect_travel_circles")
      .upsert(seed.circles, { onConflict: "id", ignoreDuplicates: true });
    if (circErr) handleSupabaseError(circErr, "seed synthetic travel circles");
  }

  async createProfile(params: {
    profile: SoloProfile;
    preferences: TravellerPreferences;
    segments: JourneySegment[];
    consentEvent: ConsentEventRecord;
  }): Promise<SoloProfile> {
    const client = this.getClient();
    const { profile, preferences, segments, consentEvent } = params;

    const { error: pErr } = await client.from("soloconnect_profiles").insert({
      id: profile.id,
      workspace_id: profile.workspace_id,
      display_alias: profile.display_alias,
      destination: profile.destination,
      destination_normalized: profile.destination_normalized,
      travel_start_date: profile.travel_start_date,
      travel_end_date: profile.travel_end_date,
      interests: profile.interests,
      travel_style: profile.travel_style,
      budget_min: profile.budget_min ?? null,
      budget_max: profile.budget_max ?? null,
      budget_currency: profile.budget_currency,
      opt_in_consent: profile.opt_in_consent,
      consent_updated_at: profile.consent_updated_at,
      consent_withdrawn_at: profile.consent_withdrawn_at,
      is_active: profile.is_active,
      is_synthetic_demo: true,
      participant_kind: profile.participant_kind,
      expires_at: profile.expires_at,
      created_at: profile.created_at,
      updated_at: profile.updated_at,
    });
    if (pErr) handleSupabaseError(pErr, "create solo profile");

    const { error: prefErr } = await client.from("soloconnect_preferences").insert(preferences);
    if (prefErr) handleSupabaseError(prefErr, "create solo preferences");

    if (segments.length > 0) {
      const { error: segErr } = await client.from("soloconnect_journey_segments").insert(segments);
      if (segErr) handleSupabaseError(segErr, "create journey segments");
    }

    const { error: ceErr } = await client.from("soloconnect_consent_events").insert(consentEvent);
    if (ceErr) handleSupabaseError(ceErr, "record consent event");

    const readBack = await this.getProfileById(profile.workspace_id, profile.id);
    if (!readBack) {
      throw new SoloConnectError(
        "SOLOCONNECT_DB_UNAVAILABLE",
        "Profile write succeeded but read-back verification failed."
      );
    }
    return readBack;
  }

  async getProfileById(workspaceId: string, profileId: string): Promise<SoloProfile | null> {
    const client = this.getClient();
    const { data, error } = await client
      .from("soloconnect_profiles")
      .select("*")
      .eq("workspace_id", workspaceId)
      .eq("id", profileId)
      .maybeSingle();

    if (error) handleSupabaseError(error, "get solo profile");
    if (!data) return null;

    const enriched = await this.attachProfileRelations(workspaceId, [data as SoloProfile]);
    return enriched[0] || null;
  }

  async updateProfile(params: {
    workspaceId: string;
    profileId: string;
    profilePatch: Partial<SoloProfile>;
    preferencesPatch?: Partial<TravellerPreferences> | null;
    replaceSegments?: JourneySegment[] | null;
    consentEvent?: ConsentEventRecord | null;
  }): Promise<SoloProfile> {
    const client = this.getClient();
    const { workspaceId, profileId, profilePatch, preferencesPatch, replaceSegments, consentEvent } = params;

    if (Object.keys(profilePatch).length > 0) {
      const { error } = await client
        .from("soloconnect_profiles")
        .update(profilePatch)
        .eq("workspace_id", workspaceId)
        .eq("id", profileId);
      if (error) handleSupabaseError(error, "update solo profile");
    }

    if (preferencesPatch && Object.keys(preferencesPatch).length > 0) {
      const { error } = await client
        .from("soloconnect_preferences")
        .update(preferencesPatch)
        .eq("workspace_id", workspaceId)
        .eq("profile_id", profileId);
      if (error) handleSupabaseError(error, "update preferences");
    }

    if (replaceSegments !== undefined && replaceSegments !== null) {
      const { error: delErr } = await client
        .from("soloconnect_journey_segments")
        .delete()
        .eq("workspace_id", workspaceId)
        .eq("profile_id", profileId);
      if (delErr) handleSupabaseError(delErr, "clear journey segments");

      if (replaceSegments.length > 0) {
        const { error: insErr } = await client
          .from("soloconnect_journey_segments")
          .insert(replaceSegments);
        if (insErr) handleSupabaseError(insErr, "replace journey segments");
      }
    }

    if (consentEvent) {
      const { error: ceErr } = await client.from("soloconnect_consent_events").insert(consentEvent);
      if (ceErr) handleSupabaseError(ceErr, "record profile update consent event");
    }

    const updated = await this.getProfileById(workspaceId, profileId);
    if (!updated) {
      throw new SoloConnectError("NOT_FOUND", `Profile ${profileId} not found after update.`);
    }
    return updated;
  }

  async listDiscoverableProfiles(params: {
    workspaceId: string;
    destinationNormalized?: string;
    nowIso: string;
  }): Promise<SoloProfile[]> {
    const client = this.getClient();
    let query = client
      .from("soloconnect_profiles")
      .select("*")
      .eq("workspace_id", params.workspaceId)
      .eq("is_active", true)
      .eq("opt_in_consent", true)
      .is("consent_withdrawn_at", null)
      .gte("expires_at", params.nowIso)
      .limit(100);

    if (params.destinationNormalized) {
      query = query.eq("destination_normalized", params.destinationNormalized);
    }

    const { data, error } = await query;
    if (error) handleSupabaseError(error, "list discoverable profiles");
    return this.attachProfileRelations(params.workspaceId, (data || []) as SoloProfile[]);
  }

  async getBlockedProfileIds(workspaceId: string, profileId: string): Promise<Set<string>> {
    const client = this.getClient();
    const { data, error } = await client
      .from("soloconnect_connections")
      .select("requester_profile_id, recipient_profile_id")
      .eq("workspace_id", workspaceId)
      .eq("status", "BLOCKED")
      .or(`requester_profile_id.eq.${profileId},recipient_profile_id.eq.${profileId}`);

    if (error) handleSupabaseError(error, "fetch blocked profiles");
    const blocked = new Set<string>();
    for (const row of data || []) {
      if (row.requester_profile_id !== profileId) blocked.add(row.requester_profile_id);
      if (row.recipient_profile_id !== profileId) blocked.add(row.recipient_profile_id);
    }
    return blocked;
  }

  async findActiveOrBlockedConnectionBetween(
    workspaceId: string,
    profileA: string,
    profileB: string
  ): Promise<ConnectionRequestRecord | null> {
    const client = this.getClient();
    const { data, error } = await client
      .from("soloconnect_connections")
      .select("*")
      .eq("workspace_id", workspaceId)
      .in("status", ["PENDING", "ACCEPTED", "BLOCKED"])
      .or(
        `and(requester_profile_id.eq.${profileA},recipient_profile_id.eq.${profileB}),and(requester_profile_id.eq.${profileB},recipient_profile_id.eq.${profileA})`
      )
      .limit(1)
      .maybeSingle();

    if (error) handleSupabaseError(error, "check existing connection pair");
    return (data as ConnectionRequestRecord) || null;
  }

  async createConnectionRequest(record: ConnectionRequestRecord): Promise<ConnectionRequestRecord> {
    const client = this.getClient();
    const { data, error } = await client
      .from("soloconnect_connections")
      .insert(record)
      .select("*")
      .single();

    if (error) handleSupabaseError(error, "create connection request");
    return data as ConnectionRequestRecord;
  }

  async getConnectionById(
    workspaceId: string,
    connectionId: string
  ): Promise<ConnectionRequestRecord | null> {
    const client = this.getClient();
    const { data, error } = await client
      .from("soloconnect_connections")
      .select("*")
      .eq("workspace_id", workspaceId)
      .eq("id", connectionId)
      .maybeSingle();

    if (error) handleSupabaseError(error, "get connection");
    return (data as ConnectionRequestRecord) || null;
  }

  async updateConnectionStatus(params: {
    workspaceId: string;
    connectionId: string;
    status: ConnectionStatus;
    respondedAt: string | null;
  }): Promise<ConnectionRequestRecord> {
    const client = this.getClient();
    const { data, error } = await client
      .from("soloconnect_connections")
      .update({
        status: params.status,
        responded_at: params.respondedAt,
        updated_at: new Date().toISOString(),
      })
      .eq("workspace_id", params.workspaceId)
      .eq("id", params.connectionId)
      .select("*")
      .single();

    if (error) handleSupabaseError(error, "update connection status");
    return data as ConnectionRequestRecord;
  }

  async listConnectionsForProfile(
    workspaceId: string,
    profileId: string,
    statusFilter?: ConnectionStatus
  ): Promise<ConnectionRequestRecord[]> {
    const client = this.getClient();
    let query = client
      .from("soloconnect_connections")
      .select("*")
      .eq("workspace_id", workspaceId)
      .or(`requester_profile_id.eq.${profileId},recipient_profile_id.eq.${profileId}`)
      .order("created_at", { ascending: false })
      .limit(50);

    if (statusFilter) {
      query = query.eq("status", statusFilter);
    }

    const { data, error } = await query;
    if (error) handleSupabaseError(error, "list connections");
    return (data || []) as ConnectionRequestRecord[];
  }

  async listTravelCircles(params: {
    workspaceId: string;
    destinationNormalized?: string;
    interestTag?: string;
    limit?: number;
    nowIso: string;
  }): Promise<TravelCircle[]> {
    const client = this.getClient();
    let query = client
      .from("soloconnect_travel_circles")
      .select("*")
      .eq("workspace_id", params.workspaceId)
      .eq("moderation_status", "APPROVED")
      .gte("expires_at", params.nowIso)
      .order("travel_start_date", { ascending: true })
      .limit(clampLimit(params.limit));

    if (params.destinationNormalized) {
      query = query.eq("destination_normalized", params.destinationNormalized);
    }
    if (params.interestTag) {
      query = query.contains("topic_tags", [params.interestTag.trim().toLowerCase()]);
    }

    const { data, error } = await query;
    if (error) handleSupabaseError(error, "list travel circles");
    return (data || []) as TravelCircle[];
  }

  async getCircleById(workspaceId: string, circleId: string): Promise<TravelCircle | null> {
    const client = this.getClient();
    const { data, error } = await client
      .from("soloconnect_travel_circles")
      .select("*")
      .eq("workspace_id", workspaceId)
      .eq("id", circleId)
      .maybeSingle();

    if (error) handleSupabaseError(error, "get travel circle");
    return (data as TravelCircle) || null;
  }

  async joinTravelCircle(params: {
    workspaceId: string;
    circleId: string;
    profileId: string;
    membershipId: string;
  }): Promise<JoinCircleResult> {
    const client = this.getClient();
    const { data, error } = await client.rpc("soloconnect_join_circle", {
      p_workspace_id: params.workspaceId,
      p_circle_id: params.circleId,
      p_profile_id: params.profileId,
      p_membership_id: params.membershipId,
    });

    if (error) handleSupabaseError(error, "join travel circle");
    const rpcRes = data as {
      ok: boolean;
      error_code?: SoloConnectError["code"];
      message?: string;
      action?: "JOINED" | "ALREADY_MEMBER";
      membership_id?: string;
    };

    if (!rpcRes || !rpcRes.ok) {
      throw new SoloConnectError(
        rpcRes?.error_code || "INVALID_STATE_TRANSITION",
        rpcRes?.message || "Could not join Travel Circle."
      );
    }

    const [circle, memRes] = await Promise.all([
      this.getCircleById(params.workspaceId, params.circleId),
      client
        .from("soloconnect_circle_memberships")
        .select("*")
        .eq("workspace_id", params.workspaceId)
        .eq("circle_id", params.circleId)
        .eq("profile_id", params.profileId)
        .single(),
    ]);

    if (!circle) throw new SoloConnectError("NOT_FOUND", "Travel Circle not found after join.");
    if (memRes.error) handleSupabaseError(memRes.error, "read back circle membership");

    return {
      action: rpcRes.action === "ALREADY_MEMBER" ? "ALREADY_MEMBER" : "JOINED",
      circle,
      membership: memRes.data as CircleMembership,
    };
  }

  async leaveTravelCircle(params: {
    workspaceId: string;
    circleId: string;
    profileId: string;
  }): Promise<LeaveCircleResult> {
    const client = this.getClient();
    const { data, error } = await client.rpc("soloconnect_leave_circle", {
      p_workspace_id: params.workspaceId,
      p_circle_id: params.circleId,
      p_profile_id: params.profileId,
    });

    if (error) handleSupabaseError(error, "leave travel circle");
    const rpcRes = data as {
      ok: boolean;
      error_code?: SoloConnectError["code"];
      message?: string;
      action?: "LEFT" | "NOT_A_MEMBER";
    };

    if (!rpcRes || !rpcRes.ok) {
      throw new SoloConnectError(
        rpcRes?.error_code || "NOT_FOUND",
        rpcRes?.message || "Could not leave Travel Circle."
      );
    }

    const circle = await this.getCircleById(params.workspaceId, params.circleId);
    if (!circle) throw new SoloConnectError("NOT_FOUND", "Travel Circle not found after leave.");

    return {
      action: rpcRes.action === "LEFT" ? "LEFT" : "NOT_A_MEMBER",
      circle,
    };
  }

  async withdrawConsent(params: {
    workspaceId: string;
    profileId: string;
    eventId: string;
    reason: string;
  }): Promise<WithdrawConsentResult> {
    const client = this.getClient();
    const { data, error } = await client.rpc("soloconnect_withdraw_consent", {
      p_workspace_id: params.workspaceId,
      p_profile_id: params.profileId,
      p_event_id: params.eventId,
      p_reason: params.reason,
    });

    if (error) handleSupabaseError(error, "withdraw consent");
    const rpcRes = data as {
      ok: boolean;
      error_code?: SoloConnectError["code"];
      message?: string;
      expired_connections_count?: number;
      removed_circle_memberships_count?: number;
    };

    if (!rpcRes || !rpcRes.ok) {
      throw new SoloConnectError(
        rpcRes?.error_code || "NOT_FOUND",
        rpcRes?.message || "Could not withdraw consent."
      );
    }

    const profile = await this.getProfileById(params.workspaceId, params.profileId);
    if (!profile) throw new SoloConnectError("NOT_FOUND", "Profile not found after withdrawal.");

    return {
      profile,
      expired_connections_count: rpcRes.expired_connections_count ?? 0,
      removed_circle_memberships_count: rpcRes.removed_circle_memberships_count ?? 0,
    };
  }

  async createSafetyCheckin(record: SafetyCheckinRecord): Promise<SafetyCheckinRecord> {
    const client = this.getClient();
    const { data, error } = await client
      .from("soloconnect_safety_checkins")
      .insert(record)
      .select("*")
      .single();
    if (error) handleSupabaseError(error, "create safety check-in");
    return data as SafetyCheckinRecord;
  }

  async createAssistanceRequest(record: AssistanceRequestRecord): Promise<AssistanceRequestRecord> {
    const client = this.getClient();
    const { data, error } = await client
      .from("soloconnect_assistance_requests")
      .insert(record)
      .select("*")
      .single();
    if (error) handleSupabaseError(error, "create assistance request");
    return data as AssistanceRequestRecord;
  }

  async createModerationReport(record: ModerationReportRecord): Promise<ModerationReportRecord> {
    const client = this.getClient();
    const { data, error } = await client
      .from("soloconnect_moderation_reports")
      .insert(record)
      .select("*")
      .single();
    if (error) handleSupabaseError(error, "create moderation report");
    return data as ModerationReportRecord;
  }
}

/**
 * Isolated Local Fixture Repository — FOR AUTOMATED TESTS ONLY.
 * Never used silently in production or preview runtime.
 */
export class FixtureSoloConnectRepository implements SoloConnectRepository {
  readonly repositoryKind = "test_fixture" as const;

  private profiles = new Map<string, SoloProfile>();
  private preferences = new Map<string, TravellerPreferences>();
  private segments = new Map<string, JourneySegment[]>();
  private connections = new Map<string, ConnectionRequestRecord>();
  private circles = new Map<string, TravelCircle>();
  private memberships = new Map<string, CircleMembership>();
  private consentEvents: ConsentEventRecord[] = [];
  private checkins: SafetyCheckinRecord[] = [];
  private assistanceRequests: AssistanceRequestRecord[] = [];
  private reports: ModerationReportRecord[] = [];
  private seededWorkspaces = new Set<string>();
  private circleLocks = new Map<string, Promise<unknown>>();

  private withCircleLock<T>(circleId: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.circleLocks.get(circleId) || Promise.resolve();
    const next = prev.then(fn, fn);
    this.circleLocks.set(circleId, next);
    return next;
  }

  async ensureWorkspaceSeeded(workspaceId: string): Promise<void> {
    if (this.seededWorkspaces.has(workspaceId)) return;
    this.seededWorkspaces.add(workspaceId);
    const seed = buildSyntheticSeedDataset(workspaceId);
    for (const p of seed.profiles) this.profiles.set(p.id, structuredClone(p));
    for (const pref of seed.preferences) this.preferences.set(pref.profile_id, structuredClone(pref));
    for (const seg of seed.segments) {
      const list = this.segments.get(seg.profile_id) || [];
      list.push(structuredClone(seg));
      this.segments.set(seg.profile_id, list);
    }
    for (const c of seed.circles) this.circles.set(c.id, structuredClone(c));
  }

  private hydrate(p: SoloProfile): SoloProfile {
    return {
      ...structuredClone(p),
      preferences: this.preferences.get(p.id)
        ? structuredClone(this.preferences.get(p.id)!)
        : null,
      journey_segments: structuredClone(this.segments.get(p.id) || []),
    };
  }

  async createProfile(params: {
    profile: SoloProfile;
    preferences: TravellerPreferences;
    segments: JourneySegment[];
    consentEvent: ConsentEventRecord;
  }): Promise<SoloProfile> {
    if (this.profiles.has(params.profile.id)) {
      throw new SoloConnectError("DUPLICATE_RESOURCE", "Profile ID already exists.");
    }
    this.profiles.set(params.profile.id, structuredClone(params.profile));
    this.preferences.set(params.profile.id, structuredClone(params.preferences));
    this.segments.set(params.profile.id, structuredClone(params.segments));
    this.consentEvents.push(structuredClone(params.consentEvent));
    return this.hydrate(params.profile);
  }

  async getProfileById(workspaceId: string, profileId: string): Promise<SoloProfile | null> {
    const p = this.profiles.get(profileId);
    if (!p || p.workspace_id !== workspaceId) return null;
    return this.hydrate(p);
  }

  async updateProfile(params: {
    workspaceId: string;
    profileId: string;
    profilePatch: Partial<SoloProfile>;
    preferencesPatch?: Partial<TravellerPreferences> | null;
    replaceSegments?: JourneySegment[] | null;
    consentEvent?: ConsentEventRecord | null;
  }): Promise<SoloProfile> {
    const existing = this.profiles.get(params.profileId);
    if (!existing || existing.workspace_id !== params.workspaceId) {
      throw new SoloConnectError("NOT_FOUND", `Profile ${params.profileId} not found in workspace.`);
    }
    const updated: SoloProfile = { ...existing, ...params.profilePatch };
    this.profiles.set(params.profileId, updated);

    if (params.preferencesPatch) {
      const existingPref = this.preferences.get(params.profileId);
      if (existingPref) {
        this.preferences.set(params.profileId, { ...existingPref, ...params.preferencesPatch });
      }
    }
    if (params.replaceSegments !== undefined && params.replaceSegments !== null) {
      this.segments.set(params.profileId, structuredClone(params.replaceSegments));
    }
    if (params.consentEvent) {
      this.consentEvents.push(structuredClone(params.consentEvent));
    }
    return this.hydrate(updated);
  }

  async listDiscoverableProfiles(params: {
    workspaceId: string;
    destinationNormalized?: string;
    nowIso: string;
  }): Promise<SoloProfile[]> {
    const now = new Date(params.nowIso);
    const out: SoloProfile[] = [];
    for (const p of this.profiles.values()) {
      if (p.workspace_id !== params.workspaceId) continue;
      if (!isProfileDiscoverable(p, now)) continue;
      if (params.destinationNormalized && p.destination_normalized !== params.destinationNormalized) {
        continue;
      }
      out.push(this.hydrate(p));
    }
    return out;
  }

  async getBlockedProfileIds(workspaceId: string, profileId: string): Promise<Set<string>> {
    const blocked = new Set<string>();
    for (const c of this.connections.values()) {
      if (c.workspace_id !== workspaceId || c.status !== "BLOCKED") continue;
      if (c.requester_profile_id === profileId) blocked.add(c.recipient_profile_id);
      if (c.recipient_profile_id === profileId) blocked.add(c.requester_profile_id);
    }
    return blocked;
  }

  async findActiveOrBlockedConnectionBetween(
    workspaceId: string,
    profileA: string,
    profileB: string
  ): Promise<ConnectionRequestRecord | null> {
    for (const c of this.connections.values()) {
      if (c.workspace_id !== workspaceId) continue;
      if (!["PENDING", "ACCEPTED", "BLOCKED"].includes(c.status)) continue;
      const sameDir = c.requester_profile_id === profileA && c.recipient_profile_id === profileB;
      const revDir = c.requester_profile_id === profileB && c.recipient_profile_id === profileA;
      if (sameDir || revDir) return structuredClone(c);
    }
    return null;
  }

  async createConnectionRequest(record: ConnectionRequestRecord): Promise<ConnectionRequestRecord> {
    const dup = await this.findActiveOrBlockedConnectionBetween(
      record.workspace_id,
      record.requester_profile_id,
      record.recipient_profile_id
    );
    if (dup) {
      throw new SoloConnectError(
        "DUPLICATE_RESOURCE",
        `Active or blocked connection (${dup.status}) already exists between these profiles.`
      );
    }
    this.connections.set(record.id, structuredClone(record));
    return structuredClone(record);
  }

  async getConnectionById(
    workspaceId: string,
    connectionId: string
  ): Promise<ConnectionRequestRecord | null> {
    const c = this.connections.get(connectionId);
    if (!c || c.workspace_id !== workspaceId) return null;
    return structuredClone(c);
  }

  async updateConnectionStatus(params: {
    workspaceId: string;
    connectionId: string;
    status: ConnectionStatus;
    respondedAt: string | null;
  }): Promise<ConnectionRequestRecord> {
    const existing = this.connections.get(params.connectionId);
    if (!existing || existing.workspace_id !== params.workspaceId) {
      throw new SoloConnectError("NOT_FOUND", `Connection ${params.connectionId} not found.`);
    }
    const updated: ConnectionRequestRecord = {
      ...existing,
      status: params.status,
      responded_at: params.respondedAt,
      updated_at: new Date().toISOString(),
    };
    this.connections.set(params.connectionId, updated);
    return structuredClone(updated);
  }

  async listConnectionsForProfile(
    workspaceId: string,
    profileId: string,
    statusFilter?: ConnectionStatus
  ): Promise<ConnectionRequestRecord[]> {
    const out: ConnectionRequestRecord[] = [];
    for (const c of this.connections.values()) {
      if (c.workspace_id !== workspaceId) continue;
      if (c.requester_profile_id !== profileId && c.recipient_profile_id !== profileId) continue;
      if (statusFilter && c.status !== statusFilter) continue;
      out.push(structuredClone(c));
    }
    return out.sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async listTravelCircles(params: {
    workspaceId: string;
    destinationNormalized?: string;
    interestTag?: string;
    limit?: number;
    nowIso: string;
  }): Promise<TravelCircle[]> {
    const out: TravelCircle[] = [];
    for (const c of this.circles.values()) {
      if (c.workspace_id !== params.workspaceId) continue;
      if (c.moderation_status !== "APPROVED") continue;
      if (c.expires_at < params.nowIso) continue;
      if (params.destinationNormalized && c.destination_normalized !== params.destinationNormalized) {
        continue;
      }
      if (params.interestTag && !c.topic_tags.includes(params.interestTag.trim().toLowerCase())) {
        continue;
      }
      out.push(structuredClone(c));
    }
    return out
      .sort((a, b) => a.travel_start_date.localeCompare(b.travel_start_date))
      .slice(0, clampLimit(params.limit));
  }

  async getCircleById(workspaceId: string, circleId: string): Promise<TravelCircle | null> {
    const c = this.circles.get(circleId);
    if (!c || c.workspace_id !== workspaceId) return null;
    return structuredClone(c);
  }

  private recountCircle(circleId: string): number {
    let count = 0;
    for (const m of this.memberships.values()) {
      if (m.circle_id === circleId && m.status === "ACTIVE") count++;
    }
    const circle = this.circles.get(circleId);
    if (circle) circle.member_count = count;
    return count;
  }

  async joinTravelCircle(params: {
    workspaceId: string;
    circleId: string;
    profileId: string;
    membershipId: string;
  }): Promise<JoinCircleResult> {
    return this.withCircleLock(params.circleId, async () => {
      const profile = this.profiles.get(params.profileId);
      if (!profile || profile.workspace_id !== params.workspaceId) {
        throw new SoloConnectError("NOT_FOUND", "Profile not found in workspace.");
      }
      if (!isProfileDiscoverable(profile)) {
        throw new SoloConnectError(
          "CONSENT_REQUIRED",
          "Active, unexpired opt-in profile required to join a Travel Circle."
        );
      }

      const circle = this.circles.get(params.circleId);
      if (!circle || circle.workspace_id !== params.workspaceId) {
        throw new SoloConnectError("NOT_FOUND", "Travel Circle not found in workspace.");
      }
      if (circle.moderation_status !== "APPROVED" || Date.parse(circle.expires_at) < Date.now()) {
        throw new SoloConnectError("INVALID_STATE_TRANSITION", "Travel Circle is unavailable or expired.");
      }

      const key = `${params.circleId}::${params.profileId}`;
      const existing = this.memberships.get(key);
      if (existing && existing.status === "ACTIVE") {
        this.recountCircle(params.circleId);
        return {
          action: "ALREADY_MEMBER",
          circle: structuredClone(circle),
          membership: structuredClone(existing),
        };
      }

      const currentCount = this.recountCircle(params.circleId);
      if (currentCount >= circle.max_capacity) {
        throw new SoloConnectError("CAPACITY_FULL", "Travel Circle has reached maximum capacity.");
      }

      const membership: CircleMembership = existing
        ? { ...existing, status: "ACTIVE", joined_at: new Date().toISOString(), left_at: null }
        : {
            id: params.membershipId,
            workspace_id: params.workspaceId,
            circle_id: params.circleId,
            profile_id: params.profileId,
            status: "ACTIVE",
            joined_at: new Date().toISOString(),
            left_at: null,
          };

      this.memberships.set(key, membership);
      this.recountCircle(params.circleId);

      return {
        action: "JOINED",
        circle: structuredClone(circle),
        membership: structuredClone(membership),
      };
    });
  }

  async leaveTravelCircle(params: {
    workspaceId: string;
    circleId: string;
    profileId: string;
  }): Promise<LeaveCircleResult> {
    return this.withCircleLock(params.circleId, async () => {
      const circle = this.circles.get(params.circleId);
      if (!circle || circle.workspace_id !== params.workspaceId) {
        throw new SoloConnectError("NOT_FOUND", "Travel Circle not found in workspace.");
      }

      const key = `${params.circleId}::${params.profileId}`;
      const existing = this.memberships.get(key);
      if (!existing || existing.status !== "ACTIVE") {
        this.recountCircle(params.circleId);
        return { action: "NOT_A_MEMBER", circle: structuredClone(circle) };
      }

      existing.status = "LEFT";
      existing.left_at = new Date().toISOString();
      this.memberships.set(key, existing);
      this.recountCircle(params.circleId);

      return { action: "LEFT", circle: structuredClone(circle) };
    });
  }

  async withdrawConsent(params: {
    workspaceId: string;
    profileId: string;
    eventId: string;
    reason: string;
  }): Promise<WithdrawConsentResult> {
    const profile = this.profiles.get(params.profileId);
    if (!profile || profile.workspace_id !== params.workspaceId) {
      throw new SoloConnectError("NOT_FOUND", "Profile not found in workspace.");
    }

    const nowIso = new Date().toISOString();
    profile.opt_in_consent = false;
    profile.is_active = false;
    profile.consent_withdrawn_at = nowIso;
    profile.consent_updated_at = nowIso;
    profile.updated_at = nowIso;
    this.profiles.set(params.profileId, profile);

    let expiredConnections = 0;
    for (const [id, conn] of this.connections.entries()) {
      if (conn.workspace_id !== params.workspaceId) continue;
      if (conn.requester_profile_id !== params.profileId && conn.recipient_profile_id !== params.profileId) {
        continue;
      }
      if (conn.status === "PENDING" || conn.status === "ACCEPTED") {
        conn.status = "EXPIRED";
        conn.updated_at = nowIso;
        this.connections.set(id, conn);
        expiredConnections++;
      }
    }

    let removedMemberships = 0;
    for (const [key, mem] of this.memberships.entries()) {
      if (mem.workspace_id !== params.workspaceId) continue;
      if (mem.profile_id === params.profileId && mem.status === "ACTIVE") {
        mem.status = "REMOVED_ON_CONSENT_WITHDRAWAL";
        mem.left_at = nowIso;
        this.memberships.set(key, mem);
        this.recountCircle(mem.circle_id);
        removedMemberships++;
      }
    }

    this.consentEvents.push({
      id: params.eventId,
      workspace_id: params.workspaceId,
      profile_id: params.profileId,
      event_type: "CONSENT_WITHDRAWN",
      consent_scope: "discovery_and_matching",
      reason: params.reason,
      is_synthetic_demo: true,
      created_at: nowIso,
    });

    return {
      profile: this.hydrate(profile),
      expired_connections_count: expiredConnections,
      removed_circle_memberships_count: removedMemberships,
    };
  }

  async createSafetyCheckin(record: SafetyCheckinRecord): Promise<SafetyCheckinRecord> {
    this.checkins.push(structuredClone(record));
    return structuredClone(record);
  }

  async createAssistanceRequest(record: AssistanceRequestRecord): Promise<AssistanceRequestRecord> {
    this.assistanceRequests.push(structuredClone(record));
    return structuredClone(record);
  }

  async createModerationReport(record: ModerationReportRecord): Promise<ModerationReportRecord> {
    this.reports.push(structuredClone(record));
    return structuredClone(record);
  }

  getSnapshotForTests() {
    return {
      consentEvents: [...this.consentEvents],
      checkins: [...this.checkins],
      assistanceRequests: [...this.assistanceRequests],
      reports: [...this.reports],
    };
  }
}

export function createSoloConnectRepository(): SoloConnectRepository {
  return new SupabaseSoloConnectRepository();
}
