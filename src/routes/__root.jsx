import { HeadContent, Outlet, Scripts, createRootRoute } from "@tanstack/react-router";
import { DefaultCatchBoundary } from "@/components/DefaultCatchBoundary";
import { NotFound } from "@/components/NotFound";
import { Toaster } from "@/components/ui/sonner";
import { AuthProvider } from "@/lib/AuthContext";
import { SessionProvider } from "@/lib/creatory/session";
import { Base44Scripts } from "base44:document";
import appCss from "@/index.css?url";
import { CREATORY_FAVICON } from "@/components/creatory/brand-mark";
import { TermsPrompt } from "@/components/creatory/legal/LegalAccept";

export const Route = createRootRoute({
  // Per-page <title>/meta come from each route's head(); this is the shared base.
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Creatory" },
      { name: "description", content: "Creatory is a marketplace where brands hire creators for short-form video." },
    ],
    // Favicon: the Creatory mark (C + play). Also upload brand/creatory-app-icon-1600.png as the app logo in Base44.
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", type: "image/svg+xml", href: CREATORY_FAVICON },
    ],
  }),
  errorComponent: DefaultCatchBoundary,
  notFoundComponent: () => <NotFound />,
  shellComponent: RootDocument,
  component: RootComponent,
});

function RootComponent() {
  return (
    <AuthProvider>
      <SessionProvider>
        <Outlet />
        {/* The one-time terms + privacy prompt for signed-in users (Phase 10 card 5). */}
        <TermsPrompt />
        <Toaster />
      </SessionProvider>
    </AuthProvider>
  );
}

// The document. There is no index.html: the server renders <html> from here.
function RootDocument({ children }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      {/* data-react-root: the builder's preview bridge looks for #root and falls back to this. */}
      <body data-react-root="true">
        {children}
        <Base44Scripts />
        <Scripts />
      </body>
    </html>
  );
}
