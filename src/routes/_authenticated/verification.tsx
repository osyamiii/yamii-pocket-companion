import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/verification")({
  beforeLoad: () => {
    throw redirect({ to: "/overview", hash: "verification", replace: true, statusCode: 301 });
  },
});
