import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import PaymentReturnPage from ".";
import { captureAndFinalizePaymentService } from "@/services";

vi.mock("@/services", () => ({ captureAndFinalizePaymentService: vi.fn() }));

const visit = (url) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/payment-return" element={<PaymentReturnPage />} />
        <Route path="/student-courses" element={<p>my courses</p>} />
      </Routes>
    </MemoryRouter>
  );

describe("PaymentReturnPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
  });

  it("confirms a Stripe payment with the session id", async () => {
    captureAndFinalizePaymentService.mockResolvedValue({ success: true });
    visit("/payment-return?provider=stripe&orderId=o1&session_id=cs_123");

    expect(await screen.findByText("my courses")).toBeInTheDocument();
    expect(captureAndFinalizePaymentService).toHaveBeenCalledWith("cs_123", "", "o1");
  });

  it("confirms a PayPal payment using the order saved before redirecting", async () => {
    sessionStorage.setItem("currentOrderId", JSON.stringify("o2"));
    captureAndFinalizePaymentService.mockResolvedValue({ success: true });
    visit("/payment-return?paymentId=PAYID-1&PayerID=P1");

    expect(await screen.findByText("my courses")).toBeInTheDocument();
    expect(captureAndFinalizePaymentService).toHaveBeenCalledWith("PAYID-1", "P1", "o2");
    expect(sessionStorage.getItem("currentOrderId")).toBeNull();
  });

  it("shows the server's reason when the payment is rejected", async () => {
    captureAndFinalizePaymentService.mockRejectedValue({ response: { data: { message: "Payment was not completed" } } });
    visit("/payment-return?provider=stripe&orderId=o1&session_id=cs_123");

    expect(await screen.findByText("Payment was not completed")).toBeInTheDocument();
    expect(screen.getByText("Payment not confirmed")).toBeInTheDocument();
  });

  it("does not call the API for an incomplete link", async () => {
    visit("/payment-return?provider=stripe");
    await waitFor(() => expect(screen.getByText("This payment link is incomplete.")).toBeInTheDocument());
    expect(captureAndFinalizePaymentService).not.toHaveBeenCalled();
  });
});
