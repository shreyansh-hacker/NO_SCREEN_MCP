import assert from "node:assert/strict";
import test from "node:test";
import { FixtureSoloConnectRepository } from "../database/repository";
import { createSoloConnectServices } from "../mcp/handlers";
import { SoloConnectError } from "../types";

function setup() {
  const repo = new FixtureSoloConnectRepository();
  const svc = createSoloConnectServices(repo);
  return { repo, svc };
}

test("Profile creation, retrieval, update, and PII rejection", async () => {
  const { svc } = setup();
  const created = await svc.profile.createProfile({
    workspace_id: "ws_alpha",
    display_alias: "Riya Solo Demo",
    destination: "Jaipur",
    travel_start_date: "2026-12-14",
    travel_end_date: "2026-12-18",
    interests: ["heritage", "railways", "photography"],
    travel_style: "heritage",
    budget_min: 200,
    budget_max: 350,
    opt_in_consent: true,
    journey_segments: [
      {
        origin_code: "NDLS",
        destination_code: "JP",
        train_number: "12015",
        travel_date: "2026-12-15",
      },
    ],
  });

  assert.equal(created.success, true);
  assert.equal(created.profile.display_alias, "Riya Solo Demo");

  const fetched = await svc.profile.getProfile("ws_alpha", created.profile.id);
  assert.equal(fetched.profile.id, created.profile.id);

  const updated = await svc.profile.updateProfile({
    workspace_id: "ws_alpha",
    profile_id: created.profile.id,
    interests: ["heritage", "street food"],
    budget_max: 400,
  });
  assert.deepEqual(updated.profile.interests, ["heritage", "street food"]);
  assert.equal(updated.profile.budget_range?.max, 400);

  // Reject PII in display_alias
  await assert.rejects(
    () =>
      svc.profile.createProfile({
        workspace_id: "ws_alpha",
        display_alias: "riya@example.com",
        destination: "Jaipur",
        travel_start_date: "2026-12-14",
        travel_end_date: "2026-12-18",
        interests: ["heritage"],
        travel_style: "heritage",
        opt_in_consent: true,
      }),
    (err: unknown) => err instanceof SoloConnectError && err.code === "VALIDATION_ERROR"
  );

  // Reject phone number in display_alias
  await assert.rejects(
    () =>
      svc.profile.createProfile({
        workspace_id: "ws_alpha",
        display_alias: "Call +91 9876543210",
        destination: "Jaipur",
        travel_start_date: "2026-12-14",
        travel_end_date: "2026-12-18",
        interests: ["heritage"],
        travel_style: "heritage",
        opt_in_consent: true,
      }),
    (err: unknown) => err instanceof SoloConnectError && err.code === "VALIDATION_ERROR"
  );
});

test("Consent rejection and cross-workspace isolation", async () => {
  const { svc } = setup();

  const noConsent = await svc.profile.createProfile({
    workspace_id: "ws_alpha",
    display_alias: "Private Traveller",
    destination: "Jaipur",
    travel_start_date: "2026-12-14",
    travel_end_date: "2026-12-18",
    interests: ["heritage"],
    travel_style: "heritage",
    opt_in_consent: false,
  });

  await assert.rejects(
    () =>
      svc.matching.findDestinationMatches({
        workspace_id: "ws_alpha",
        profile_id: noConsent.profile.id,
        now: new Date("2026-12-04T12:00:00.000Z"),
      }),
    (err: unknown) => err instanceof SoloConnectError && err.code === "CONSENT_REQUIRED"
  );

  // Cross-workspace isolation: ws_beta cannot read ws_alpha profile
  await assert.rejects(
    () => svc.profile.getProfile("ws_beta", noConsent.profile.id),
    (err: unknown) => err instanceof SoloConnectError && err.code === "NOT_FOUND"
  );
});

