import type { Metadata, Viewport } from "next";
import { Pixelify_Sans, Plus_Jakarta_Sans } from "next/font/google";
import { Toaster } from "sonner";
import { THEME_SCRIPT } from "@/lib/theme/theme";
import "./globals.css";
import "./print.css";
import "./page-turns.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
});

// The garden's own voice: a pixel face for the wordmark and the big greetings.
const pixel = Pixelify_Sans({
  variable: "--font-pixel",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  // Public site from the README; needed so the OpenGraph picture resolves to an absolute URL.
  metadataBase: new URL("https://commonboard-pi.vercel.app"),
  title: "CommonBoard",
  description: "A board for your own work, and for small teams, with columns that are your own.",
  appleWebApp: { capable: true, title: "CommonBoard", statusBarStyle: "default" },
  // What a chat or a post shows for a link here; the words come from the page itself. The picture is
  // in public/, not drawn by the server, so that no server function has to carry it.
  openGraph: {
    type: "website",
    siteName: "CommonBoard",
    images: [
      {
        url: "/link-picture.png",
        width: 1200,
        height: 630,
        alt: "CommonBoard. A task board anyone can pick up, over a pixel-art garden with a mountain, a pond and a red gate.",
      },
    ],
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f9fafb" },
    { media: "(prefers-color-scheme: dark)", color: "#151b23" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The head script adds "dark" before paint, which the server can't know: hence the warning off.
    <html lang="en" className={`${jakarta.variable} ${pixel.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full font-sans text-[14px] leading-5">
        {children}
        <Toaster
          position="bottom-center"
          offset={24}
          mobileOffset={{ bottom: 80 }}
          toastOptions={{
            unstyled: true,
            classNames: {
              toast:
                "flex w-full items-center gap-3 rounded-xl bg-ink py-[6px] pr-[6px] pl-4 font-sans text-[14px] text-canvas shadow-[0_12px_32px_rgba(23,35,56,0.24)]",
              // The title sits in a wrapper, and the wrapper is what the toast lays out: it has
              // to be the one that shrinks, or a long title runs out of the toast.
              content: "min-w-0 flex-1",
              // Two lines at most: a cut-off toast hides the end, which is where the card went.
              title: "line-clamp-2 text-pretty font-medium",
              actionButton:
                "h-9 flex-none rounded-lg bg-canvas/15 px-3 text-[13px] font-semibold text-canvas hover:bg-canvas/25",
              cancelButton: "h-9 flex-none rounded-lg px-3 text-[13px] font-medium text-canvas/70",
            },
          }}
        />
      </body>
    </html>
  );
}
