import { useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/nexor-central/acesso")({
  head: () => ({ meta: [{ title: "Minha Nexor | Acesse sua conta" }, { name: "robots", content: "noindex,nofollow" }] }),
  component: () => {
    useEffect(() => { window.location.replace("/minha-nexor/acesso"); }, []);
    return <main className="flex min-h-screen items-center justify-center bg-[#0b0c0e] text-sm text-white/60">Abrindo acesso Nexor...</main>;
  },
});
