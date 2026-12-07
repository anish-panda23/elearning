import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AnswerFeedback } from "./AICourseAssistantWidget";

const okResponse = () => ({ ok: true, json: async () => ({ success: true }) });
const sentBodies = () => fetch.mock.calls.map(([, options]) => JSON.parse(options.body));

describe("AnswerFeedback", () => {
  beforeEach(() => {
    sessionStorage.setItem("accessToken", JSON.stringify("test-token"));
    global.fetch = vi.fn().mockResolvedValue(okResponse());
  });

  it("sends a vote without the question or answer", async () => {
    render(<AnswerFeedback answerId="a1" question="What is NumPy?" answer="An answer" />);

    await userEvent.click(screen.getByRole("button", { name: "Not helpful" }));

    await screen.findByText("Thanks for your feedback");
    const [url, options] = fetch.mock.calls[0];
    expect(url).toMatch(/\/ai\/feedback$/);
    expect(options.headers.Authorization).toBe("Bearer test-token");
    expect(sentBodies()[0]).toEqual({ answerId: "a1", rating: "down", consent: false });
    expect(screen.getByRole("button", { name: "Not helpful" })).toHaveAttribute("aria-pressed", "true");
  });

  it("only shows the consent box after a vote, and sends the text when it's ticked", async () => {
    render(<AnswerFeedback answerId="a1" question="What is NumPy?" answer="An answer" />);
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Helpful" }));
    await userEvent.click(await screen.findByRole("checkbox"));

    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    expect(sentBodies()[1]).toEqual({
      answerId: "a1",
      rating: "up",
      consent: true,
      question: "What is NumPy?",
      answer: "An answer",
    });
  });

  it("shows an error and keeps the old vote when saving fails", async () => {
    fetch.mockResolvedValueOnce({ ok: false, json: async () => ({ success: false }) });
    render(<AnswerFeedback answerId="a1" question="q" answer="a" />);

    await userEvent.click(screen.getByRole("button", { name: "Helpful" }));

    await screen.findByText("Couldn't save. Try again.");
    expect(screen.getByRole("button", { name: "Helpful" })).toHaveAttribute("aria-pressed", "false");
  });
});