test("Connection persistence, duplicate prevention, controlled demo acceptance, and withdrawal", async () => {
  const { svc } = setup();
  const now = new Date("2026-12-04T12:00:00.000Z");

  const requester = await svc.profile.createProfile({
    workspace_id: "ws_conn",
    display_alias: "Ananya Demo",
    destination: "Jaipur",
    travel_start_date: "2026-12-14",
    travel_end_date: "2026-12-18",
    interests: ["heritage", "railways", "photography"],
    travel_style: "slow_rail",
    opt_in_consent: true,
  });

  const matches = await svc.matching.findDestinationMatches({
    workspace_id: "ws_conn",
    profile_id: requester.profile.id,
    now,
  });
  assert.ok(matches.matches.length >= 2);
  const peerId = matches.matches[0].profile.id;

  const reqConn = await svc.connection.requestConnection({
    workspace_id: "ws_conn",
    requester_profile_id: requester.profile.id,
    recipient_profile_id: peerId,
    intro_message: "Hi! Taking the morning train to Jaipur too.",
    now,
  });
  assert.equal(reqConn.connection.status, "PENDING");

  // Duplicate request prevention
  await assert.rejects(
    () =>
      svc.connection.requestConnection({
        workspace_id: "ws_conn",
        requester_profile_id: requester.profile.id,
        recipient_profile_id: peerId,
        now,
      }),
    (err: unknown) => err instanceof SoloConnectError && err.code === "DUPLICATE_RESOURCE"
  );

  // Requester cannot self-accept
  await assert.rejects(
    () =>
      svc.connection.respondConnection({
        workspace_id: "ws_conn",
        connection_id: reqConn.connection.id,
        acting_profile_id: requester.profile.id,
        decision: "ACCEPTED",
        demo_synthetic_peer_ack: true,
        now,
      }),
    (err: unknown) => err instanceof SoloConnectError && err.code === "UNAUTHORIZED_DEMO_ACTION"
  );

  // Synthetic peer acceptance requires explicit demo_synthetic_peer_ack
  await assert.rejects(
    () =>
      svc.connection.respondConnection({
        workspace_id: "ws_conn",
        connection_id: reqConn.connection.id,
        acting_profile_id: peerId,
        decision: "ACCEPTED",
        demo_synthetic_peer_ack: false,
        now,
      }),
    (err: unknown) => err instanceof SoloConnectError && err.code === "UNAUTHORIZED_DEMO_ACTION"
  );

  const accepted = await svc.connection.respondConnection({
    workspace_id: "ws_conn",
    connection_id: reqConn.connection.id,
    acting_profile_id: peerId,
    decision: "ACCEPTED",
    demo_synthetic_peer_ack: true,
    now,
  });
  assert.equal(accepted.connection.status, "ACCEPTED");
  assert.match(accepted.consent_notice, /NOT verified real human consent/i);

  const mine = await svc.connection.getMyConnections({
    workspace_id: "ws_conn",
    profile_id: requester.profile.id,
  });
  assert.equal(mine.connections_count, 1);
  assert.equal(mine.connections[0].status, "ACCEPTED");
});

