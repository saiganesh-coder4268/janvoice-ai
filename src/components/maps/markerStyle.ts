/**
 * Shared JanVoice marker colour palette helper (#FF003C, #FF9D00, #A855F7, #00FF40).
 */
export function getJanVoiceMarkerStyle(score: number | string, status: string) {
  const priorityScore = Number(score) || 0;
  if (status === "resolved") {
    return { bg: "#00FF40", glow: "0 0 8px rgba(0,255,64,0.6)", blink: true };
  }
  if (priorityScore >= 70) {
    return { bg: "#FF003C", glow: "0 0 10px rgba(255,0,60,0.8)", blink: true };
  }
  if (priorityScore >= 45) {
    return { bg: "#FF9D00", glow: "0 0 8px rgba(255,157,0,0.6)", blink: true };
  }
  return { bg: "#A855F7", glow: "0 0 6px rgba(168,85,247,0.5)", blink: true };
}
