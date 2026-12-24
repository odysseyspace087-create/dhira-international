import "@fontsource/playfair-display/600.css";
import "@fontsource/playfair-display/600-italic.css";
import "@fontsource/manrope/400.css";
import "@fontsource/manrope/700.css";
import "@fontsource/dm-mono/400.css";
import "./globals.css";

export const metadata = { title: "DHIRA Internationals | Indian Spice Exports", description: "Premium Indian spices, prepared for the world." };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
