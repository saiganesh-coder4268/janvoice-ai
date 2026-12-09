"use client";

import * as THREE from "three";
import type { TranslationDictionary } from "@/lib/i18n/types";

type StoryV3Copy = TranslationDictionary["howItWorksV3"];

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const probe = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(probe).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = probe;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export interface StoryCanvasScreensRig {
  phoneTexture: THREE.CanvasTexture;
  understandingTexture: THREE.CanvasTexture;
  monitorTexture: THREE.CanvasTexture;
  resolutionTexture: THREE.CanvasTexture;
  shopInteriorTexture: THREE.CanvasTexture;
  setCopy: (copy: StoryV3Copy) => void;
  updatePhoneMode: (mode: "voice" | "resolved", elapsed: number, waveStrength: number, tapProgress?: number) => void;
  updateUnderstandingProgress: (localT: number) => void;
  updateMonitorScroll: (localT: number) => void;
  updateResolutionProgress: (localT: number) => void;
  dispose: () => void;
}

/**
 * High-DPI CanvasTexture painter rendering real localized (`EN`/`TE`/`HI`)
 * JanVoice UI screens onto in-world hardware meshes (`Kate's 3D phone`, `AI plate`,
 * `27" municipal desk monitor`, and `street resolution evidence display`).
 */
