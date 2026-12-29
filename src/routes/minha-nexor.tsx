import { useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

const ADMIN_EMAIL = "weltontavares01@gmail.com";

export const Route = createFileRoute("/minha-nexor")({
  head: () => ({
    meta: [
      { title: "Minha Nexor | Nexor Launcher" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: MinhaNexorEntry,
});

function MinhaNexorEntry() {
  useEffect(() => {
    let active = true;

    async function resolveAccess() {
      const { data: { session } } = await supabase.auth.getSession();

      if (!active) return;

      if (!session) {
        window.location.replace("/nexor-central/acesso?redirect=minha-nexor");
        return;
      }

      const email = session.user.email?.trim().toLowerCase();
      const { data: role, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", session.user.id)
        .eq("role", "admin")
        .maybeSingle();

      if (!active) return;

      if (error) {
        window.location.replace("/nexor-central/acesso?redirect=minha-nexor");
        return;
      }

      if (email === ADMIN_EMAIL && role) {
        window.location.replace("/nexor-central");
        return;
      }

      // A área do cliente será apresentada nesta mesma entrada após a autenticação.
      window.location.replace("/minha-nexor/acesso");
    }

    void resolveAccess();
    return () => { active = false; };
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0b0c0e] px-5 text-white">
      <div className="text-center">
        <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-2 border-white/15 border-t-white" />
        <p className="text-sm text-white/65">Abrindo sua área Nexor...</p>
      </div>
    </main>
  );
}
