import { useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/minha-nexor/acesso")({
  head: () => ({ meta: [{ title: "Login | Nexor Launcher" }, { name: "robots", content: "noindex,nofollow" }] }),
  component: LegacyLoginRedirect,
});

function LegacyLoginRedirect() {
  useEffect(() => {
    window.location.replace("/minha-nexor");
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0b0c0e] text-sm text-white/60">
      Abrindo o login da Nexor...
    </main>
  );
}
