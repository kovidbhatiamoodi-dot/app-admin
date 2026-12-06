import { api } from "../api.js";
import { Badge, Card, Loading, confirmAction, useAction, useLoad } from "../ui.jsx";

// One switch for the whole event-ticket side of the app (features.booking).
// Off: the app hides "View my events", Reserve / Join waitlist, My bookings,
// My schedule and ticket guidelines, and the backend refuses booking,
// cancelling, waitlist joins and ticket QRs. Festival entry / day passes are a
// separate feature and are not affected.
export default function EventBookingSwitch({ config: shared, onSaved }) {
  const own = useLoad(() => (shared ? Promise.resolve(null) : api.get("app-config/admin")), [!!shared]);
  const state = shared || own;
  const [busy, run] = useAction();
  const features = state.data?.config?.features;
  const on = features?.booking !== false;

  const toggle = async () => {
    const next = !on;
    const text = next
      ? "Turn event booking ON? Students will see event tickets, Reserve / Join waitlist and My bookings in the app again."
      : "Turn event booking OFF? Event tickets, Reserve / Join waitlist, My bookings and ticket QR codes disappear from the app, and the backend stops accepting bookings. Entry passes are not affected.";
    if (!confirmAction(text)) return;
    const ok = await run(
      () => api.put("app-config/features", { value: { ...features, booking: next } }),
      `Event booking ${next ? "ON" : "OFF"} — live in the app now`,
    );
    if (ok) (onSaved || state.reload)();
  };

  return (
    <Card
      title="Event booking"
      actions={
        <button className={`btn btn-small ${on ? "" : "btn-primary"}`} disabled={busy || !features} onClick={toggle}>
          {on ? "Turn OFF" : "Turn ON"}
        </button>
      }
    >
      <Loading state={state}>
        {features && (
          <>
            <p>
              Status: <Badge value={on ? "ON" : "OFF"} tone={on ? "good" : "bad"} />
            </p>
            <p className="muted small">
              {on
                ? "Event tickets are live: students can reserve events, join waitlists and open their QR tickets."
                : "Hidden in the app: View my events, Reserve / Join waitlist, My bookings, My schedule, ticket guidelines and ticket QR codes. Events stay browsable. Entry passes are not affected."}
            </p>
          </>
        )}
      </Loading>
    </Card>
  );
}
