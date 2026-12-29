import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  // One client per request: a module-level QueryClient leaks cached data between SSR requests.
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    // Do not restore a previous scroll position when the site is opened or reloaded.
    scrollRestoration: false,
    defaultPreloadStaleTime: 0,
  });

  return router;
};
