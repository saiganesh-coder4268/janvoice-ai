import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/lib/auth/AuthContext";
import { I18nProvider } from "@/lib/i18n/I18nContext";
import { RecognitionUnlockWatcher } from "@/components/recognition/RecognitionUnlockWatcher";


export const metadata: Metadata = {
  title: "JanVoice — Civic Intelligence Platform",
  description: "Individual voices. Collective intelligence. Meaningful action. JanVoice transforms citizen reports into structured, prioritized civic intelligence.",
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
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,SOFT,wght@0,9..144,100,600..800;1,9..144,100,600..800&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Newsreader:ital,opsz,wght@0,6..72,400..600;1,6..72,400..600&family=Noto+Sans+Devanagari:wght@400;500;600;700&family=Noto+Sans+Telugu:wght@400;500;600;700&display=swap"
        />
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
            {children}
            <RecognitionUnlockWatcher />
          </AuthProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
