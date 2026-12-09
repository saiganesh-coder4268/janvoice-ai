"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import Link from "next/link";
import { useI18n } from "@/lib/i18n/I18nContext";
import { loadHdriEnvironment, loadMixamoActor, MixamoActorRig } from "../cinema/mixamoAssetLoader";
import { createStoryCanvasScreens } from "../cinema/storyCanvasScreens";
import { attachHumanoidPhoneRig, HumanoidPhoneRig } from "../cinema/humanoidPhoneRig";
import { tuneHumanRealismMaterials } from "./livingCityAssets";
import { buildLivingCityDistrict } from "./livingCityDistrictBuilder";

interface GateShot {
  id: string;
  p: number;
  title: string;
  fov: number;
  pos: [number, number, number];
  look: [number, number, number];
}

const PROTOTYPE_SHOTS: GateShot[] = [
  {
    id: "aerial_establish",
    p: 0.0,
    title: "01 Aerial Coastal District (Blue Hour)",
    fov: 44,
    pos: [0.6, 22.8, 22.0],
    look: [0.0, 2.5, -28.0],
  },
  {
    id: "asset_gate",
    p: 0.18,
    title: "02 Asset Quality Gate (Facades, Flora, Vehicles, Citizen)",
    fov: 39,
    pos: [5.0, 2.5, 13.8],
    look: [-4.6, 3.2, -2.5],
  },
  {
    id: "intersection_corner",
    p: 0.36,
    title: "03 Cross-Street Commercial Corner & Utilities",
    fov: 39,
    pos: [-1.45, 2.45, -10.8],
    look: [4.8, 2.15, -21.2],
  },
  {
    id: "walk_stop",
    p: 0.56,
    title: "04 Walk, Foot Planting & Problem Discovery",
    fov: 35,
    pos: [-1.45, 1.56, 5.2],
    look: [-3.95, 1.05, 1.35],
  },
  {
    id: "phone_grip",
    p: 0.78,
    title: "05 Physical Arm IK & Voice-Report Phone Grip",
    fov: 28,
    pos: [-3.22, 1.62, 2.52],
    look: [-4.02, 1.4, 1.66],
  },
  {
    id: "morning_coast",
    p: 1.0,
    title: "06 Coastal Promenade & Morning Sunlight",
    fov: 44,
    pos: [1.2, 3.8, -32.0],
    look: [-0.8, 1.6, -72.0],
  },
];

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(e0: number, e1: number, x: number) {
  const u = clamp01((x - e0) / Math.max(0.0001, e1 - e0));
  return u * u * (3 - 2 * u);
}

/**
 * Phases B & C Interactive Quality Gate (`?story=city`):
 * Validates environment density, PBR scale/lighting cohesion, character skin/cloth response,
 * foot-locked sidewalk walking, and physical 3D phone grip before expanding Scenes 03-06.
 */