export function createStoryCanvasScreens(initialCopy: StoryV3Copy): StoryCanvasScreensRig {
  let copy = initialCopy;
  let lastPhoneKey = "";
  let lastUnderKey = "";
  let lastMonKey = "";
  let lastResKey = "";

  // 1. Phone Canvas (`512x1024`)
  const phoneCanvas = document.createElement("canvas");
  phoneCanvas.width = 512;
  phoneCanvas.height = 1024;
  const phoneCtx = phoneCanvas.getContext("2d")!;
  const phoneTexture = new THREE.CanvasTexture(phoneCanvas);
  phoneTexture.colorSpace = THREE.SRGBColorSpace;
  phoneTexture.anisotropy = 4;

  // 2. AI Understanding Frosted Plate (`1024x640`)
  const underCanvas = document.createElement("canvas");
  underCanvas.width = 1024;
  underCanvas.height = 640;
  const underCtx = underCanvas.getContext("2d")!;
  const understandingTexture = new THREE.CanvasTexture(underCanvas);
  understandingTexture.colorSpace = THREE.SRGBColorSpace;
  understandingTexture.anisotropy = 4;

  // 3. Authority Monitor Screen (`1280x720`)
  const monCanvas = document.createElement("canvas");
  monCanvas.width = 1280;
  monCanvas.height = 720;
  const monCtx = monCanvas.getContext("2d")!;
  const monitorTexture = new THREE.CanvasTexture(monCanvas);
  monitorTexture.colorSpace = THREE.SRGBColorSpace;
  monitorTexture.anisotropy = 4;

  // 4. Resolution Evidence & Timeline Screen (`1024x576`)
  const resCanvas = document.createElement("canvas");
  resCanvas.width = 1024;
  resCanvas.height = 576;
  const resCtx = resCanvas.getContext("2d")!;
  const resolutionTexture = new THREE.CanvasTexture(resCanvas);
  resolutionTexture.colorSpace = THREE.SRGBColorSpace;
  resolutionTexture.anisotropy = 4;

  // 5. Warm Storefront Interior Window Texture (`512x512` painted once)
  const shopCanvas = document.createElement("canvas");
  shopCanvas.width = 512;
  shopCanvas.height = 512;
  const shopCtx = shopCanvas.getContext("2d")!;
  const shopGrad = shopCtx.createLinearGradient(0, 0, 0, 512);
  shopGrad.addColorStop(0, "#3a2515");
  shopGrad.addColorStop(0.35, "#a66d3f");
  shopGrad.addColorStop(0.75, "#e6ad70");
  shopGrad.addColorStop(1, "#2a1e18");
  shopCtx.fillStyle = shopGrad;
  shopCtx.fillRect(0, 0, 512, 512);
  // Warm interior pendant pools & vertical mullions
  for (const px of [128, 256, 384]) {
    const g = shopCtx.createRadialGradient(px, 130, 8, px, 130, 120);
    g.addColorStop(0, "rgba(255,236,195,0.92)");
    g.addColorStop(0.45, "rgba(244,180,104,0.38)");
    g.addColorStop(1, "rgba(60,36,20,0)");
    shopCtx.fillStyle = g;
    shopCtx.fillRect(px - 120, 10, 240, 240);
  }
  shopCtx.fillStyle = "rgba(24,18,16,0.52)";
  shopCtx.fillRect(0, 340, 512, 16);
  shopCtx.fillRect(0, 415, 512, 97);
  shopCtx.fillStyle = "#18202c";
  shopCtx.fillRect(166, 0, 12, 512);
  shopCtx.fillRect(334, 0, 12, 512);
  const shopInteriorTexture = new THREE.CanvasTexture(shopCanvas);
  shopInteriorTexture.colorSpace = THREE.SRGBColorSpace;

  // Preload before/after verification photos if running in browser
  let beforeImg: HTMLImageElement | null = null;
  let afterImg: HTMLImageElement | null = null;
  if (typeof Image !== "undefined") {
    const b = new Image();
    b.onload = () => {
      beforeImg = b;
      lastResKey = "";
    };
    b.src = "/before-pothole.jpg";

    const a = new Image();
    a.onload = () => {
      afterImg = a;
      lastResKey = "";
    };
    a.src = "/after-pothole.jpg";
  }

  const paintPhone = (mode: "voice" | "resolved", waveSeed: number, waveStrength: number, tapProgress = 0) => {
    const submitted = tapProgress >= 0.68;
    const pressing = tapProgress > 0.25 && tapProgress < 0.68;
    const key = `${mode}-${Math.round(waveSeed * 4)}-${Math.round(waveStrength * 6)}-${submitted ? 2 : pressing ? 1 : 0}-${copy.voiceUi.submitReport}`;
    if (key === lastPhoneKey) return;
    lastPhoneKey = key;

    const c = phoneCtx;
    c.clearRect(0, 0, 512, 1024);

    if (mode === "voice") {
      const bg = c.createLinearGradient(0, 0, 0, 1024);
      bg.addColorStop(0, "#0b1426");
      bg.addColorStop(1, "#0f172a");
      c.fillStyle = bg;
      roundRect(c, 0, 0, 512, 1024, 54);
      c.fill();

      // Status bar & JanVoice brand header
      c.fillStyle = "#2563EB";
      roundRect(c, 36, 70, 440, 86, 22);
      c.fill();
      c.fillStyle = "#ffffff";
      c.font = "700 28px system-ui, sans-serif";
      c.fillText("JanVoice", 60, 122);
      c.fillStyle = "#dbeafe";
      c.font = "600 20px monospace";
      c.fillText(copy.voiceUi.listening.toUpperCase(), 240, 121);

      // Voice Waveform Bars
      c.fillStyle = "#16223a";
      roundRect(c, 36, 184, 440, 190, 24);
      c.fill();
      const bars = 20;
      for (let i = 0; i < bars; i++) {
        const amp =
          0.25 +
          Math.abs(Math.sin(waveSeed * 2.4 + i * 0.68)) * 0.65 * Math.max(0.25, waveStrength);
        const bh = Math.round(amp * 124);
        const bx = 66 + i * 19;
        const by = 279 - bh / 2;
        c.fillStyle = i % 3 === 0 ? "#60a5fa" : "#2563EB";
        roundRect(c, bx, by, 10, bh, 5);
        c.fill();
      }

      // Live Telugu & Translated Transcript
      c.fillStyle = "#111c32";
      roundRect(c, 36, 404, 440, 320, 24);
      c.fill();
      c.strokeStyle = "rgba(59,130,246,0.45)";
      c.lineWidth = 2;
      c.stroke();

      c.fillStyle = "#7dd3fc";
      c.font = "600 24px system-ui, sans-serif";
      wrapLines(c, copy.voiceUi.recordedSampleTe, 390)
        .slice(0, 3)
        .forEach((ln, idx) => c.fillText(ln, 60, 460 + idx * 36));

      c.fillStyle = "#e2e8f0";
      c.font = "500 24px system-ui, sans-serif";
      wrapLines(c, copy.voiceUi.translatedSample, 390)
        .slice(0, 3)
        .forEach((ln, idx) => c.fillText(ln, 60, 602 + idx * 34));

      // Location Chip
      c.fillStyle = "#17253d";
      roundRect(c, 36, 754, 440, 74, 18);
      c.fill();
      c.fillStyle = "#60a5fa";
      c.beginPath();
      c.arc(72, 791, 10, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#cbd5e1";
      c.font = "600 22px system-ui, sans-serif";
      c.fillText(copy.voiceUi.attachLocation, 96, 799);

      // Submit Action Button (visual tap + submitted confirmation state synced with citizen thumb tap)
      if (submitted) {
        c.fillStyle = "#16a34a";
        roundRect(c, 36, 862, 440, 86, 43);
        c.fill();
        c.fillStyle = "#ffffff";
        c.font = "700 26px system-ui, sans-serif";
        c.textAlign = "center";
        c.fillText(`✓  ${copy.voiceUi.submittedToast}`, 256, 914);
        c.textAlign = "left";
      } else {
        if (pressing) {
          c.fillStyle = "rgba(96,165,250,0.34)";
          roundRect(c, 28, 854, 456, 102, 50);
          c.fill();
        }
        c.fillStyle = pressing ? "#1d4ed8" : "#2563EB";
        roundRect(c, 36, pressing ? 865 : 862, 440, pressing ? 80 : 86, 43);
        c.fill();
        c.fillStyle = "#ffffff";
        c.font = "700 27px system-ui, sans-serif";
        c.textAlign = "center";
        c.fillText(copy.voiceUi.submitReport, 256, pressing ? 915 : 914);
        c.textAlign = "left";
      }
    } else {
      // Morning Scene 06 Resolved Notification UI
      const bg = c.createLinearGradient(0, 0, 0, 1024);
      bg.addColorStop(0, "#f8fafc");
      bg.addColorStop(1, "#e2e8f0");
      c.fillStyle = bg;
      roundRect(c, 0, 0, 512, 1024, 54);
      c.fill();

      // Resolved Notification Card
      c.fillStyle = "#ffffff";
      roundRect(c, 32, 110, 448, 430, 30);
      c.fill();
      c.strokeStyle = "#cbd5e1";
      c.lineWidth = 3;
      c.stroke();

      c.fillStyle = "#00FF40";
      c.beginPath();
      c.arc(82, 174, 20, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#0f172a";
      c.font = "700 25px system-ui, sans-serif";
      wrapLines(c, copy.notificationUi.toastTitle, 310)
        .slice(0, 2)
        .forEach((ln, idx) => c.fillText(ln, 120, 172 + idx * 30));

      c.fillStyle = "#334155";
      c.font = "500 23px system-ui, sans-serif";
      wrapLines(c, copy.notificationUi.toastBody, 388)
        .slice(0, 4)
        .forEach((ln, idx) => c.fillText(ln, 62, 248 + idx * 34));

      c.fillStyle = "#dcfce7";
      roundRect(c, 62, 430, 388, 72, 18);
      c.fill();
      c.fillStyle = "#166534";
      c.font = "700 22px monospace";
      c.fillText(`✓ #JV-2048 • ${copy.notificationUi.afterLabel}`, 88, 474);

      if (afterImg) {
        c.save();
        roundRect(c, 32, 576, 448, 320, 26);
        c.clip();
        c.drawImage(afterImg, 32, 576, 448, 320);
        c.restore();
      }
    }

    phoneTexture.needsUpdate = true;
  };

  const paintUnderstanding = (localT: number) => {
    const step = Math.round(localT * 8);
    const key = `${step}-${copy.understandingUi.sampleCategory}`;
    if (key === lastUnderKey) return;
    lastUnderKey = key;

    const c = underCtx;
    c.clearRect(0, 0, 1024, 640);

    c.fillStyle = "rgba(10, 17, 30, 0.94)";
    roundRect(c, 16, 16, 992, 608, 30);
    c.fill();
    c.strokeStyle = "#2563EB";
    c.lineWidth = 4;
    c.stroke();

    // Header
    c.fillStyle = "#2563EB";
    c.font = "700 22px monospace";
    c.fillText("JANVOICE AI • STRUCTURED EXTRACTION", 56, 74);

    // Priority gauge top right
    c.fillStyle = "#450a0a";
    roundRect(c, 748, 44, 224, 64, 16);
    c.fill();
    c.strokeStyle = "#FF003C";
    c.lineWidth = 2;
    c.stroke();
    c.fillStyle = "#FF003C";
    c.font = "700 26px monospace";
    c.fillText("SCORE 91", 784, 86);

    const rows: Array<[string, string, string]> = [
      [copy.understandingUi.categoryLabel, copy.understandingUi.sampleCategory, "#60a5fa"],
      [copy.understandingUi.summaryLabel, copy.understandingUi.sampleSummary, "#f8fafc"],
      [copy.understandingUi.locationLabel, copy.understandingUi.sampleLocation, "#cbd5e1"],
      [copy.understandingUi.severityLabel, copy.understandingUi.sampleSeverity, "#FF003C"],
    ];

    rows.forEach(([label, val, col], idx) => {
      const ry = 138 + idx * 116;
      c.fillStyle = "rgba(22, 33, 56, 0.9)";
      roundRect(c, 52, ry, 920, 96, 16);
      c.fill();

      c.fillStyle = "#94a3b8";
      c.font = "700 20px monospace";
      c.fillText(label.toUpperCase(), 80, ry + 36);

      c.fillStyle = col;
      c.font = "600 27px system-ui, sans-serif";
      c.fillText(val, 80, ry + 75);
    });

    understandingTexture.needsUpdate = true;
  };

  const paintMonitor = (localT: number) => {
    const activeRow = localT > 0.55 ? 0 : 0;
    const key = `${activeRow}-${copy.deskUi.workspaceLabel}`;
    if (key === lastMonKey) return;
    lastMonKey = key;

    const c = monCtx;
    c.fillStyle = "#0b1324";
    c.fillRect(0, 0, 1280, 720);

    // Top console toolbar
    c.fillStyle = "#111c34";
    c.fillRect(0, 0, 1280, 88);
    c.fillStyle = "#2563EB";
    c.beginPath();
    c.arc(54, 44, 14, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#f8fafc";
    c.font = "700 30px system-ui, sans-serif";
    c.fillText(copy.deskUi.workspaceLabel, 86, 54);

    // 3 ranked civic queue rows
    const queue = [
      {
        title: copy.understandingUi.sampleSummary,
        meta: `${copy.understandingUi.sampleCategory} • #JV-2048 • 14 ${copy.deskUi.groupedReportsSuffix}`,
        score: "91",
        color: "#FF003C",
        bg: "rgba(255,0,60,0.16)",
      },
      {
        title: copy.deskUi.row2Title,
        meta: `${copy.deskUi.row2Category} • #JV-2041`,
        score: "74",
        color: "#FF9D00",
        bg: "rgba(255,157,0,0.14)",
      },
      {
        title: copy.deskUi.row3Title,
        meta: `${copy.deskUi.row3Category} • #JV-2036`,
        score: "58",
        color: "#A855F7",
        bg: "rgba(168,85,247,0.14)",
      },
    ];

    queue.forEach((item, idx) => {
      const y = 122 + idx * 172;
      c.fillStyle = idx === 0 ? "#182848" : "#121d36";
      roundRect(c, 42, y, 1196, 148, 20);
      c.fill();
      c.strokeStyle = idx === 0 ? "#2563EB" : "#22314f";
      c.lineWidth = idx === 0 ? 4 : 2;
      c.stroke();

      c.fillStyle = item.color;
      roundRect(c, 42, y + 18, 8, 112, 4);
      c.fill();

      c.fillStyle = "#ffffff";
      c.font = "700 30px system-ui, sans-serif";
      c.fillText(item.title, 78, y + 58);

      c.fillStyle = "#94a3b8";
      c.font = "500 22px system-ui, sans-serif";
      c.fillText(item.meta, 78, y + 106);

      // Score Pill
      c.fillStyle = item.bg;
      roundRect(c, 1020, y + 36, 186, 76, 16);
      c.fill();
      c.fillStyle = item.color;
      c.font = "700 28px monospace";
      c.textAlign = "center";
      c.fillText(`${copy.deskUi.priorityLabel} ${item.score}`, 1113, y + 83);
      c.textAlign = "left";
    });

    monitorTexture.needsUpdate = true;
  };

  const paintResolution = (localT: number) => {
    const step = Math.round(localT * 6);
    const key = `${step}-${!!beforeImg}-${!!afterImg}-${copy.actionUi.trackingLabel}`;
    if (key === lastResKey) return;
    lastResKey = key;

    const c = resCtx;
    c.fillStyle = "rgba(11, 18, 32, 0.94)";
    roundRect(c, 12, 12, 1000, 552, 26);
    c.fill();
    c.strokeStyle = "#00FF40";
    c.lineWidth = 3;
    c.stroke();

    c.fillStyle = "#93c5fd";
    c.font = "700 22px monospace";
    c.fillText(`${copy.actionUi.trackingLabel.toUpperCase()} • #JV-2048`, 44, 58);

    // Before / After photo pair
    const drawPhoto = (img: HTMLImageElement | null, x: number, label: string, badgeBg: string, badgeFg: string) => {
      c.fillStyle = "#1e293b";
      roundRect(c, x, 86, 444, 290, 18);
      c.fill();
      if (img) {
        c.save();
        roundRect(c, x, 86, 444, 290, 18);
        c.clip();
        c.drawImage(img, x, 86, 444, 290);
        c.restore();
      }
      c.fillStyle = badgeBg;
      roundRect(c, x + 16, 102, 152, 42, 10);
      c.fill();
      c.fillStyle = badgeFg;
      c.font = "700 20px monospace";
      c.fillText(label, x + 32, 130);
    };

    drawPhoto(beforeImg, 44, copy.notificationUi.beforeLabel, "rgba(255,0,60,0.88)", "#ffffff");
    drawPhoto(afterImg, 536, copy.notificationUi.afterLabel, "rgba(0,255,64,0.92)", "#052e16");

    // 4-step accountability tracker
    const stages = [
      copy.chapters[1]?.shortTitle || "Reported",
      copy.chapters[2]?.shortTitle || "Structured",
      copy.chapters[3]?.shortTitle || "Reviewed",
      copy.chapters[4]?.shortTitle || "Resolved",
    ];
    stages.forEach((st, idx) => {
      const sx = 64 + idx * 246;
      const done = idx <= 3;
      c.fillStyle = done ? "#2563EB" : "#334155";
      c.beginPath();
      c.arc(sx, 442, 14, 0, Math.PI * 2);
      c.fill();
      if (idx < 3) {
        c.fillRect(sx + 14, 439, 218, 6);
      }
      c.fillStyle = "#e2e8f0";
      c.font = "600 20px system-ui, sans-serif";
      c.fillText(`${copy.actionUi.stepPrefix} ${idx + 1}: ${st}`, sx - 16, 494);
    });

    resolutionTexture.needsUpdate = true;
  };

  paintPhone("voice", 0, 0.7);
  paintUnderstanding(1);
  paintMonitor(1);
  paintResolution(1);

  return {
    phoneTexture,
    understandingTexture,
    monitorTexture,
    resolutionTexture,
    shopInteriorTexture,
    setCopy: (next) => {
      copy = next;
      lastPhoneKey = "";
      lastUnderKey = "";
      lastMonKey = "";
      lastResKey = "";
      paintUnderstanding(1);
      paintMonitor(1);
      paintResolution(1);
    },
    updatePhoneMode: (mode, elapsed, waveStrength, tapProgress = 0) =>
      paintPhone(mode, elapsed, waveStrength, tapProgress),
    updateUnderstandingProgress: (localT) => paintUnderstanding(localT),
    updateMonitorScroll: (localT) => paintMonitor(localT),
    updateResolutionProgress: (localT) => paintResolution(localT),
    dispose: () => {
      phoneTexture.dispose();
      understandingTexture.dispose();
      monitorTexture.dispose();
      resolutionTexture.dispose();
      shopInteriorTexture.dispose();
    },
  };
}
