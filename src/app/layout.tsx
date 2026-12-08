import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "CommonBoard",
  description: "A board for your own work, and for small teams, with columns that are your own.",
};

export const viewport: Viewport = {
  themeColor: "#fbfbfa",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${jakarta.variable} h-full antialiased`}>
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
                "flex w-full items-center gap-3 rounded-xl bg-ink py-[6px] pr-[6px] pl-4 font-sans text-[14px] text-white shadow-[0_12px_32px_rgba(16,24,40,0.24)]",
              title: "min-w-0 flex-1 truncate font-semibold",
              actionButton:
                "h-9 flex-none rounded-lg bg-white/15 px-3 text-[13px] font-bold text-white hover:bg-white/25",
              cancelButton: "h-9 flex-none rounded-lg px-3 text-[13px] font-semibold text-white/70",
            },
          }}
        />
      </body>
    </html>
  );
}
