import "./style.css";
export const metadata = {
  title: "VideoJob · Discover",
  description: "DACH · VideoJob",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body>{children}</body>
    </html>
  );
}
