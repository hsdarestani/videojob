import "./style.css";
import "./surfaces.css";
import "./conversations.css";
import "./polish.css";
export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };
export const metadata = {
  title: "VideoJob",
  description: "DACH · VideoJob",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body>{children}</body>
    </html>
  );
}
