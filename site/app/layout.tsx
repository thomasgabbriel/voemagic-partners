import "@fontsource/poppins/400.css";
import "@fontsource/poppins/500.css";
import "@fontsource/montserrat/700.css";
import "./style.css";
export const metadata = { title: "VoeMagic Partners • Indicações" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
