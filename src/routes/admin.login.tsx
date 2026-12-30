import { createFileRoute } from "@tanstack/react-router";
import AccountPage from "@/components/account/AccountPage";

export const Route = createFileRoute("/admin/login")({
  head: () => ({ meta: [{ title: "Acesso administrativo | Nexor Launcher" }, { name: "robots", content: "noindex,nofollow" }] }),
  component: AccountPage,
});
