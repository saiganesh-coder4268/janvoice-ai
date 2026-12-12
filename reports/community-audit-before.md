# JanVoice Community & Recognition Read-Only Audit (Before)

- **Generated:** 2026-12-12T18:34:43.289Z
- **Data Source:** `firestore`
- **Raw / Deduped / Platform-Eligible Complaints:** 20 / 20 / 13
- **Distinct Users Observed (public collections):** 9 total (5 real, 4 synthetic test UIDs excluded)
- **`users` Collection Access:** HTTP 403 (Missing or insufficient permissions.) — cannot count private user docs without admin SDK
- **`publicProfiles` Collection Access:** HTTP 403 (Missing or insufficient permissions.), readable docs: 0
- **`contributorAppreciations` Collection Access:** HTTP 403 (Missing or insufficient permissions.)
- **Users Lacking Public Profile:** unknown (publicProfiles HTTP 403)
- **Leaderboard Entries Shown:** 5 (5 showing `Anonymous Contributor`)

## Leaderboard Entries Table

| Rank | UID (Truncated) | `publicProfiles` Exists | Current UI Name | `displayName` Source | `displayMode` | Eval / User Complaints | Ward | Synthetic | Score | Breakdown OK | Reason UI Shows `Anonymous Contributor` |
| ---: | --- | :---: | --- | --- | --- | :---: | --- | :---: | ---: | :---: | --- |
| 1 | `Ozg8uJ...kp1` | unknown (REST 403) | Anonymous Contributor | unreadable (publicProfiles returned 403) + no complaint.authorName | unreadable (publicProfiles returned 403) | 4 / 5 (raw 5) | Ward 2 | no | 130 | yes | Live Firestore returned 403 on `publicProfiles` (deploy pending or auth-gated) AND complaints have no authorName; fetchAccessibleUserPrefsMap falls back to `{}` -> engine.ts:resolveDisplayIdentity returns 'Anonymous Contributor' |
| 2 | `WaLPGZ...fI2` | unknown (REST 403) | Anonymous Contributor | unreadable (publicProfiles returned 403) + no complaint.authorName | unreadable (publicProfiles returned 403) | 2 / 2 (raw 2) | unknown | no | 60 | yes | Live Firestore returned 403 on `publicProfiles` (deploy pending or auth-gated) AND complaints have no authorName; fetchAccessibleUserPrefsMap falls back to `{}` -> engine.ts:resolveDisplayIdentity returns 'Anonymous Contributor' |
| 3 | `ehaNwr...lQ2` | unknown (REST 403) | Anonymous Contributor | unreadable (publicProfiles returned 403) + no complaint.authorName | unreadable (publicProfiles returned 403) | 1 / 2 (raw 2) | Ward 2 | no | 35 | yes | Live Firestore returned 403 on `publicProfiles` (deploy pending or auth-gated) AND complaints have no authorName; fetchAccessibleUserPrefsMap falls back to `{}` -> engine.ts:resolveDisplayIdentity returns 'Anonymous Contributor' |
| 4 | `Xj0wAl...Jq1` | unknown (REST 403) | Anonymous Contributor | unreadable (publicProfiles returned 403) + no complaint.authorName | unreadable (publicProfiles returned 403) | 2 / 3 (raw 3) | Ward 2 | no | 35 | yes | Live Firestore returned 403 on `publicProfiles` (deploy pending or auth-gated) AND complaints have no authorName; fetchAccessibleUserPrefsMap falls back to `{}` -> engine.ts:resolveDisplayIdentity returns 'Anonymous Contributor' |
| 5 | `XFuujp...X03` | unknown (REST 403) | Anonymous Contributor | unreadable (publicProfiles returned 403) + no complaint.authorName | unreadable (publicProfiles returned 403) | 1 / 1 (raw 1) | Ward 2 | no | 30 | yes | Live Firestore returned 403 on `publicProfiles` (deploy pending or auth-gated) AND complaints have no authorName; fetchAccessibleUserPrefsMap falls back to `{}` -> engine.ts:resolveDisplayIdentity returns 'Anonymous Contributor' |

## Key Root-Cause Findings

1. **Every real contributor currently renders as `Anonymous Contributor`** (`5 / 5` entries): `fetchAccessibleUserPrefsMap` gets permission denied (`403`) reading `publicProfiles` from live Firestore (undeployed rules / unauthenticated block) and complaints lack `authorName`, so `engine.ts:resolveDisplayIdentity` returns `"Anonymous Contributor"` for everyone.
2. **Eligible vs User Complaints Parity Difference (`10` vs `13`)**: `engine.audit` shows `scopedComplaintsEvaluated: 13`, `eligibleComplaints: 10`, `excludedDuplicateOrIncomplete: 3` (near-duplicate/short-description exclusions in recognition engine vs `summarizeUserComplaints` showing all `13` non-synthetic complaints).
3. **Score Tie at 35 Points**: Two contributors (`ehaNwr...` with 1 resolved report and `Xj0wAl...` with 2 unresolved reports) tie at `score: 35`; current engine assigns rank `3` and `4` using evidence tie-break rather than `(score, resolvedReportsCount, earliestFirstReportMs)`.
4. **Status / `resolvedAt` Mismatches**: `4` complaints in Firestore have `status: "resolved"` without a `resolvedAt` timestamp.

## Integrity Anomaly Checks

- **Complaints without author (`createdBy`):** 0
- **Future or invalid dates:** 0
- **Status / `resolvedAt` mismatches:** 4 -> `[{"id":"UK5lu8J63KX0RBIUJNWA","status":"resolved","reason":"resolved_status_missing_resolvedAt"},{"id":"GA4O7sXX845qX8jxQgnT","status":"resolved","reason":"resolved_status_missing_resolvedAt"},{"id":"7udhyRXIfrkPaZBlqqun","status":"resolved","reason":"resolved_status_missing_resolvedAt"},{"id":"gtY8Lvcezbg0VMjvL23M","status":"resolved","reason":"resolved_status_missing_resolvedAt"}]`
- **Duplicate users detected:** 0
- **Score breakdown mismatches:** 0
- **Tied scores on leaderboard:** [{"score":35,"contributors":[{"uidTruncated":"ehaNwr...lQ2","rank":3,"resolvedReportsCount":1,"evidenceReportsCount":0},{"uidTruncated":"Xj0wAl...Jq1","rank":4,"resolvedReportsCount":0,"evidenceReportsCount":1}]}]
