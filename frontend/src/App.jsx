import { useEffect, useState } from "react";
import { NavLink, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { auth } from "./api.js";
import { useToast } from "./ui.jsx";
import Login from "./pages/Login.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Readiness from "./pages/Readiness.jsx";
import Events from "./pages/Events.jsx";
import Bookings from "./pages/Bookings.jsx";
import Waitlist from "./pages/Waitlist.jsx";
import Places from "./pages/Places.jsx";
import Installations from "./pages/Installations.jsx";
import Announcements from "./pages/Announcements.jsx";
import Notifications from "./pages/Notifications.jsx";
import PassCategories from "./pages/PassCategories.jsx";
import PassTemplate from "./pages/PassTemplate.jsx";
import PassUpload from "./pages/PassUpload.jsx";
import RoomUpload from "./pages/RoomUpload.jsx";
import AccoPortal from "./pages/AccoPortal.jsx";
import FestivalContent from "./pages/FestivalContent.jsx";
import MapGroups from "./pages/MapGroups.jsx";
import MapLabels from "./pages/MapLabels.jsx";
import PassOpens from "./pages/PassOpens.jsx";
import IssuedPasses from "./pages/IssuedPasses.jsx";
import Clubs from "./pages/Clubs.jsx";
import Moderation from "./pages/Moderation.jsx";
import Tasks from "./pages/Tasks.jsx";
import PrReps from "./pages/PrReps.jsx";
import Users from "./pages/Users.jsx";
import Settings from "./pages/Settings.jsx";

const NAV = [
  { group: "Overview", items: [
    { to: "/", label: "Dashboard", element: <Dashboard /> },
    { to: "/readiness", label: "App Store readiness", element: <Readiness /> },
  ] },
  { group: "Festival", items: [
    { to: "/events", label: "Events", element: <Events /> },
    { to: "/festival-days", label: "Festival days & guidelines", element: <FestivalContent /> },
    { to: "/bookings", label: "Bookings & tickets", element: <Bookings /> },
    { to: "/waitlist", label: "Waitlist", element: <Waitlist /> },
    { to: "/places", label: "Places", element: <Places /> },
    { to: "/installations", label: "Map installations", element: <Installations /> },
    { to: "/map-groups", label: "Map groups", element: <MapGroups /> },
    { to: "/map-labels", label: "Map labels", element: <MapLabels /> },
    { to: "/announcements", label: "Announcements", element: <Announcements /> },
    { to: "/notifications", label: "Push notifications", element: <Notifications /> },
  ] },
  { group: "Passes", items: [
    { to: "/passes/categories", label: "Pass categories", element: <PassCategories /> },
    { to: "/passes/design", match: "/passes/design/:kind?", label: "Pass designs", element: <PassTemplate /> },
    { to: "/passes/upload", match: "/passes/upload/:kind?", label: "Upload passes (CSV)", element: <PassUpload /> },
    { to: "/passes/issued", match: "/passes/issued/:kind?", label: "Issued passes", element: <IssuedPasses /> },
    { to: "/rooms", label: "Rooms (CSV)", element: <RoomUpload /> },
    { to: "/passes/acco-portal", label: "Internal acco portal", element: <AccoPortal /> },
    { to: "/passes/opens", label: "Pass page opens", element: <PassOpens /> },
  ] },
  { group: "Community", items: [
    { to: "/clubs", label: "Clubs", element: <Clubs /> },
    { to: "/moderation", label: "Moderation & reports", element: <Moderation /> },
    { to: "/tasks", label: "Tasks & submissions", element: <Tasks /> },
    { to: "/pr", label: "PR representatives", element: <PrReps /> },
  ] },
  { group: "People & system", items: [
    { to: "/users", label: "Users", element: <Users /> },
    { to: "/settings", label: "App settings", element: <Settings /> },
  ] },
];

// The events-only login (scope "events") sees just the Events page; the
// backend refuses everything else for it anyway.
const EVENTS_ONLY_NAV = [
  { group: "Festival", items: [
    { to: "/events", label: "Events", element: <Events eventsOnly /> },
  ] },
];

export default function App() {
  const { pathname } = useLocation();
  const toast = useToast();
  const [session, setSession] = useState(undefined);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    auth.session().then(setSession).catch(() => setSession(null));
    const ended = () => {
      setSession((current) => {
        if (current) toast.error("Your session ended. Sign in again.");
        return null;
      });
    };
    window.addEventListener("admin-session-ended", ended);
    return () => window.removeEventListener("admin-session-ended", ended);
  }, [toast]);

  if (session === undefined) return <div className="center muted">Loading…</div>;
  if (!session) return <Login onSignedIn={setSession} />;

  const eventsOnly = session.scope === "events";
  const nav = eventsOnly ? EVENTS_ONLY_NAV : NAV;

  const logout = async () => {
    await auth.logout().catch(() => {});
    setSession(null);
  };

  return (
    <div className={`shell ${menuOpen ? "menu-open" : ""}`}>
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">MI</span>
          <div>
            <strong>Mood Indigo</strong>
            <span className="muted small">Admin panel</span>
          </div>
        </div>
        <nav onClick={() => setMenuOpen(false)}>
          {nav.map((section) => (
            <div key={section.group} className="nav-group">
              <div className="nav-title">{section.group}</div>
              {section.items.map((item) => (
                <NavLink key={item.to} to={item.to} end={item.to === "/"} className={({ isActive }) => `nav-link ${isActive || (item.match && pathname.startsWith(item.match.replace("/:kind?", ""))) ? "nav-active" : ""}`}>
                  {item.label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-foot">
          <span className="muted small">Signed in as {session.username}</span>
          <button className="btn btn-small" onClick={logout}>Sign out</button>
        </div>
      </aside>
      <main className="content">
        <button className="btn menu-toggle" onClick={() => setMenuOpen((v) => !v)} aria-label="Menu">☰ Menu</button>
        {eventsOnly ? (
          <Routes>
            <Route path="/events" element={<Events eventsOnly />} />
            <Route path="*" element={<Navigate to="/events" replace />} />
          </Routes>
        ) : (
        <Routes>
          {NAV.flatMap((s) => s.items).map((item) => (
            <Route key={item.to} path={item.match || item.to} element={item.element} />
          ))}
          {/* Links from before pass categories existed. */}
          {["/passes/template", "/passes/day/template", "/passes/accommodation/template"].map((path) => <Route key={path} path={path} element={<Navigate to="/passes/design" replace />} />)}
          {["/passes/day/upload", "/passes/accommodation/upload", "/passes/registrations", "/passes/day/registrations", "/passes/accommodation/registrations"].map((path) => <Route key={path} path={path} element={<Navigate to="/passes/upload" replace />} />)}
          {["/passes/day/issued", "/passes/accommodation/issued"].map((path) => <Route key={path} path={path} element={<Navigate to="/passes/issued" replace />} />)}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        )}
      </main>
    </div>
  );
}
