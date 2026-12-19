import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/activity")({
  validateSearch: (s: Record<string, unknown>): { type?: string } => ({
    ...(typeof s["type"] === "string" && s["type"] ? { type: s["type"] } : {}),
  }),
  beforeLoad: ({ search }) => {
    throw redirect({ to: "/overview", hash: "activity", search, replace: true, statusCode: 301 });
  },
});
