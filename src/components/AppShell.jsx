import { useCallback, useEffect, useRef, useState } from "react";
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
  useNavigationType,
} from "react-router-dom";
import IconMenu from "~icons/streamline-ultimate/navigation-menu-1";
import { useCatalogNotices } from "../hooks/useCatalogNotices";
import { useCompactHeader } from "../hooks/useCompactHeader";
import { useEvenings } from "../hooks/useEvenings";
import { SuggestionsContext } from "../hooks/useSuggestions";
import { useSocial } from "../hooks/useSocial";
import { getContactEmail } from "../lib/contact";
import { hasSupabaseCredentials, supabase } from "../lib/supabaseClient";
import LanguageSelect from "./LanguageSelect";
import NotificationBell from "./NotificationBell";
import { msg, t, tRich } from "../lib/i18n";

const NAV_ITEMS = [
  { to: "/browse", label: msg("Composers") },
  { to: "/zibaldone", label: msg("Zibaldone") },
  { to: "/profile", label: msg("Profile") },
  { to: "/stats", label: msg("Discover") },
  { to: "/social", label: msg("Social") },
];

function AppShell() {
  const [user, setUser] = useState(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [isLogoutArmed, setIsLogoutArmed] = useState(false);
  const [authError, setAuthError] = useState("");
  const [copyNotice, setCopyNotice] = useState("");
  // "menu", "notifications" or null: only one header panel is open at a time.
  const [openPanel, setOpenPanel] = useState(null);
  // Changes when a journal entry was added outside of the current page.
  const [journalVersion, setJournalVersion] = useState(0);
  const closePanel = useCallback(() => setOpenPanel(null), []);
  const location = useLocation();
  const navigate = useNavigate();
  const navigationType = useNavigationType();
  const { headerRef, isCompact, isUnfolded } = useCompactHeader(
    openPanel === "menu",
    closePanel,
  );
  const social = useSocial(user?.id);
  const {
    evenings,
    suggestions,
    refresh: refreshEvenings,
  } = useEvenings(user?.id, journalVersion);
  const { notices: catalog, refresh: refreshCatalog } = useCatalogNotices(
    user?.id,
  );
  const contactEmail = getContactEmail();
  const logoutArmTimerRef = useRef(null);

  const notifyJournalChange = useCallback(
    () => setJournalVersion((previous) => previous + 1),
    [],
  );

  async function handleCopyContactEmail() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(contactEmail);
      } else {
        const input = document.createElement("textarea");
        input.value = contactEmail;
        document.body.appendChild(input);
        input.select();
        document.execCommand("copy");
        document.body.removeChild(input);
      }

      setCopyNotice(t("Email copied"));
      setTimeout(() => setCopyNotice(""), 1800);
    } catch {
      setCopyNotice(t("Copy failed"));
      setTimeout(() => setCopyNotice(""), 1800);
    }
  }

  function clearLogoutArmTimer() {
    if (logoutArmTimerRef.current) {
      clearTimeout(logoutArmTimerRef.current);
      logoutArmTimerRef.current = null;
    }
  }

  function resetLogoutArm() {
    clearLogoutArmTimer();
    setIsLogoutArmed(false);
  }

  function armLogout() {
    clearLogoutArmTimer();
    setIsLogoutArmed(true);
    logoutArmTimerRef.current = setTimeout(() => {
      setIsLogoutArmed(false);
      logoutArmTimerRef.current = null;
    }, 5000);
  }

  async function handleLogoutClick() {
    if (!hasSupabaseCredentials || !user) {
      return;
    }

    if (!isLogoutArmed) {
      armLogout();
      return;
    }

    setAuthError("");

    try {
      const { error } = await supabase.auth.signOut();

      if (error) {
        throw error;
      }

      resetLogoutArm();
    } catch (logoutError) {
      resetLogoutArm();
      setAuthError(logoutError.message || t("Unable to sign out right now."));
    }
  }

  useEffect(() => {
    if (!hasSupabaseCredentials) {
      setIsAuthLoading(false);
      return undefined;
    }

    let isMounted = true;

    async function loadUser() {
      const { data } = await supabase.auth.getUser();
      if (isMounted) {
        setUser(data.user || null);
        setIsAuthLoading(false);
      }
    }

    loadUser();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        navigate("/auth?mode=recovery");
      }

      setAuthError("");
      resetLogoutArm();
      loadUser();
    });

    return () => {
      isMounted = false;
      clearLogoutArmTimer();
      subscription.unsubscribe();
    };
    // Subscribe once: the handlers only use refs, setters and navigation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // Back and forward keep the position restored by the browser.
    if (navigationType !== "POP") {
      window.scrollTo(0, 0);
    }
  }, [location.pathname, navigationType]);

  useEffect(() => {
    if (!openPanel) {
      return undefined;
    }

    function handlePointerDown(event) {
      if (!headerRef.current?.contains(event.target)) {
        setOpenPanel(null);
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setOpenPanel(null);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openPanel, headerRef]);

  function togglePanel(panel) {
    setOpenPanel((previous) => (previous === panel ? null : panel));
  }

  function handleHeaderClick(event) {
    if (event.target.closest("a")) {
      setOpenPanel(null);
    }
  }

  return (
    <SuggestionsContext.Provider value={suggestions}>
      <div className="app-shell">
        <header
          ref={headerRef}
          className={`topbar ${isCompact ? "is-sticky" : ""} ${isCompact && !isUnfolded ? "is-compact" : ""}`}
          onClick={handleHeaderClick}
        >
          <div className="topbar-row">
            <Link className="brand" to="/browse">
              Opus35
            </Link>

            <div className="topbar-menu" id="primary-menu">
              <nav className="nav-links" aria-label={t("Primary navigation")}>
                {NAV_ITEMS.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      isActive ? "nav-link active" : "nav-link"
                    }
                  >
                    {t(item.label)}
                  </NavLink>
                ))}
              </nav>

              <LanguageSelect />

              {isAuthLoading ? (
                <div className="user-chip">{t("Checking session...")}</div>
              ) : user?.email ? (
                <div className="auth-quick-actions">
                  <div className="user-chip">
                    {social.username ? `@${social.username}` : user.email}
                  </div>
                  <button
                    className={`btn btn-small ${isLogoutArmed ? "btn-logout-armed" : ""}`}
                    onClick={handleLogoutClick}
                    type="button"
                  >
                    {isLogoutArmed ? t("Click again to logout") : t("Logout")}
                  </button>
                </div>
              ) : (
                <div className="auth-quick-actions">
                  <Link className="btn btn-small" to="/auth?mode=login">{t("Login")}</Link>
                  <Link className="btn btn-small" to="/auth?mode=signup">{t("Sign up")}</Link>
                </div>
              )}
            </div>

            <div className="topbar-tools">
              {user && (
                <NotificationBell
                  userId={user.id}
                  evenings={evenings}
                  invitations={social.invitations}
                  catalog={catalog}
                  onCatalogRefresh={refreshCatalog}
                  isOpen={openPanel === "notifications"}
                  onToggle={() => togglePanel("notifications")}
                  onRefresh={social.refresh}
                  onJournalChange={notifyJournalChange}
                />
              )}
              <button
                type="button"
                className="icon-btn menu-toggle-btn"
                aria-controls="primary-menu"
                aria-expanded={openPanel === "menu"}
                aria-label={t("Menu")}
                onClick={() => togglePanel("menu")}
              >
                <IconMenu aria-hidden="true" height="18" width="18" />
              </button>
            </div>
          </div>

          {!hasSupabaseCredentials && (
            <div className="env-warning">{t("Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env to activate auth and DB.")}</div>
          )}

          {authError && <div className="alert error">{authError}</div>}
        </header>

        {social.isLoaded &&
          !social.username &&
          location.pathname !== "/social" && (
            <div className="alert username-prompt">
              {tRich(
                "Choose a username so that friends can find you. <link>Choose it now</link>",
                { link: <Link to="/social" /> },
              )}
            </div>
          )}

        <Outlet
          context={{
            user,
            isAuthLoading,
            social,
            journalVersion,
            notifyJournalChange,
            refreshEvenings,
            refreshCatalog,
          }}
        />

        <footer className="app-footer" aria-label={t("App and sources")}>
          <div className="footer-top-grid">
            <section
              id="footer-contact"
              className="footer-col"
              aria-label={t("Contact and suggestions")}
            >
              <h3 className="footer-heading">{t("Contact")}</h3>
              <p className="footer-contact-text">{t("Contact us, suggest an artist, report a bug, ask a question or make a donation:")}</p>
              <div className="footer-email-row">
                <span className="footer-email-value">{contactEmail}</span>
                <button
                  type="button"
                  className="footer-copy-btn"
                  aria-label={t("Copy contact email")}
                  onClick={handleCopyContactEmail}
                >
                  <svg
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                    width="14"
                    height="14"
                  >
                    <path
                      d="M9 9h10v12H9zM5 3h10v4H7v10H5z"
                      fill="currentColor"
                    />
                  </svg>
                </button>
              </div>
              {copyNotice && <p className="footer-copy-notice">{copyNotice}</p>}
            </section>

            <section className="footer-col" aria-label={t("Navigation")}>
              <h3 className="footer-heading">{t("Navigation")}</h3>
              <ul className="footer-link-list">
                <li>
                  <Link to="/browse">{t("Composers")}</Link>
                </li>
                <li>
                  <Link to="/zibaldone">{t("Zibaldone")}</Link>
                </li>
                <li>
                  <Link to="/profile">{t("Profile")}</Link>
                </li>
                <li>
                  <Link to="/stats">{t("Discover")}</Link>
                </li>
                <li>
                  <Link to="/social">{t("Social")}</Link>
                </li>
              </ul>
            </section>

            <section className="footer-col" aria-label={t("Sources")}>
              <h3 className="footer-heading">{t("Sources")}</h3>
              <ul className="footer-link-list">
                <li>
                  <a
                    href="https://openopus.org/"
                    target="_blank"
                    rel="noreferrer"
                  >
                    OpenOpus API
                  </a>
                </li>
                <li>
                  <a
                    href="https://en.wikipedia.org/wiki/Main_Page"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Wikipedia
                  </a>
                </li>
              </ul>
            </section>

            <section className="footer-col" aria-label={t("About Opus35")}>
              <h3 className="footer-heading">{t("About Opus35")}</h3>
              <p className="text-muted footer-text">{t("Classical catalog and private listening journal.")}</p>
              <p className="text-muted footer-text">{t("Source data may vary by provider and can be incomplete for some works.")}</p>
            </section>
          </div>

          <div className="footer-bottom-bar" aria-label={t("Footer utility links")}>
            <div className="footer-bottom-links">
              <Link to="/profile">{t("My Profile")}</Link>
            </div>
            <p className="footer-copyright">
              © {new Date().getFullYear()} Opus35
            </p>
          </div>
        </footer>
      </div>
    </SuggestionsContext.Provider>
  );
}

export default AppShell;
