import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Plus_Jakarta_Sans } from "next/font/google";
import { Toaster } from "sonner";
import { THEME_SCRIPT } from "@/lib/theme/theme";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
});

// Headings, the greeting and big numbers: the `font-display` token.
const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "CommonBoard",
  description: "A board for your own work, and for small teams, with columns that are your own.",
  appleWebApp: { capable: true, title: "CommonBoard", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbfbfa" },
    { media: "(prefers-color-scheme: dark)", color: "#18191c" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The head script adds "dark" before paint, which the server can't know: hence the warning off.
    <html lang="en" className={`${jakarta.variable} ${bricolage.variable} h-full antialiased`} suppressHydrationWarning>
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
                "flex w-full items-center gap-3 rounded-xl bg-ink py-[6px] pr-[6px] pl-4 font-sans text-[14px] text-canvas shadow-[0_12px_32px_rgba(16,24,40,0.24)]",
              // The title sits in a wrapper, and the wrapper is what the toast lays out: it has
              // to be the one that shrinks, or a long title runs out of the toast.
              content: "min-w-0 flex-1",
              title: "truncate font-semibold",
              actionButton:
                "h-9 flex-none rounded-lg bg-canvas/15 px-3 text-[13px] font-bold text-canvas hover:bg-canvas/25",
              cancelButton: "h-9 flex-none rounded-lg px-3 text-[13px] font-semibold text-canvas/70",
            },
          }}
        />
      </body>
    </html>
  );
}
