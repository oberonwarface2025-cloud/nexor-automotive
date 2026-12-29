import { createFileRoute } from "@tanstack/react-router";
import AccountPage from "@/components/account/AccountPage";

export const Route = createFileRoute("/nexor-central/acesso")({
  head: () => ({
    meta: [
      { title: "Login | Nexor Launcher" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: AccountPage,
});
