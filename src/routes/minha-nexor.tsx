import { createFileRoute } from "@tanstack/react-router";
import AccountPage from "@/components/account/AccountPage";

export const Route = createFileRoute("/minha-nexor")({
  head: () => ({
    meta: [
      { title: "Minha conta | Nexor Launcher" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: AccountPage,
});
