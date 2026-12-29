// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const createCardAction = vi.hoisted(() => vi.fn());
// The server side has its own tests. Here we only check that the page calls it.
vi.mock("@/app/(member)/boards/actions", () => ({
  createCardAction,
  createListAction: vi.fn(),
  deleteListAction: vi.fn(),
  moveCardAction: vi.fn(),
  updateListAction: vi.fn(),
}));
vi.mock("@/app/(member)/boards/card-window", () => ({ CardWindow: () => null }));

import { Lists } from "@/app/(member)/boards/lists";

const allowed = { editCards: true, deleteCards: true, manageLists: true, manageLabels: true, changeLook: true };

beforeEach(() => {
  createCardAction.mockReset().mockResolvedValue({ id: "todo" });
  render(
    <Lists
      boardId="board"
      lists={[{ id: "todo", name: "To do", icon: null, cards: [] }]}
      labels={[]}
      members={[]}
      me={{ id: "ada", isOwner: true }}
      showTimes={false}
      allowed={allowed}
    />,
  );
});
afterEach(cleanup);

const field = () => screen.getByLabelText<HTMLInputElement>("New card");
const clickAdd = () => fireEvent.click(screen.getByRole("button", { name: "Add card" }));

it("adds a card when the button is clicked, then empties the field", async () => {
  fireEvent.change(field(), { target: { value: "Buy milk" } });
  clickAdd();
  await waitFor(() => expect(createCardAction).toHaveBeenCalledExactlyOnceWith("todo", { title: "Buy milk" }));
  await waitFor(() => expect(field().value).toBe(""));
});

it("asks for a title when the field is empty", async () => {
  clickAdd();
  expect(await screen.findByText("Enter a card title.")).toBeTruthy();
  expect(createCardAction).not.toHaveBeenCalled();
});

it("shows the server's error and keeps what was typed", async () => {
  createCardAction.mockResolvedValue({ error: "Log in and try again." });
  fireEvent.change(field(), { target: { value: "Buy milk" } });
  clickAdd();
  expect((await screen.findByRole("alert")).textContent).toBe("Log in and try again.");
  expect(field().value).toBe("Buy milk");
});