test("Travel Circles: idempotent join, capacity enforcement, concurrent joins, leave, and consent withdrawal", async () => {
  const { repo, svc } = setup();

  const p1 = (
    await svc.profile.createProfile({
      workspace_id: "ws_circ",
      display_alias: "Solo One",
      destination: "Mumbai",
      travel_start_date: "2026-12-15",
      travel_end_date: "2026-12-20",
      interests: ["railways"],
      travel_style: "backpacker",
      opt_in_consent: true,
    })
  ).profile;

  const p2 = (
    await svc.profile.createProfile({
      workspace_id: "ws_circ",
      display_alias: "Solo Two",
      destination: "Mumbai",
      travel_start_date: "2026-12-15",
      travel_end_date: "2026-12-20",
      interests: ["railways"],
      travel_style: "backpacker",
      opt_in_consent: true,
    })
  ).profile;

  const p3 = (
    await svc.profile.createProfile({
      workspace_id: "ws_circ",
      display_alias: "Solo Three",
      destination: "Mumbai",
      travel_start_date: "2026-12-15",
      travel_end_date: "2026-12-20",
      interests: ["railways"],
      travel_style: "backpacker",
      opt_in_consent: true,
    })
  ).profile;

  const circles = await svc.circle.listCircles({
    workspace_id: "ws_circ",
    destination: "Mumbai",
    now: new Date("2026-12-04T12:00:00.000Z"),
  });
  assert.equal(circles.circles_count, 1);
  const circleId = circles.circles[0].id;
  assert.equal(circles.circles[0].max_capacity, 2);

  // Idempotent repeated join
  const j1 = await svc.circle.joinCircle({ workspace_id: "ws_circ", circle_id: circleId, profile_id: p1.id });
  assert.equal(j1.action, "JOINED");
  assert.equal(j1.circle.member_count, 1);

  const j1Dup = await svc.circle.joinCircle({ workspace_id: "ws_circ", circle_id: circleId, profile_id: p1.id });
  assert.equal(j1Dup.action, "ALREADY_MEMBER");
  assert.equal(j1Dup.circle.member_count, 1);

  // Concurrent join test: p2 and p3 race for the 1 remaining slot
  const race = await Promise.allSettled([
    svc.circle.joinCircle({ workspace_id: "ws_circ", circle_id: circleId, profile_id: p2.id }),
    svc.circle.joinCircle({ workspace_id: "ws_circ", circle_id: circleId, profile_id: p3.id }),
  ]);
  const fulfilled = race.filter((r) => r.status === "fulfilled");
  const rejected = race.filter((r) => r.status === "rejected");
  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);
  assert.equal((rejected[0] as PromiseRejectedResult).reason.code, "CAPACITY_FULL");

  const winnerId = (fulfilled[0] as PromiseFulfilledResult<Awaited<ReturnType<typeof svc.circle.joinCircle>>>).value.membership.profile_id;

  // Leave circle updates member count
  const left = await svc.circle.leaveCircle({ workspace_id: "ws_circ", circle_id: circleId, profile_id: winnerId });
  assert.equal(left.action, "LEFT");
  assert.equal(left.circle.member_count, 1);

  // Consent withdrawal removes p1 from circle and records audit event
  const withdrawn = await svc.privacy.withdrawConsent({
    workspace_id: "ws_circ",
    profile_id: p1.id,
    reason: "Trip cancelled",
  });
  assert.equal(withdrawn.removed_circle_memberships_count, 1);
  assert.equal(withdrawn.profile.opt_in_consent, false);

  const afterCircles = await svc.circle.listCircles({
    workspace_id: "ws_circ",
    destination: "Mumbai",
    now: new Date("2026-12-04T12:00:00.000Z"),
  });
  assert.equal(afterCircles.circles[0].member_count, 0);
  assert.ok(repo.getSnapshotForTests().consentEvents.some((e) => e.event_type === "CONSENT_WITHDRAWN"));
});

test("Safety check-ins, simulated assistance logs, and moderation reports persist safely", async () => {
  const { repo, svc } = setup();
  const p = (
    await svc.profile.createProfile({
      workspace_id: "ws_safe",
      display_alias: "Safe Traveller",
      destination: "Varanasi",
      travel_start_date: "2026-12-17",
      travel_end_date: "2026-12-22",
      interests: ["cultural"],
      travel_style: "cultural",
      opt_in_consent: true,
    })
  ).profile;

  const checkin = await svc.safety.executeSafetyAction({
    workspace_id: "ws_safe",
    profile_id: p.id,
    action_type: "CHECK_IN",
    station_or_city: "Varanasi Junction",
    checkin_status: "ARRIVED_SAFELY",
    note_or_details: "Reached main concourse safely before sunset.",
  });
  assert.equal(checkin.is_simulated, true);

  const assist = await svc.safety.executeSafetyAction({
    workspace_id: "ws_safe",
    profile_id: p.id,
    action_type: "ASSISTANCE_REQUEST",
    assistance_category: "STATION_GUIDANCE",
    station_or_city: "Varanasi Junction",
    note_or_details: "Need platform transfer guidance for evening train.",
  });
  assert.equal((assist.record as { notification_mode: string }).notification_mode, "SIMULATED_DEMO_LOG");

  const circles = await svc.circle.listCircles({
    workspace_id: "ws_safe",
    destination: "Varanasi",
    now: new Date("2026-12-04T12:00:00.000Z"),
  });

  const report = await svc.safety.executeSafetyAction({
    workspace_id: "ws_safe",
    profile_id: p.id,
    action_type: "REPORT_CIRCLE",
    target_id: circles.circles[0].id,
    reason_category: "OFF_TOPIC",
    note_or_details: "Demo moderation test report.",
  });
  assert.equal(report.action_type, "REPORT_CIRCLE");

  const snap = repo.getSnapshotForTests();
  assert.equal(snap.checkins.length, 1);
  assert.equal(snap.assistanceRequests.length, 1);
  assert.equal(snap.reports.length, 1);
});
