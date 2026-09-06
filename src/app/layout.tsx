import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { Toaster } from "@/components/ui/toaster";
import { ImpersonationBanner } from "@/components/admin/impersonation-banner";

const inter = Inter({ subsets: ["latin"] });
//a//
export const metadata: Metadata = {
    title: "SmartBench",
    description: "B2B Construction Labor Marketplace",
    icons: {
        icon: [
            { url: "/favicon.ico", sizes: "any" },
            { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
            { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
        ],
        apple: "/apple-touch-icon.png",
    },
    manifest: "/site.webmanifest",
};

export default function RootLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    return (
        <html lang="en" suppressHydrationWarning>
            <body className={inter.className} suppressHydrationWarning={true}>
                <Providers>
                    {children}
                    <ImpersonationBanner />
                    <Toaster />
                </Providers>
            </body>
        </html>
    );
}
