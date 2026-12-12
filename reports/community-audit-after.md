# JanVoice Community & Data Integrity Audit (after)

- **Generated:** 2026-12-12T18:54:40.204Z
- **Data Source:** `firestore`
- **Audit Result:** FAIL (3 violations)
- **Cross-Surface Parity:** Home `13` == Community Scoped `13` == User Summary Sum `13`
- **`publicProfiles` HTTP Status:** 403 (Missing or insufficient permissions.)
- **`contributorAppreciations` HTTP Status:** 403 (Missing or insufficient permissions.)
- **`Anonymous Contributor` Count:** 0

## Leaderboard Entries Table

| Rank | UID (Truncated) | `publicProfiles` | Displayed Identity | `displayMode` | Eval / User Complaints | Ward | Synthetic | Score | Breakdown OK |
| ---: | --- | :---: | --- | --- | :---: | --- | :---: | ---: | :---: |
| #1 | `Ozg8uJ...kp1` | unknown (REST 403) | Neighbour · Ward 2 | unset | 4 / 5 (raw 5) | Ward 2 | no | 130 | yes |
| #2 | `WaLPGZ...fI2` | unknown (REST 403) | Contributor | unset | 2 / 2 (raw 2) | unknown | no | 60 | yes |
| #3 | `ehaNwr...lQ2` | unknown (REST 403) | Neighbour · Ward 2 | unset | 1 / 2 (raw 2) | Ward 2 | no | 35 | yes |
| #4 | `Xj0wAl...Jq1` | unknown (REST 403) | Neighbour · Ward 2 | unset | 2 / 3 (raw 3) | Ward 2 | no | 35 | yes |
| #5 | `XFuujp...X03` | unknown (REST 403) | Neighbour · Ward 2 | unset | 1 / 1 (raw 1) | Ward 2 | no | 30 | yes |

## Violations / Integrity Findings

- publicProfiles_unreadable: HTTP 403 (Missing or insufficient permissions.)
- contributorAppreciations_unreadable: HTTP 403 (Missing or insufficient permissions.)
- status_resolvedAt_mismatches: 4 (UK5lu8J63KX0RBIUJNWA:resolved_status_missing_resolvedAt, GA4O7sXX845qX8jxQgnT:resolved_status_missing_resolvedAt, 7udhyRXIfrkPaZBlqqun:resolved_status_missing_resolvedAt, gtY8Lvcezbg0VMjvL23M:resolved_status_missing_resolvedAt)
