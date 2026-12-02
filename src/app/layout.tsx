import type { Metadata } from "next";
import "./globals.css";
export const metadata:Metadata={title:"Home & Kitchen",description:"A considered place for the things you buy and the recipes you cook."};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>;}
