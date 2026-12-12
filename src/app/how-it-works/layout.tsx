import type { ReactNode } from "react";

/**
 * Synchronous coastal-twilight background around `/how-it-works` prevents any white
 * document flash during route navigation before the WebGL canvas mounts and paints Frame 1.
 */
export default function HowItWorksLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen w-full" style={{ backgroundColor: "#0f1b2e" }}>
      {children}
    </div>
  );
}
