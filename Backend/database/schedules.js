import { randomUUID } from "node:crypto";
import db from "./database.js";

function normalizeIntervalMinutes(val) {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0.5) return 5;
  return Math.min(Math.round(num * 100) / 100, 10080); // max 7 days
}

function normalizeTimeOfDay(val) {
  const raw = String(val || "09:00").trim();
  const match = raw.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return "09:00";
  const hh = Math.min(23, Math.max(0, Number(match[1])));
  const mm = Math.min(59, Math.max(0, Number(match[2])));
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

function computeNextRunAt({
  scheduleType = "interval",
  intervalMinutes = 5,
  timeOfDay = "09:00",
  fromDate = new Date(),
} = {}) {
  const base = fromDate instanceof Date ? new Date(fromDate.getTime()) : new Date();
  if (scheduleType === "daily" || scheduleType === "weekly" || scheduleType === "monthly") {
    const [hh, mm] = normalizeTimeOfDay(timeOfDay).split(":").map(Number);
    const next = new Date(base.getTime());
    next.setHours(hh, mm, 0, 0);
    if (next.getTime() <= base.getTime()) {
      if (scheduleType === "weekly") {
        next.setDate(next.getDate() + 7);
      } else if (scheduleType === "monthly") {
        next.setMonth(next.getMonth() + 1);
      } else {
        next.setDate(next.getDate() + 1);
      }
    }
    return next.toISOString();
  }

  const mins = normalizeIntervalMinutes(intervalMinutes);
  return new Date(base.getTime() + mins * 60 * 1000).toISOString();
}

function mapScheduleRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    user_id: row.user_id,
    workflow_id: row.workflow_id,
    workflow_name: row.workflow_name || null,
    enabled: Boolean(row.enabled),
    schedule_type: row.schedule_type,
    interval_minutes: Number(row.interval_minutes),
    time_of_day: row.time_of_day,
    last_run_at: row.last_run_at,
    next_run_at: row.next_run_at,
    last_status: row.last_status,
    last_error: row.last_error,
    paused_reason: row.paused_reason,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function getScheduleByWorkflow(workflowId, userId) {
  if (!workflowId || !userId) return null;
  const row = db
    .prepare(
      `
      SELECT s.*, w.name AS workflow_name
      FROM schedules s
      LEFT JOIN workflows w ON w.id = s.workflow_id AND w.user_id = s.user_id
      WHERE s.workflow_id = ? AND s.user_id = ?
    `,
    )
    .get(String(workflowId), String(userId));
  return mapScheduleRow(row);
}

function getUserSchedules(userId) {
  if (!userId) return [];
  const rows = db
    .prepare(
      `
      SELECT s.*, w.name AS workflow_name
      FROM schedules s
      INNER JOIN workflows w ON w.id = s.workflow_id AND w.user_id = s.user_id
      WHERE s.user_id = ?
      ORDER BY s.updated_at DESC
    `,
    )
    .all(String(userId));
  return rows.map(mapScheduleRow);
}

function upsertSchedule({
  userId,
  workflowId,
  enabled = true,
  scheduleType = "interval",
  intervalMinutes = 5,
  timeOfDay = "09:00",
}) {
  if (!userId || !workflowId) return null;

  const cleanType = ["interval", "daily", "weekly", "monthly"].includes(
    String(scheduleType).toLowerCase(),
  )
    ? String(scheduleType).toLowerCase()
    : "interval";
  const cleanInterval = normalizeIntervalMinutes(intervalMinutes);
  const cleanTime = normalizeTimeOfDay(timeOfDay);
  const cleanEnabled = enabled ? 1 : 0;
  const nextRunAt = cleanEnabled
    ? computeNextRunAt({
        scheduleType: cleanType,
        intervalMinutes: cleanInterval,
        timeOfDay: cleanTime,
      })
    : null;

  const id = randomUUID();
  db.prepare(
    `
    INSERT INTO schedules (
      id, user_id, workflow_id, enabled, schedule_type, interval_minutes,
      time_of_day, next_run_at, paused_reason, updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, CURRENT_TIMESTAMP)
    ON CONFLICT(user_id, workflow_id) DO UPDATE SET
      enabled = excluded.enabled,
      schedule_type = excluded.schedule_type,
      interval_minutes = excluded.interval_minutes,
      time_of_day = excluded.time_of_day,
      next_run_at = excluded.next_run_at,
      paused_reason = CASE WHEN excluded.enabled = 1 THEN NULL ELSE schedules.paused_reason END,
      updated_at = CURRENT_TIMESTAMP
  `,
  ).run(
    id,
    String(userId),
    String(workflowId),
    cleanEnabled,
    cleanType,
    cleanInterval,
    cleanTime,
    nextRunAt,
  );

  return getScheduleByWorkflow(workflowId, userId);
}

function recordScheduleRunResult(
  workflowId,
  userId,
  { status, errorMessage = null, pausedReason = null, autoDisable = false } = {},
) {
  if (!workflowId || !userId) return null;
  const existing = getScheduleByWorkflow(workflowId, userId);
  if (!existing) return null;

  const nextEnabled = autoDisable ? 0 : existing.enabled ? 1 : 0;
  const nowIso = new Date().toISOString();
  const nextRunAt = nextEnabled
    ? computeNextRunAt({
        scheduleType: existing.schedule_type,
        intervalMinutes: existing.interval_minutes,
        timeOfDay: existing.time_of_day,
      })
    : null;

  db.prepare(
    `
    UPDATE schedules
    SET enabled = ?,
        last_run_at = ?,
        next_run_at = ?,
        last_status = ?,
        last_error = ?,
        paused_reason = ?,
        updated_at = CURRENT_TIMESTAMP
    WHERE workflow_id = ? AND user_id = ?
  `,
  ).run(
    nextEnabled,
    nowIso,
    nextRunAt,
    String(status || "success"),
    errorMessage ? String(errorMessage) : null,
    pausedReason ? String(pausedReason) : null,
    String(workflowId),
    String(userId),
  );

  return getScheduleByWorkflow(workflowId, userId);
}

function resumeSchedule(workflowId, userId) {
  if (!workflowId || !userId) return null;
  const existing = getScheduleByWorkflow(workflowId, userId);
  if (!existing) return null;

  const nextRunAt = computeNextRunAt({
    scheduleType: existing.schedule_type,
    intervalMinutes: existing.interval_minutes,
    timeOfDay: existing.time_of_day,
  });

  db.prepare(
    `
    UPDATE schedules
    SET enabled = 1,
        paused_reason = NULL,
        last_error = NULL,
        next_run_at = ?,
        updated_at = CURRENT_TIMESTAMP
    WHERE workflow_id = ? AND user_id = ?
  `,
  ).run(nextRunAt, String(workflowId), String(userId));

  return getScheduleByWorkflow(workflowId, userId);
}

function deleteSchedule(workflowId, userId) {
  if (!workflowId || !userId) return { changes: 0 };
  return db
    .prepare(
      `
      DELETE FROM schedules
      WHERE workflow_id = ? AND user_id = ?
    `,
    )
    .run(String(workflowId), String(userId));
}

export {
  computeNextRunAt,
  getScheduleByWorkflow,
  getUserSchedules,
  upsertSchedule,
  recordScheduleRunResult,
  resumeSchedule,
  deleteSchedule,
};
