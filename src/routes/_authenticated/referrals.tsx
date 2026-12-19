import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/referrals")({
  validateSearch: (s: Record<string, unknown>): { status?: string; q?: string; sort?: string } => ({
    ...(typeof s["status"] === "string" && s["status"] ? { status: s["status"] } : {}),
    ...(typeof s["q"] === "string" && s["q"] ? { q: s["q"] } : {}),
    ...(typeof s["sort"] === "string" && s["sort"] ? { sort: s["sort"] } : {}),
  }),
  beforeLoad: ({ search }) => {
    throw redirect({ to: "/overview", hash: "referrals", search, replace: true, statusCode: 301 });
  },
});
