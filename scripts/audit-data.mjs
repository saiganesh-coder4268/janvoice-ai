import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import Module from "node:module";

const repoRoot = process.cwd();
const require = createRequire(import.meta.url);
const ts = require(path.join(repoRoot, "node_modules", "typescript"));

// Load .env.local without printing secrets
const envPath = path.join(repoRoot, ".env.local");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

// Resolve `@/` alias to `./src/` and transpile `.ts`/`.tsx` modules
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith("@/")) {
    const target = path.join(repoRoot, "src", request.slice(2));
    return origResolve.call(this, target, parent, isMain, options);
  }
  return origResolve.call(this, request, parent, isMain, options);
};

for (const ext of [".ts", ".tsx"]) {
  require.extensions[ext] = function (mod, filename) {
    const source = fs.readFileSync(filename, "utf8");
    const result = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        esModuleInterop: true,
        jsx: ts.JsxEmit.ReactJSX,
        resolveJsonModule: true,
      },
      fileName: filename,
    });
    return mod._compile(result.outputText, filename);
  };
}

function truncateUid(uid) {
  const s = String(uid || "").trim();
  if (!s) return "(empty)";
  if (s.length <= 10) return s.slice(0, 4) + "...";
  return s.slice(0, 6) + "..." + s.slice(-3);
}

function toMs(val) {
  if (!val) return null;
  if (typeof val === "number") return Number.isFinite(val) ? val : null;
  if (val instanceof Date) return Number.isFinite(val.getTime()) ? val.getTime() : null;
  if (typeof val === "string") {
    const parsed = Date.parse(val);
    return Number.isFinite(parsed) ? parsed : null;
  }
  if (typeof val === "object") {
    if (typeof val.toMillis === "function") return val.toMillis();
    if (typeof val.seconds === "number") return val.seconds * 1000;
  }
  return null;
}

