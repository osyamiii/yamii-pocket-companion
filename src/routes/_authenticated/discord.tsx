import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/discord")({
  beforeLoad: () => {
    throw redirect({ to: "/overview", hash: "discord", replace: true, statusCode: 301 });
  },
});
