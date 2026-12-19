import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/valid")({
  beforeLoad: () => {
    throw redirect({ to: "/overview", hash: "valid", replace: true, statusCode: 301 });
  },
});
