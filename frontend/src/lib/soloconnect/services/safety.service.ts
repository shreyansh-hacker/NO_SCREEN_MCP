/**
 * SoloConnect — Safety Check-Ins, Simulated Assistance Logs & Moderation Reporting Service
 */

import { SIMULATED_SAFETY_DISCLAIMER } from "../constants";
import { createSoloConnectRepository, SoloConnectRepository } from "../database/repository";
import { assertNoPersonalInfo, assertValidWorkspaceId } from "../security/validation";
import {
  AssistanceCategory,
  AssistanceRequestRecord,
  ModerationReportRecord,
  ReportReasonCategory,
  SafetyCheckinRecord,
  SafetyCheckinStatus,
  SoloConnectError,
} from "../types";

export interface SoloSafetyActionInput {
  workspace_id?: string;
  profile_id: string;
  action_type: "CHECK_IN" | "ASSISTANCE_REQUEST" | "REPORT_TRAVELLER" | "REPORT_CIRCLE";
  station_or_city?: string;
  checkin_status?: SafetyCheckinStatus;
  assistance_category?: AssistanceCategory;
  target_id?: string;
  reason_category?: ReportReasonCategory;
  note_or_details: string;
}

function genId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
}

export class SoloSafetyService {
  constructor(private readonly repo: SoloConnectRepository = createSoloConnectRepository()) {}

  async executeSafetyAction(input: SoloSafetyActionInput): Promise<{
    success: true;
    action_type: SoloSafetyActionInput["action_type"];
    record: SafetyCheckinRecord | AssistanceRequestRecord | ModerationReportRecord;
    is_simulated: true;
    disclaimer: string;
  }> {
    const workspaceId = assertValidWorkspaceId(input.workspace_id);
    await this.repo.ensureWorkspaceSeeded(workspaceId);

    const profile = await this.repo.getProfileById(workspaceId, input.profile_id);
    if (!profile) {
      throw new SoloConnectError("NOT_FOUND", `Profile '${input.profile_id}' not found in workspace.`);
    }

    const safeDetails = assertNoPersonalInfo(input.note_or_details, "note_or_details");
    const now = new Date().toISOString();

    if (input.action_type === "CHECK_IN") {
      const stationOrCity = assertNoPersonalInfo(
        input.station_or_city || profile.destination,
        "station_or_city"
      );
      const record = await this.repo.createSafetyCheckin({
        id: genId("chk"),
        workspace_id: workspaceId,
        profile_id: profile.id,
        station_or_city: stationOrCity,
        status: input.checkin_status || "ARRIVED_SAFELY",
        note: safeDetails,
        is_simulated: true,
        created_at: now,
      });

      return {
        success: true,
        action_type: "CHECK_IN",
        record,
        is_simulated: true,
        disclaimer: SIMULATED_SAFETY_DISCLAIMER,
      };
    }

    if (input.action_type === "ASSISTANCE_REQUEST") {
      const stationOrCity = input.station_or_city
        ? assertNoPersonalInfo(input.station_or_city, "station_or_city")
        : profile.destination;

      const record = await this.repo.createAssistanceRequest({
        id: genId("asst"),
        workspace_id: workspaceId,
        profile_id: profile.id,
        category: input.assistance_category || "GENERAL_ASSISTANCE",
        summary: safeDetails,
        station_or_city: stationOrCity,
        notification_mode: "SIMULATED_DEMO_LOG",
        status: "LOGGED_SIMULATED",
        is_simulated: true,
        created_at: now,
      });

      return {
        success: true,
        action_type: "ASSISTANCE_REQUEST",
        record,
        is_simulated: true,
        disclaimer: SIMULATED_SAFETY_DISCLAIMER,
      };
    }

    if (!input.target_id) {
      throw new SoloConnectError(
        "VALIDATION_ERROR",
        `target_id is required for ${input.action_type}.`
      );
    }

    if (input.action_type === "REPORT_TRAVELLER") {
      if (input.target_id === profile.id) {
        throw new SoloConnectError("VALIDATION_ERROR", "Cannot file a moderation report against your own profile.");
      }
      const targetProfile = await this.repo.getProfileById(workspaceId, input.target_id);
      if (!targetProfile) {
        throw new SoloConnectError("NOT_FOUND", `Target profile '${input.target_id}' not found in workspace.`);
      }
    } else if (input.action_type === "REPORT_CIRCLE") {
      const targetCircle = await this.repo.getCircleById(workspaceId, input.target_id);
      if (!targetCircle) {
        throw new SoloConnectError("NOT_FOUND", `Target circle '${input.target_id}' not found in workspace.`);
      }
    }

    const record = await this.repo.createModerationReport({
      id: genId("rep"),
      workspace_id: workspaceId,
      reporter_profile_id: profile.id,
      target_type: input.action_type === "REPORT_TRAVELLER" ? "PROFILE" : "CIRCLE",
      target_id: input.target_id,
      reason_category: input.reason_category || "OTHER",
      details: safeDetails,
      status: "OPEN",
      is_synthetic_demo: true,
      created_at: now,
    });

    return {
      success: true,
      action_type: input.action_type,
      record,
      is_simulated: true,
      disclaimer: SIMULATED_SAFETY_DISCLAIMER,
    };
  }
}
