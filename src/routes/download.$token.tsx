import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Download, LockKeyhole } from "lucide-react";

export const Route = createFileRoute("/download/$token")({
  head: () => ({ meta: [
    { title: "Download — Nexor Launcher" },
    { name: "description", content: "Download temporário do Nexor Launcher." },
    { property: "og:title", content: "Download — Nexor Launcher" },
    { property: "og:description", content: "Download temporário do Nexor Launcher." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: DownloadPage,
});

function DownloadPage() {
  const { token } = Route.useParams();
  return <main className="flex min-h-screen items-center justify-center bg-background px-5 text-foreground">
    <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-8 text-center">
      <LockKeyhole className="mx-auto text-muted-foreground" size={28} />
      <h1 className="mt-5 text-2xl font-medium">Seu download está pronto</h1>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">O servidor validará este link e gerará uma URL privada com poucos minutos de validade.</p>
      <a href={`/api/public/download/${token}`} className="button button-primary mt-7 w-full">Baixar APK<Download size={17} /></a>
      <Link to="/" className="mt-6 inline-flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground"><ArrowLeft size={14} />Voltar ao início</Link>
    </div>
  </main>;
}
