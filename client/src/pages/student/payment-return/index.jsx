import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { captureAndFinalizePaymentService } from "@/services";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

// Where the provider sends the student back:
//   Stripe: /payment-return?provider=stripe&orderId=...&session_id=cs_...
//   PayPal: /payment-return?paymentId=PAYID-...&PayerID=...
function PaymentReturnPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const started = useRef(false); // React StrictMode runs effects twice in dev

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const params = new URLSearchParams(location.search);
    const isStripe = params.get("provider") === "stripe";
    const paymentId = isStripe ? params.get("session_id") : params.get("paymentId");
    const payerId = isStripe ? "" : params.get("PayerID");
    const orderId = params.get("orderId") || JSON.parse(sessionStorage.getItem("currentOrderId") || "null");

    if (!paymentId || !orderId || (!isStripe && !payerId)) {
      setError("This payment link is incomplete.");
      return;
    }

    // The server checks with Stripe/PayPal that the money arrived before enrolling
    captureAndFinalizePaymentService(paymentId, payerId, orderId)
      .then((response) => {
        if (response?.success) {
          sessionStorage.removeItem("currentOrderId");
          navigate("/student-courses", { replace: true });
        } else {
          setError(response?.message || "We could not confirm your payment.");
        }
      })
      .catch((e) => setError(e?.response?.data?.message || "We could not confirm your payment."));
  }, [location.search, navigate]);

  return (
    <div className="page-wrap flex min-h-[60vh] items-center justify-center">
      <Card className="max-w-md text-center">
        <CardHeader>
          <CardTitle>{error ? "Payment not confirmed" : "Confirming your enrollment"}</CardTitle>
          <CardDescription>
            {error || "Please wait while we finalize your payment and unlock the course."}
          </CardDescription>
        </CardHeader>
        {error && (
          <CardContent className="space-y-2">
            <p className="text-xs text-muted-foreground">
              If you were charged, your course will unlock automatically within a few minutes.
            </p>
            <Button variant="outline" onClick={() => navigate("/courses")}>
              Back to courses
            </Button>
          </CardContent>
        )}
      </Card>
    </div>
  );
}

export default PaymentReturnPage;
