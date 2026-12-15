import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "@fontsource-variable/newsreader";
import "@fontsource-variable/newsreader/wght-italic.css";
import "@fontsource-variable/fraunces";
import "@fontsource-variable/fraunces/wght-italic.css";
import "@fontsource/noto-sans-telugu/telugu-400.css";
import "@fontsource/noto-sans-telugu/telugu-500.css";
import "@fontsource/noto-sans-telugu/telugu-600.css";
import "@fontsource/noto-sans-telugu/telugu-700.css";
import "@fontsource/noto-sans-devanagari/devanagari-400.css";
import "@fontsource/noto-sans-devanagari/devanagari-500.css";
import "@fontsource/noto-sans-devanagari/devanagari-600.css";
import "@fontsource/noto-sans-devanagari/devanagari-700.css";
import "./globals.css";
import { AuthProvider } from "@/lib/auth/AuthContext";
import { I18nProvider } from "@/lib/i18n/I18nContext";
import { RecognitionUnlockWatcher } from "@/components/recognition/RecognitionUnlockWatcher";
import { GoogleMapsRootProvider } from "@/components/maps/GoogleMapsRootProvider";

export const metadata: Metadata = {
  title: "JanVoice — Civic Intelligence Platform",
  description:
    "Individual voices. Collective intelligence. Meaningful action. JanVoice transforms citizen reports into structured, prioritized civic intelligence.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className="h-full antialiased"
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              try {
                let theme = 'system';
                let accent = 'default';
                let stateStr = localStorage.getItem('janvoice_ui_settings');
                if (stateStr) {
                  const state = JSON.parse(stateStr).state;
                  if (state.theme) theme = state.theme;
                  if (state.accent) accent = state.accent;
                }
                
                document.documentElement.setAttribute('data-accent', accent);
                
                const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

                function applyTheme(t) {
                  const resolved = t === 'system' ? (mediaQuery.matches ? 'dark' : 'light') : t;
                  document.documentElement.setAttribute('data-theme', resolved);
                  document.documentElement.classList.toggle('dark', resolved === 'dark');
                  document.documentElement.style.colorScheme = resolved;
                }
                
                applyTheme(theme);
                
                mediaQuery.addEventListener('change', () => {
                  let currentState = localStorage.getItem('janvoice_ui_settings');
                  if (currentState) {
                     const parsedTheme = JSON.parse(currentState).state.theme;
                     if (parsedTheme === 'system') applyTheme('system');
                  } else {
                     applyTheme('system');
                  }
                });
              } catch (e) {}
            `,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col font-sans">
        <I18nProvider>
          <AuthProvider>
            <GoogleMapsRootProvider>
              {children}
              <RecognitionUnlockWatcher />
            </GoogleMapsRootProvider>
          </AuthProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