export function LivingCityPrototypeView() {
  const { t } = useI18n();
  const stageRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef(0);
  const [ready, setReady] = useState(false);
  const [loadPct, setLoadPct] = useState(0);
  const [activeShotIdx, setActiveShotIdx] = useState(0);

  useEffect(() => {
    const host = stageRef.current;
    if (!host) return;

    let disposed = false;
    let rafId: number | null = null;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(host.clientWidth || 1280, host.clientHeight || 720);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const duskBg = new THREE.Color("#142133");
    const dawnBg = new THREE.Color("#c6dff5");
    scene.background = duskBg.clone();
    scene.fog = new THREE.FogExp2("#172538", 0.0068);

    const camera = new THREE.PerspectiveCamera(42, (host.clientWidth || 1280) / (host.clientHeight || 720), 0.12, 340);

    const hemi = new THREE.HemisphereLight("#82a9d4", "#2e3138", 0.9);
    const sun = new THREE.DirectionalLight("#ffbe82", 1.9);
    sun.position.set(16, 22, 18);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 72;
    sun.shadow.camera.left = -20;
    sun.shadow.camera.right = 20;
    sun.shadow.camera.top = 20;
    sun.shadow.camera.bottom = -20;
    sun.shadow.bias = -0.0008;
    scene.add(hemi, sun);

    const screens = createStoryCanvasScreens(t.howItWorksV3);
    const district = buildLivingCityDistrict();
    scene.add(district.root);

    let duskEnv: Awaited<ReturnType<typeof loadHdriEnvironment>> | null = null;
    let dawnEnv: Awaited<ReturnType<typeof loadHdriEnvironment>> | null = null;
    let kate: MixamoActorRig | null = null;
    let remy: MixamoActorRig | null = null;
    let phoneRig: HumanoidPhoneRig | null = null;

    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const tmpPos = new THREE.Vector3();
    const tmpLook = new THREE.Vector3();
    const tmpCol = new THREE.Color();
    let lastNowMs = performance.now();
    let elapsed = 0;
    let smoothP = 0;

    const sampleShot = (p: number) => {
      const clamped = clamp01(p);
      let idx = 0;
      for (let i = 0; i < PROTOTYPE_SHOTS.length - 1; i++) {
        if (clamped >= PROTOTYPE_SHOTS[i].p) idx = i;
      }
      const a = PROTOTYPE_SHOTS[idx];
      const b = PROTOTYPE_SHOTS[Math.min(PROTOTYPE_SHOTS.length - 1, idx + 1)];
      const span = Math.max(0.0001, b.p - a.p);
      const u = a === b ? 0 : smoothstep(0, 1, clamp01((clamped - a.p) / span));
      tmpPos.set(...a.pos).lerp(new THREE.Vector3(...b.pos), u);
      tmpLook.set(...a.look).lerp(new THREE.Vector3(...b.look), u);
      const fov = THREE.MathUtils.lerp(a.fov, b.fov, u);
      return { fov, shotLabel: u > 0.5 ? b.id : a.id };
    };

    const applyFrame = (p: number, timeSec: number) => {
      const morningT = smoothstep(0.84, 0.98, p);
      tmpCol.copy(duskBg).lerp(dawnBg, morningT);
      (scene.background as THREE.Color).copy(tmpCol);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(tmpCol);
        scene.fog.density = THREE.MathUtils.lerp(0.0068, 0.0042, morningT);
      }
      hemi.intensity = THREE.MathUtils.lerp(0.92, 1.25, morningT);
      sun.color.set("#ffbe82").lerp(new THREE.Color("#ffe7c2"), morningT);
      sun.intensity = THREE.MathUtils.lerp(1.9, 2.75, morningT);

      if (dawnEnv && morningT > 0.45 && scene.environment !== dawnEnv.envTexture) {
        scene.environment = dawnEnv.envTexture;
        scene.environmentIntensity = 1.05;
      } else if (duskEnv && morningT <= 0.45 && scene.environment !== duskEnv.envTexture) {
        scene.environment = duskEnv.envTexture;
        scene.environmentIntensity = 0.88;
      }

      district.updateAtmosphereAndTraffic(p, morningT, timeSec);

      if (kate && phoneRig) {
        // Phase C character walk along west sidewalk (`z = +5.6 -> +1.8`) + stop + look down + phone grip
        const walkU = smoothstep(0.32, 0.54, p);
        const stopU = smoothstep(0.54, 0.62, p);
        const posZ = 5.6 - walkU * 3.35 - stopU * 0.45;
        kate.root.position.set(-4.35, 0.16, posZ);
        district.citizenContactShadow.position.set(-4.35, 0.166, posZ);

        const yaw = THREE.MathUtils.lerp(Math.PI, Math.PI - 0.68, smoothstep(0.54, 0.62, p));
        kate.root.rotation.y = yaw;

        const wWalk = walkU < 0.98 && walkU > 0.02 ? 1 - smoothstep(0.5, 0.56, p) : walkU <= 0.02 ? 0.05 : 0;
        const wStop = smoothstep(0.5, 0.55, p) * (1 - smoothstep(0.6, 0.66, p));
        const wLook = smoothstep(0.58, 0.63, p) * (1 - smoothstep(0.68, 0.74, p));
        const wIdle = Math.max(0.08, 1 - Math.min(1, wWalk + wStop + wLook));
        const sumW = Math.max(0.001, wWalk + wStop + wLook + wIdle);

        kate.blendWeights(
          { walk: wWalk / sumW, stop: wStop / sumW, looking_down: wLook / sumW, idle: wIdle / sumW },
          {
            walk: ((walkU * 3.35) / 1.425) * 1.17,
            stop: stopU * 1.15,
            looking_down: 0.55 + stopU * 1.4,
            idle: timeSec * 0.7,
          }
        );

        const phoneSeqT = p >= 0.62 ? 0.4 + smoothstep(0.62, 0.78, p) * 0.36 : 0;
        const wave = smoothstep(0.7, 0.8, p);
        screens.updatePhoneMode("voice", timeSec, wave);
        phoneRig.updatePhoneSequence(phoneSeqT, wave, timeSec, {
          holdChestPos: new THREE.Vector3(-0.18, 1.24, 0.36),
          rightPoleLocal: new THREE.Vector3(-0.34, 1.06, 0.08),
          headYawRad: -0.22,
        });
      }

      if (remy) {
        const strideDur = 1.4;
        const dist = (timeSec + p * 22) * (1.501 / strideDur);
        remy.root.position.set(4.55, 0.16, -2 - (dist % 28));
        remy.root.rotation.y = Math.PI;
        remy.blendWeights({ walk: 1 }, { walk: ((dist / 1.501) * strideDur) % strideDur });
      }

      const { fov, shotLabel } = sampleShot(p);
      camera.fov = fov;
      camera.updateProjectionMatrix();
      camera.position.copy(tmpPos);
      camera.lookAt(tmpLook);
      return shotLabel;
    };

    const boot = async () => {
      setLoadPct(15);
      const [dHdri, lHdri, citizenRig, pedRig] = await Promise.all([
        loadHdriEnvironment(renderer, "/story/assets/hdri/kiara_9_dusk_1k.hdr"),
        loadHdriEnvironment(renderer, "/story/assets/hdri/blouberg_sunrise_1_1k.hdr"),
        loadMixamoActor("/story/assets/characters/citizen_kate.glb", 1.66),
        loadMixamoActor("/story/assets/characters/pedestrian_remy.glb", 1.76),
        district.prebuildAllAsync(maxAniso),
      ]);
      if (disposed) {
        dHdri.dispose(); lHdri.dispose(); citizenRig.dispose(); pedRig.dispose();
        return;
      }
      setLoadPct(68);
      duskEnv = dHdri;
      dawnEnv = lHdri;
      scene.environment = dHdri.envTexture;
      scene.environmentIntensity = 0.88;

      await Promise.all([
        citizenRig.loadClip("walk", "/story/assets/clips/female_walk.json", { stripRootMotion: true }),
        citizenRig.loadClip("stop", "/story/assets/clips/female_stop.json", { stripRootMotion: true }),
        citizenRig.loadClip("idle", "/story/assets/clips/idle.json"),
        citizenRig.loadClip("looking_down", "/story/assets/clips/looking_down.json"),
        pedRig.loadClip("walk", "/story/assets/clips/walking.json", { stripRootMotion: true }),
      ]);
      if (disposed) return;

      tuneHumanRealismMaterials(citizenRig);
      tuneHumanRealismMaterials(pedRig);

      kate = citizenRig;
      remy = pedRig;
      scene.add(kate.root, remy.root);
      phoneRig = attachHumanoidPhoneRig(kate, screens.phoneTexture);
      setLoadPct(90);

      // Warm up both HDRIs & phone shaders upfront (`zero scroll spikes`)
      phoneRig.phoneGroup.visible = true;
      scene.environment = dawnEnv.envTexture;
      applyFrame(0.78, 0);
      await renderer.compileAsync(scene, camera);
      scene.environment = duskEnv.envTexture;
      phoneRig.phoneGroup.visible = false;
      applyFrame(0, 0);
      renderer.render(scene, camera);

      setLoadPct(100);
      setReady(true);

      const onResize = () => {
        if (disposed) return;
        const w = Math.max(host.clientWidth, 1);
        const h = Math.max(host.clientHeight, 1);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      window.addEventListener("resize", onResize);

      let frameN = 0;
      let ema = 16.6;
      const tick = () => {
        if (disposed) return;
        rafId = requestAnimationFrame(tick);
        const nowMs = performance.now();
        const dt = Math.min(0.05, (nowMs - lastNowMs) * 0.001);
        lastNowMs = nowMs;
        elapsed += dt;
        if (dt > 0.0001) ema = ema * 0.9 + dt * 1000 * 0.1;

        const targetP = progressRef.current;
        smoothP += (targetP - smoothP) * (1 - Math.exp(-16 * dt));
        const shot = applyFrame(smoothP, elapsed);
        renderer.render(scene, camera);

        frameN++;
        if (frameN % 8 === 0) {
          (window as unknown as { __CITY_PROTO_METRICS__?: Record<string, unknown> }).__CITY_PROTO_METRICS__ = {
            shot,
            p: smoothP.toFixed(3),
            fps: Math.round(1000 / Math.max(1, ema)),
            ms: ema.toFixed(1),
            calls: renderer.info.render.calls,
            tris: renderer.info.render.triangles,
          };
        }
      };
      rafId = requestAnimationFrame(tick);
    };

    void boot().catch((err) => {
      console.error("[LivingCity] Boot failed:", err);
    });

    const onScroll = () => {
      const maxS = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const p = clamp01(window.scrollY / maxS);
      progressRef.current = p;
      let best = 0;
      PROTOTYPE_SHOTS.forEach((s, i) => {
        if (p >= s.p - 0.08) best = i;
      });
      setActiveShotIdx(best);
    };
    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      disposed = true;
      window.removeEventListener("scroll", onScroll);
      if (rafId !== null) cancelAnimationFrame(rafId);
      phoneRig?.dispose();
      kate?.dispose();
      remy?.dispose();
      district.dispose();
      screens.dispose();
      duskEnv?.dispose();
      dawnEnv?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) host.removeChild(renderer.domElement);
    };
  }, [t.howItWorksV3]);

  const jumpToShot = (idx: number) => {
    const shot = PROTOTYPE_SHOTS[idx];
    if (!shot) return;
    setActiveShotIdx(idx);
    const maxS = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    window.scrollTo({ top: Math.round(shot.p * maxS), behavior: "instant" as ScrollBehavior });
  };

  return (
    <div data-city-ready={ready ? "true" : "false"} className="relative min-h-screen w-full bg-[#142133]">
      <div ref={stageRef} className="pointer-events-none fixed inset-0 z-0" aria-hidden="true" />

      {!ready && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#142133] text-white">
          <div className="w-64 space-y-2.5 text-center">
            <div className="font-mono text-xs tracking-widest text-sky-300 uppercase">Loading Living City District</div>
            <div className="h-1 overflow-hidden rounded-full bg-white/15">
              <div className="h-full bg-[#2563EB] transition-all" style={{ width: `${loadPct}%` }} />
            </div>
          </div>
        </div>
      )}

      {/* Minimal Header for Phase B/C Inspection */}
      <header className="fixed top-0 left-0 right-0 z-40 flex items-center justify-between bg-gradient-to-b from-[#0b1222]/85 to-transparent px-6 py-3 text-white">
        <div className="flex items-center gap-3">
          <Link href="/how-it-works?story=3d" className="rounded-full border border-white/15 bg-black/30 px-3 py-1.5 text-xs hover:bg-black/50">
            V5.1 (?story=3d)
          </Link>
          <span className="font-mono text-[11px] text-sky-300 uppercase tracking-wider">
            Phase B/C Gate · {PROTOTYPE_SHOTS[activeShotIdx]?.title}
          </span>
        </div>
        <div className="hidden md:flex items-center gap-1.5">
          {PROTOTYPE_SHOTS.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => jumpToShot(idx)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                idx === activeShotIdx ? "bg-[#2563EB] text-white" : "bg-white/10 text-slate-200 hover:bg-white/20"
              }`}
            >
              0{idx + 1}
            </button>
          ))}
        </div>
      </header>

      <main className="relative z-0 h-[650vh]" />
    </div>
  );
}
