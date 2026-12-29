import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/download/$token")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const { resolveDownload } = await import("@/lib/delivery.server");
          const signedUrl = await resolveDownload(params.token);
          if (!signedUrl) return new Response("Link inválido, expirado ou indisponível", { status: 404 });
          return new Response(null, { status: 302, headers: { Location: signedUrl } });
        } catch (error) {
          console.error("Falha ao gerar download privado", error);
          return new Response("Não foi possível preparar o download", { status: 500 });
        }
      },
    },
  },
});
