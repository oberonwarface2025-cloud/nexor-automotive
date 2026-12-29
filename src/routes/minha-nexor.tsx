import { useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/minha-nexor")({
  head: () => ({
    meta: [
      { title: "Minha conta | Nexor Launcher" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: AccountEntryRedirect,
});

function AccountEntryRedirect() {
  useEffect(() => {
    // A URL pública de entrada sempre apresenta o formulário de login.
    // A área do cliente possui uma rota separada, liberada após login explícito.
    window.location.replace("/minha-nexor/acesso");
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0b0c0e] text-sm text-white/60">
      Abrindo o login da Nexor...
    </main>
  );
}
