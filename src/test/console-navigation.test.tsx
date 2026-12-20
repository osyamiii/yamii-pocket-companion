import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({
  pending: vi.fn(async () => []),
  check: vi.fn(),
}));

vi.mock("@/lib/yamii.functions", () => ({
  getPendingIds: calls.pending,
  checkLink: calls.check,
  getStats: vi.fn(async () => ({
    total: 0,
    valid: 0,
    invalid: 0,
    unknown: 0,
    pending: 0,
    error: 0,
  })),
  getSettings: vi.fn(),
  listActivity: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));

import { Verification } from "@/components/console-verification";

afterEach(() => vi.clearAllMocks());

describe("Console persistante", () => {
  it("conserve le contrôle continu monté lorsque les sections voisines changent", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    client.setQueryData(["stats"], {
      total: 0,
      valid: 0,
      invalid: 0,
      unknown: 0,
      pending: 0,
      error: 0,
    });
    function Console({ section }: { section: string }) {
      return (
        <QueryClientProvider client={client}>
          <Verification />
          <div>{section}</div>
        </QueryClientProvider>
      );
    }
    const view = render(<Console section="Liens" />);
    fireEvent.click(screen.getByRole("button", { name: "[ CONTINU ]" }));
    fireEvent.click(screen.getByRole("button", { name: "▶ DÉMARRER" }));
    await screen.findByText("Waiting for new links…", { selector: ".note" });
    expect(calls.pending).toHaveBeenCalledTimes(1);
    view.rerender(<Console section="Réglages" />);
    expect(screen.getByRole("button", { name: "■ STOP" })).toBeVisible();
    expect(screen.getByRole("button", { name: "[ CONTINU ]" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "■ STOP" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "▶ DÉMARRER" })).toBeVisible());
    expect(calls.check).not.toHaveBeenCalled();
    view.unmount();
    client.clear();
  });
});