async function queryRestCollection(col) {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (!projectId || !apiKey || projectId === "janvoice-demo") {
    return { status: 0, error: "Firebase project not configured", docs: [] };
  }
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/(default)/documents/${encodeURIComponent(col)}?pageSize=300&key=${encodeURIComponent(
    apiKey
  )}`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        status: res.status,
        error: json?.error?.message || `HTTP ${res.status}`,
        docs: [],
      };
    }
    return { status: res.status, error: null, docs: json.documents || [] };
  } catch (err) {
    return {
      status: 0,
      error: err instanceof Error ? err.message : String(err),
      docs: [],
    };
  }
}

async function main() {
  const args = process.argv.slice(2);
  const writeReports = args.includes("--write-reports");
  const phaseArg = args.find((a) => a.startsWith("--phase="));
  const phase = phaseArg ? phaseArg.split("=")[1] : "after";

  const {
    fetchServerRecognitionInputs,
    fetchAccessibleUserPrefsMap,
  } = require("@/lib/recognition/serverData");
  const { evaluateCivicContributions } = require("@/lib/recognition/engine");
  const {
    isSyntheticTestUid,
    filterComplaintsForUser,
    summarizeUserComplaints,
  } = require("@/lib/recognition/userCounts");
  const {
    deduplicateComplaints,
    computeLivePlatformStats,
  } = require("@/lib/complaints/stats");

  const inputs = await fetchServerRecognitionInputs([], false);
  const prefsMap = await fetchAccessibleUserPrefsMap(inputs.complaints, null);

  const [publicProfilesRes, appreciationsRes] = await Promise.all([
    queryRestCollection("publicProfiles"),
    queryRestCollection("contributorAppreciations"),
  ]);

  const rawPublicProfiles = new Map();
  for (const docItem of publicProfilesRes.docs) {
    const id = docItem.name.split("/").pop();
    const fields = docItem.fields || {};
    const parsed = {};
    for (const [k, v] of Object.entries(fields)) {
      if ("stringValue" in v) parsed[k] = v.stringValue;
      else if ("booleanValue" in v) parsed[k] = v.booleanValue;
      else if ("nullValue" in v) parsed[k] = null;
      else parsed[k] = v;
    }
    rawPublicProfiles.set(id, parsed);
  }

  const evaluation = evaluateCivicContributions({
    complaints: inputs.complaints,
    aiAnalyses: inputs.aiAnalyses,
    votes: inputs.votes,
    appreciations: inputs.appreciations,
    userPrefsMap: prefsMap,
    dataSource: inputs.dataSource,
    timeWindow: "all",
    viewerUid: null,
    nowMs: Date.now(),
  });

  const allEntries = [
    ...(evaluation.topThree || []),
    ...(evaluation.rankedList || []),
  ];

  const deduped = deduplicateComplaints(inputs.complaints);
  const homePlatform = computeLivePlatformStats(inputs.complaints, {
    allowDemoIds: false,
    excludeSyntheticAuthors: true,
  });

  const allSeenUids = new Set();
  const realSeenUids = new Set();
  const syntheticUids = new Set();
  const rawByAuthor = new Map();

  for (const c of deduped) {
    const uid = String(c.createdBy || "").trim();
    if (!uid) continue;
    allSeenUids.add(uid);
    if (isSyntheticTestUid(uid)) syntheticUids.add(uid);
    else if (!uid.startsWith("demo_")) realSeenUids.add(uid);
    if (!rawByAuthor.has(uid)) rawByAuthor.set(uid, []);
    rawByAuthor.get(uid).push(c);
  }

  const nowMs = Date.now();
  const violations = [];

  if (publicProfilesRes.status === 403 || publicProfilesRes.error) {
    violations.push(
      `publicProfiles_unreadable: HTTP ${publicProfilesRes.status} (${publicProfilesRes.error})`
    );
  }
  if (appreciationsRes.status === 403 || appreciationsRes.error) {
    violations.push(
      `contributorAppreciations_unreadable: HTTP ${appreciationsRes.status} (${appreciationsRes.error})`
    );
  }

  const complaintsWithoutAuthor = [];
  const futureOrInvalidDates = [];
  const statusResolvedMismatches = [];

  for (const c of deduped) {
    const id = String(c.id || "");
    const author = String(c.createdBy || "").trim();
    if (!author) {
      complaintsWithoutAuthor.push(id);
    }
    const createdMs = toMs(c.createdAt);
    if (createdMs === null || createdMs > nowMs + 60_000) {
      futureOrInvalidDates.push({
        id,
        field: "createdAt",
        reason: createdMs === null ? "invalid_or_missing" : "future_date",
      });
    }
    const updatedMs = toMs(c.updatedAt);
    if (c.updatedAt !== undefined && c.updatedAt !== null) {
      if (updatedMs === null || updatedMs > nowMs + 60_000) {
        futureOrInvalidDates.push({
          id,
          field: "updatedAt",
          reason: updatedMs === null ? "invalid" : "future_date",
        });
      }
    }
    const resolvedMs = toMs(c.resolvedAt);
    if (c.resolvedAt !== undefined && c.resolvedAt !== null) {
      if (resolvedMs === null || resolvedMs > nowMs + 60_000) {
        futureOrInvalidDates.push({
          id,
          field: "resolvedAt",
          reason: resolvedMs === null ? "invalid" : "future_date",
        });
      }
    }
    const status = String(c.status || "").toLowerCase();
    if (status === "resolved" && resolvedMs === null) {
      statusResolvedMismatches.push({ id, reason: "resolved_status_missing_resolvedAt" });
    }
    if (status !== "resolved" && resolvedMs !== null) {
      statusResolvedMismatches.push({ id, reason: "non_resolved_has_resolvedAt" });
    }
    if (resolvedMs !== null && createdMs !== null && resolvedMs < createdMs - 1000) {
      statusResolvedMismatches.push({ id, reason: "resolvedAt_before_createdAt" });
    }
  }

  if (complaintsWithoutAuthor.length > 0) {
    violations.push(`complaints_without_author: ${complaintsWithoutAuthor.length}`);
  }
  if (futureOrInvalidDates.length > 0) {
    violations.push(`future_or_invalid_dates: ${futureOrInvalidDates.length}`);
  }
  if (statusResolvedMismatches.length > 0) {
    violations.push(
      `status_resolvedAt_mismatches: ${statusResolvedMismatches.length} (${statusResolvedMismatches
        .map((m) => `${m.id}:${m.reason}`)
        .join(", ")})`
    );
  }

  // Zero synthetic users & zero "Anonymous Contributor" in public output
  const syntheticInPublic = allEntries.filter((c) => isSyntheticTestUid(c.uid));
  const anonymousInPublic = allEntries.filter(
    (c) => c.displayName === "Anonymous Contributor"
  );
  const activityAnonymous = (evaluation.recentActivity || []).filter(
    (a) => a.actorName === "Anonymous Contributor" || isSyntheticTestUid(a.actorId)
  );
  if (syntheticInPublic.length > 0) {
    violations.push(`synthetic_users_in_leaderboard: ${syntheticInPublic.length}`);
  }
  if (anonymousInPublic.length > 0) {
    violations.push(`anonymous_contributor_in_leaderboard: ${anonymousInPublic.length}`);
  }
  if (activityAnonymous.length > 0) {
    violations.push(`invalid_activity_actors: ${activityAnonymous.length}`);
  }

  // Breakdown sum === score check + tie-break order verification
  const breakdownMismatches = [];
  for (const c of allEntries) {
    const b = c.dimensions || {};
    const sum =
      Number(b.baseReports || 0) +
      Number(b.completeness || 0) +
      Number(b.supportingEvidence || 0) +
      Number(b.corroboration || 0) +
      Number(b.verifiedOutcomes || 0);
    if (sum !== c.score) {
      breakdownMismatches.push(truncateUid(c.uid));
    }
  }
  if (breakdownMismatches.length > 0 || (evaluation.audit.breakdownMismatchCount || 0) > 0) {
    violations.push(`score_breakdown_mismatches: ${breakdownMismatches.length}`);
  }

  for (let i = 1; i < allEntries.length; i++) {
    const prev = allEntries[i - 1];
    const curr = allEntries[i];
    const validOrder =
      prev.score > curr.score ||
      (prev.score === curr.score && prev.resolvedReportsCount > curr.resolvedReportsCount) ||
      (prev.score === curr.score &&
        prev.resolvedReportsCount === curr.resolvedReportsCount &&
        (prev.firstReportMs ?? Number.MAX_SAFE_INTEGER) <=
          (curr.firstReportMs ?? Number.MAX_SAFE_INTEGER));
    if (!validOrder) {
      violations.push(
        `tie_break_order_violation: ${truncateUid(prev.uid)} before ${truncateUid(curr.uid)}`
      );
    }
  }

  // Cross-surface count parity check:
  // Home (computeLivePlatformStats) == Community (scopedComplaintsEvaluated)
  // Profile drawer (summarizeUserComplaints) == /my-complaints (summarizeUserComplaints)
  // Sum of per-real-user filterComplaintsForUser counts == homeStats.totalRegistered
  const homeCount = homePlatform.stats.totalRegistered;
  const communityScopedCount = evaluation.audit.scopedComplaintsEvaluated;
  let userSummarySum = 0;
  const perUserParity = [];
  for (const uid of realSeenUids) {
    const filtered = filterComplaintsForUser(inputs.complaints, uid, { isDemoSession: false });
    const summary = summarizeUserComplaints(inputs.complaints, uid, { isDemoSession: false });
    if (filtered.length !== summary.totalSubmitted) {
      violations.push(`profile_vs_my_complaints_mismatch:${truncateUid(uid)}`);
    }
    userSummarySum += summary.totalSubmitted;
    perUserParity.push({ uidTruncated: truncateUid(uid), userTotal: summary.totalSubmitted });
  }

  if (homeCount !== communityScopedCount) {
    violations.push(
      `cross_surface_parity_mismatch: home=${homeCount} != community_scoped=${communityScopedCount}`
    );
  }
  if (homeCount !== userSummarySum) {
    violations.push(
      `cross_surface_parity_mismatch: home=${homeCount} != sum_user_counts=${userSummarySum}`
    );
  }

  const eligibleSumFromUsers =
    allEntries.reduce((s, c) => s + c.eligibleReportsCount, 0) +
    allEntries.reduce((s, c) => s + c.duplicateOrIneligibleCount, 0);
  if (eligibleSumFromUsers !== communityScopedCount) {
    violations.push(
      `community_eligible_plus_excluded_mismatch: ${eligibleSumFromUsers} != scoped=${communityScopedCount}`
    );
  }

  // Duplicate users check
  const seenNames = new Map();
  const duplicateUsers = [];
  for (const [uid, prof] of rawPublicProfiles.entries()) {
    const nm = String(prof.publicName || prof.displayName || "").trim().toLowerCase();
    if (nm && nm !== "citizen" && nm !== "private contributor") {
      if (seenNames.has(nm)) {
        duplicateUsers.push([truncateUid(seenNames.get(nm)), truncateUid(uid)]);
      } else {
        seenNames.set(nm, uid);
      }
    }
  }
  if (duplicateUsers.length > 0) {
    violations.push(`duplicate_public_profiles: ${duplicateUsers.length}`);
  }

  const publicProfilesBlocked = publicProfilesRes.status === 403;
  const entryTable = allEntries.map((c) => {
    const rawProf = rawPublicProfiles.get(c.uid);
    const authorComplaints = rawByAuthor.get(c.uid) || [];
    const userSummary = summarizeUserComplaints(inputs.complaints, c.uid);
    return {
      rank: c.rank,
      isTiedRank: Boolean(c.isTiedRank),
      uidTruncated: truncateUid(c.uid),
      hasPublicProfileDoc: publicProfilesBlocked ? "unknown (REST 403)" : Boolean(rawProf),
      displayNameInUI: c.displayName,
      displayMode: c.displayMode || (rawProf && rawProf.displayMode) || "unset",
      isPrivateContributor: Boolean(c.isPrivateContributor),
      hasAvatar: Boolean(c.avatarId),
      evalComplaints: c.eligibleReportsCount,
      userSummaryComplaints: userSummary.totalSubmitted,
      rawComplaints: authorComplaints.length,
      ward: c.primaryWards?.[0] || "unknown",
      synthetic: isSyntheticTestUid(c.uid),
      score: c.score,
      breakdown: c.dimensions,
    };
  });

  const result = {
    generatedAt: new Date().toISOString(),
    phase,
    dataSource: inputs.dataSource,
    passed: violations.length === 0,
    violations,
    totals: {
      rawComplaintsCount: inputs.complaints.length,
      dedupedComplaintsCount: deduped.length,
      homeEligibleCount: homeCount,
      communityScopedCount,
      communityEligibleScoredCount: evaluation.audit.eligibleComplaints,
      userSummarySumAcrossRealUsers: userSummarySum,
      distinctRealUsersObserved: realSeenUids.size,
      distinctSyntheticUsersExcluded: syntheticUids.size,
      leaderboardEntriesCount: entryTable.length,
      anonymousContributorCount: anonymousInPublic.length,
      publicProfilesHttpStatus: publicProfilesRes.status,
      appreciationsHttpStatus: appreciationsRes.status,
    },
    anomalies: {
      complaintsWithoutAuthorCount: complaintsWithoutAuthor.length,
      futureOrInvalidDatesCount: futureOrInvalidDates.length,
      statusResolvedMismatches,
      duplicateUsersCount: duplicateUsers.length,
      breakdownMismatchesCount: breakdownMismatches.length,
    },
    perUserParity,
    leaderboardEntries: entryTable,
  };

  if (writeReports) {
    const reportsDir = path.join(repoRoot, "reports");
    fs.mkdirSync(reportsDir, { recursive: true });
    fs.writeFileSync(
      path.join(reportsDir, `community-audit-${phase}.json`),
      JSON.stringify(result, null, 2),
      "utf8"
    );

    const mdLines = [
      `# JanVoice Community & Data Integrity Audit (${phase})`,
      "",
      `- **Generated:** ${result.generatedAt}`,
      `- **Data Source:** \`${result.dataSource}\``,
      `- **Audit Result:** ${result.passed ? "PASS (0 violations)" : `FAIL (${violations.length} violations)`}`,
      `- **Cross-Surface Parity:** Home \`${homeCount}\` == Community Scoped \`${communityScopedCount}\` == User Summary Sum \`${userSummarySum}\``,
      `- **\`publicProfiles\` HTTP Status:** ${publicProfilesRes.status} (${publicProfilesRes.error || "ok"})`,
      `- **\`contributorAppreciations\` HTTP Status:** ${appreciationsRes.status} (${appreciationsRes.error || "ok"})`,
      `- **\`Anonymous Contributor\` Count:** ${anonymousInPublic.length}`,
      "",
      "## Leaderboard Entries Table",
      "",
      "| Rank | UID (Truncated) | `publicProfiles` | Displayed Identity | `displayMode` | Eval / User Complaints | Ward | Synthetic | Score | Breakdown OK |",
      "| ---: | --- | :---: | --- | --- | :---: | --- | :---: | ---: | :---: |",
    ];

    for (const e of entryTable) {
      const b = e.breakdown || {};
      const ok =
        Number(b.baseReports || 0) +
          Number(b.completeness || 0) +
          Number(b.supportingEvidence || 0) +
          Number(b.corroboration || 0) +
          Number(b.verifiedOutcomes || 0) ===
        e.score;
      mdLines.push(
        `| #${e.rank}${e.isTiedRank ? " (tied)" : ""} | \`${e.uidTruncated}\` | ${e.hasPublicProfileDoc} | ${e.displayNameInUI} | ${e.displayMode} | ${e.evalComplaints} / ${e.userSummaryComplaints} (raw ${e.rawComplaints}) | ${e.ward} | ${e.synthetic ? "yes" : "no"} | ${e.score} | ${ok ? "yes" : "NO"} |`
      );
    }

    mdLines.push("", "## Violations / Integrity Findings", "");
    if (violations.length === 0) {
      mdLines.push("- None");
    } else {
      for (const v of violations) mdLines.push(`- ${v}`);
    }
    mdLines.push("");

    fs.writeFileSync(
      path.join(reportsDir, `community-audit-${phase}.md`),
      mdLines.join("\n"),
      "utf8"
    );
  }

  console.log("=== JanVoice Data & Community Integrity Audit ===");
  console.log(
    JSON.stringify(
      {
        passed: result.passed,
        totals: result.totals,
        anomalies: result.anomalies,
        violations: result.violations,
        entries: entryTable.map((e) => ({
          rank: e.rank,
          uid: e.uidTruncated,
          name: e.displayNameInUI,
          ward: e.ward,
          score: e.score,
          eval: e.evalComplaints,
          userTotal: e.userSummaryComplaints,
        })),
      },
      null,
      2
    )
  );

  process.exit(violations.length === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error("audit-data failed:", err);
  process.exit(1);
});
