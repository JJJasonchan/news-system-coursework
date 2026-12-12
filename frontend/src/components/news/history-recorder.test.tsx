import { render, waitFor } from "@testing-library/react";
import { HistoryRecorder } from "./history-recorder";

afterEach(() => {
  vi.unstubAllGlobals();
});

it("records an authenticated view only once across rerenders", async () => {
  const request = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
  vi.stubGlobal("fetch", request);

  const { rerender } = render(
    <HistoryRecorder newsId={7} authenticated={true} />,
  );
  rerender(<HistoryRecorder newsId={7} authenticated={true} />);

  await waitFor(() => {
    expect(request).toHaveBeenCalledTimes(1);
  });
  expect(request).toHaveBeenCalledWith("/api/history/add?newsId=7", {
    method: "POST",
  });
});

it("does not record history for an unauthenticated reader", () => {
  const request = vi.fn();
  vi.stubGlobal("fetch", request);

  render(<HistoryRecorder newsId={7} authenticated={false} />);

  expect(request).not.toHaveBeenCalled();
});

it("warns with only the response status when history recording fails", async () => {
  const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response("backend-secret body", { status: 503 }),
    ),
  );

  render(<HistoryRecorder newsId={7} authenticated={true} />);

  await waitFor(() => {
    expect(warning).toHaveBeenCalledWith("history add failed", { status: 503 });
  });
  expect(warning).toHaveBeenCalledTimes(1);
  warning.mockRestore();
});

it("reports a network failure without exposing the exception", async () => {
  const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.stubGlobal(
    "fetch",
    vi.fn().mockRejectedValue(new Error("Bearer backend-secret")),
  );

  render(<HistoryRecorder newsId={7} authenticated={true} />);

  await waitFor(() => {
    expect(warning).toHaveBeenCalledWith("history add failed", { status: 0 });
  });
  expect(warning).toHaveBeenCalledTimes(1);
  warning.mockRestore();
});
