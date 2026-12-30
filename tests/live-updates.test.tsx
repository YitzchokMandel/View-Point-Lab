// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { NO_ACCESS } from "@/config/live";
import { LiveUpdates } from "@/app/(member)/boards/live-updates";

/** Stands in for the browser's WebSocket, so a test can ring the bell itself. */
class Line {
  static all: Line[] = [];
  onopen?: () => void;
  onmessage?: () => void;
  onclose?: ((event: { code: number }) => void) | null;
  close = vi.fn();
  constructor(readonly url: string) {
    Line.all.push(this);
  }
}
const ask = vi.fn();
const answer = (latest: number, ...changes: { name: string; text: string }[]) => Response.json({ latest, access: "owner", changes });
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const line = () => Line.all.at(-1)!;
const ring = () => act(async () => Line.all.at(-1)!.onmessage?.());
const show = (paused = false) => (
  <>
    <div data-updates />
    <LiveUpdates boardId="trip" latest={1} access="owner" paused={paused} />
  </>
);

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("WebSocket", Line);
  vi.stubGlobal("fetch", ask);
  Line.all = [];
  refresh.mockReset();
  ask.mockReset().mockImplementation(async () => answer(1));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("opens one line for the board, and closes it when leaving the page", async () => {
  const page = render(show(), { reactStrictMode: true });
  await wait(0);
  expect(Line.all.map((l) => l.url)).toEqual(["ws://localhost:3000/live?board=trip"]);
  page.unmount();
  expect(Line.all[0].close).toHaveBeenCalledOnce();
});

it("shows a change as soon as the bell rings", async () => {
  render(show());
  await wait(0);
  expect(ask).not.toHaveBeenCalled();
  ask.mockImplementation(async () => answer(2, { name: "Bob", text: 'added "Buy milk"' }));
  await ring();
  expect(ask).toHaveBeenCalledExactlyOnceWith("/api/boards/trip/changes?after=1");
  expect(refresh).toHaveBeenCalledOnce();
  expect(screen.getByText('Bob added "Buy milk"')).toBeTruthy();
});

it("looks again after a card is dropped, if the bell rang while dragging", async () => {
  const page = render(show(true));
  await wait(0);
  await ring();
  expect(ask).not.toHaveBeenCalled(); // The board must not move under the pointer.
  await act(async () => page.rerender(show(false)));
  expect(ask).toHaveBeenCalledOnce();
});

it("looks again if the bell rings while it's still asking", async () => {
  render(show());
  await wait(0);
  let reply = (_: Response) => {};
  ask.mockImplementationOnce(() => new Promise<Response>((done) => (reply = done)));
  await ring();
  await ring();
  await ring();
  expect(ask).toHaveBeenCalledOnce();
  await act(async () => reply(answer(1)));
  expect(ask).toHaveBeenCalledTimes(2);
});

it("calls back after losing the connection, waits longer each time, and catches up", async () => {
  vi.spyOn(Math, "random").mockReturnValue(1);
  render(show());
  await wait(0);
  for (const [lines, seconds] of [[1, 1], [2, 2], [3, 4], [4, 8], [5, 16], [6, 30], [7, 30]]) {
    await act(async () => line().onclose?.({ code: 1006 }));
    await wait(seconds * 1000 - 1);
    expect(Line.all).toHaveLength(lines);
    await wait(1);
    expect(Line.all).toHaveLength(lines + 1);
  }
  ask.mockClear();
  await act(async () => line().onopen?.());
  expect(ask).toHaveBeenCalledOnce();
  await act(async () => line().onclose?.({ code: 1006 })); // It worked, so the waiting starts at 1 second again.
  await wait(1000);
  expect(Line.all).toHaveLength(9);
});

it("doesn't call back after losing access or leaving the page", async () => {
  const page = render(show());
  await wait(0);
  await act(async () => line().onclose?.({ code: NO_ACCESS }));
  await wait(50_000);
  expect(Line.all).toHaveLength(1);
  page.unmount();
  render(show()).unmount();
  await wait(50_000);
  expect(Line.all).toHaveLength(1);
});

it("still checks once a minute as a backup", async () => {
  render(show());
  await wait(59_000);
  expect(ask).not.toHaveBeenCalled();
  await wait(1000);
  expect(ask).toHaveBeenCalledOnce();
});
