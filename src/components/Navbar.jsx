// src/components/Navbar.jsx

import React, { useEffect, useRef, useState } from "react";
import { Link, NavLink as RouterNavLink } from "react-router-dom";

import styled, { css, keyframes } from "styled-components";

import { useAuth } from "../context/AuthContext";
import { useThemeMode } from "../context/ThemeModeContext.jsx";

/* =========================
   Animations
========================= */

const slideIn = keyframes`
  from {
    transform: translateX(100%);
    opacity: 0;
  }

  to {
    transform: translateX(0);
    opacity: 1;
  }
`;

const fadeIn = keyframes`
  from { opacity: 0; }
  to { opacity: 1; }
`;

/* =========================
   Navbar
========================= */

export default function Navbar() {
  const [open, setOpen] = useState(false);

  const drawerRef = useRef(null);

  const { isAuthenticated, isAdmin, logout } = useAuth();

  const { mode, isDark, toggleMode } = useThemeMode();

  const closeMenu = () => setOpen(false);

  const handleLogout = () => {
    closeMenu();
    logout();
  };

  const profileHref = isAdmin ? "/admin/profile" : "/user-profile";

  const dashboardHref = isAdmin ? "/admin/dashboard" : "/user-dashboard";

  const dashboardLabel = isAdmin ? "Admin Dashboard" : "Dashboard";

  const profileLabel = isAdmin ? "Admin Profile" : "My Profile";

  const themeLabel = isDark ? "Switch to light mode" : "Switch to dark mode";

  /* =========================
     Mobile menu accessibility
  ========================= */

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;

    const previousFocus = document.activeElement;

    document.body.style.overflow = "hidden";

    const animationFrame = window.requestAnimationFrame(() => {
      drawerRef.current?.querySelector("button")?.focus();
    });

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        return;
      }

      if (event.key !== "Tab" || !drawerRef.current) {
        return;
      }

      const focusable = Array.from(
        drawerRef.current.querySelectorAll(
          'a[href], button:not([disabled]), [tabindex="0"]',
        ),
      );

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (!first || !last) return;

      const active = document.activeElement;

      if (!drawerRef.current.contains(active)) {
        event.preventDefault();

        if (event.shiftKey) {
          last.focus();
        } else {
          first.focus();
        }

        return;
      }

      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    const handleResize = () => {
      if (window.innerWidth > 1020) {
        setOpen(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    window.addEventListener("resize", handleResize);

    return () => {
      window.cancelAnimationFrame(animationFrame);

      document.body.style.overflow = previousOverflow;

      document.removeEventListener("keydown", handleKeyDown);

      window.removeEventListener("resize", handleResize);

      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus();
      }
    };
  }, [open]);

  return (
    <>
      <Bar data-mode={mode}>
        <Container>
          <Inner>
            <Brand to="/" aria-label="KnockoutCodes home">
              <LogoBadge aria-hidden="true">🥊</LogoBadge>

              <BrandText>
                <BrandTitle>
                  Knockout<span>Codes</span>
                </BrandTitle>

                <BrandSub>Train. Build. Dominate.</BrandSub>
              </BrandText>
            </Brand>

            {/* Desktop navigation */}

            <DesktopNav aria-label="Main navigation">
              <NavLink to="/ebooks">eBooks</NavLink>

              <NavLink to="/contact">Contact</NavLink>

              <NavLink to="/faq">FAQ</NavLink>

              {isAuthenticated && (
                <>
                  <NavLink to={dashboardHref}>{dashboardLabel}</NavLink>

                  <NavLink to={profileHref}>{profileLabel}</NavLink>
                </>
              )}

              <NavDivider aria-hidden="true" />

              <ThemeButton
                type="button"
                onClick={toggleMode}
                aria-label={themeLabel}
                title={themeLabel}
              >
                <ThemeIcon aria-hidden="true">{isDark ? "☀" : "☾"}</ThemeIcon>
              </ThemeButton>

              {isAuthenticated ? (
                <LogoutButton type="button" onClick={handleLogout}>
                  Logout
                </LogoutButton>
              ) : (
                <CtaLink to="/login">
                  <span>Login</span>

                  <Arrow aria-hidden="true">→</Arrow>
                </CtaLink>
              )}
            </DesktopNav>

            {/* Mobile navigation controls */}

            <MobileActions>
              <ThemeButton
                type="button"
                onClick={toggleMode}
                aria-label={themeLabel}
                title={themeLabel}
              >
                <ThemeIcon aria-hidden="true">{isDark ? "☀" : "☾"}</ThemeIcon>
              </ThemeButton>

              <MenuButton
                type="button"
                aria-label="Open navigation menu"
                aria-expanded={open}
                aria-controls={open ? "knockoutcodes-nav-drawer" : undefined}
                onClick={() => setOpen(true)}
              >
                <MenuIcon aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </MenuIcon>
              </MenuButton>
            </MobileActions>
          </Inner>
        </Container>
      </Bar>

      {/* Mobile drawer */}

      {open && (
        <>
          <Overlay aria-hidden="true" onClick={closeMenu} />

          <Drawer
            ref={drawerRef}
            id="knockoutcodes-nav-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            tabIndex={-1}
          >
            <DrawerHeader>
              <DrawerBrand>
                <LogoBadge aria-hidden="true">🥊</LogoBadge>

                <DrawerBrandText>
                  <DrawerTitle>
                    Knockout<span>Codes</span>
                  </DrawerTitle>

                  <DrawerSub>Train. Build. Dominate.</DrawerSub>
                </DrawerBrandText>
              </DrawerBrand>

              <CloseButton
                type="button"
                aria-label="Close navigation menu"
                onClick={closeMenu}
              >
                <span aria-hidden="true">×</span>
              </CloseButton>
            </DrawerHeader>

            <DrawerBody>
              <DrawerLinks aria-label="Mobile navigation">
                <DrawerLink to="/ebooks" onClick={closeMenu}>
                  <span>eBooks</span>
                  <Arrow aria-hidden="true">→</Arrow>
                </DrawerLink>

                <DrawerLink to="/contact" onClick={closeMenu}>
                  <span>Contact</span>
                  <Arrow aria-hidden="true">→</Arrow>
                </DrawerLink>

                <DrawerLink to="/faq" onClick={closeMenu}>
                  <span>FAQ</span>
                  <Arrow aria-hidden="true">→</Arrow>
                </DrawerLink>

                {isAuthenticated ? (
                  <>
                    <DrawerLink to={dashboardHref} onClick={closeMenu}>
                      <span>{dashboardLabel}</span>

                      <Arrow aria-hidden="true">→</Arrow>
                    </DrawerLink>

                    <DrawerLink to={profileHref} onClick={closeMenu}>
                      <span>{profileLabel}</span>

                      <Arrow aria-hidden="true">→</Arrow>
                    </DrawerLink>

                    <DrawerLogoutButton type="button" onClick={handleLogout}>
                      <span>Logout</span>

                      <Arrow aria-hidden="true">→</Arrow>
                    </DrawerLogoutButton>
                  </>
                ) : (
                  <DrawerCtaLink to="/login" onClick={closeMenu}>
                    <span>Login</span>

                    <Arrow aria-hidden="true">→</Arrow>
                  </DrawerCtaLink>
                )}
              </DrawerLinks>

              <DrawerThemeButton
                type="button"
                onClick={toggleMode}
                aria-label={themeLabel}
              >
                <span>
                  {isDark ? "Switch to light mode" : "Switch to dark mode"}
                </span>

                <ThemeIcon aria-hidden="true">{isDark ? "☀" : "☾"}</ThemeIcon>
              </DrawerThemeButton>
            </DrawerBody>
          </Drawer>
        </>
      )}
    </>
  );
}

/* =========================
   Shared interactive styling
========================= */

const interactive = css`
  -webkit-tap-highlight-color: transparent;

  transition:
    transform 250ms ease,
    background 250ms ease,
    color 250ms ease,
    box-shadow 250ms ease,
    border-color 250ms ease;

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.champagne};

    outline-offset: 4px;
  }

  &:active {
    transform: translateY(1px);
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;

    &:hover,
    &:active {
      transform: none;
    }
  }
`;

/* =========================
   Main top bar
========================= */

const Bar = styled.header`
  position: sticky;
  top: 0;
  z-index: 80;

  padding-left: env(safe-area-inset-left, 0px);
  padding-right: env(safe-area-inset-right, 0px);

  background:
    radial-gradient(
      ellipse at 12% 0%,
      rgba(214, 182, 159, 0.14),
      transparent 46%
    ),
    linear-gradient(115deg, #3d261a 0%, #2f1b12 48%, #24140d 100%);

  color: ${({ theme }) => theme.colors.ivory};

  box-shadow:
    0 12px 36px rgba(28, 16, 11, 0.32),
    inset 0 1px 0 rgba(255, 255, 255, 0.06);

  &::after {
    content: "";

    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;

    height: 1px;

    background: linear-gradient(
      90deg,
      transparent,
      rgba(185, 135, 91, 0.65),
      transparent
    );

    pointer-events: none;
  }

  &[data-mode="light"] {
    background:
      radial-gradient(
        ellipse at top left,
        rgba(234, 208, 181, 0.18),
        transparent 48%
      ),
      linear-gradient(115deg, #4a2d20 0%, #3d261a 50%, #2f1b12 100%);
  }
`;

const Container = styled.div`
  width: 100%;

  max-width: ${({ theme }) => theme.layout.max};

  margin: 0 auto;

  padding-inline: clamp(12px, 3vw, 28px);
`;

const Inner = styled.div`
  min-height: 82px;

  display: flex;
  align-items: center;
  justify-content: space-between;

  gap: 18px;

  @media (max-width: 1020px) {
    min-height: 74px;
    gap: 12px;
  }

  @media (max-width: 420px) {
    min-height: 68px;
    gap: 8px;
  }
`;

/* =========================
   Brand identity
========================= */

const Brand = styled(Link)`
  display: flex;
  align-items: center;

  gap: 13px;
  min-width: 0;

  text-decoration: none;

  ${interactive}

  &:hover {
    transform: translateY(-1px);
  }

  @media (max-width: 420px) {
    gap: 8px;
  }
`;

const LogoBadge = styled.span`
  position: relative;

  width: 50px;
  height: 50px;

  flex: 0 0 50px;

  display: grid;
  place-items: center;

  border-radius: 16px;

  font-size: 1.5rem;
  line-height: 1;

  background:
    radial-gradient(
      circle at 28% 12%,
      rgba(234, 208, 181, 0.55),
      transparent 55%
    ),
    linear-gradient(145deg, #8e6041, #5a3825 48%, #2f1b12 100%);

  border: 1px solid rgba(234, 208, 181, 0.45);

  box-shadow:
    0 9px 20px rgba(0, 0, 0, 0.25),
    0 3px 0 rgba(28, 16, 11, 0.65),
    inset 0 2px 0 rgba(255, 255, 255, 0.16),
    inset 0 -3px 0 rgba(0, 0, 0, 0.15);

  @media (max-width: 420px) {
    width: 41px;
    height: 41px;
    flex-basis: 41px;

    border-radius: 13px;
    font-size: 1.25rem;
  }
`;

const BrandText = styled.div`
  display: grid;
  gap: 4px;
  min-width: 0;
`;

const BrandTitle = styled.span`
  color: ${({ theme }) => theme.colors.ivory};

  font-size: clamp(1.06rem, 1.6vw, 1.38rem);
  font-weight: 850;

  line-height: 1.1;
  letter-spacing: -0.045em;

  white-space: nowrap;

  overflow: hidden;
  text-overflow: ellipsis;

  span {
    color: ${({ theme }) => theme.colors.champagne};
  }

  @media (max-width: 420px) {
    font-size: 1.03rem;
  }
`;

const BrandSub = styled.span`
  color: ${({ theme }) => theme.colors.lightBrown};

  font-size: 0.61rem;
  font-weight: 650;

  letter-spacing: 0.15em;
  text-transform: uppercase;

  white-space: nowrap;

  @media (max-width: 420px) {
    font-size: 0.52rem;
    letter-spacing: 0.075em;
  }

  @media (max-width: 340px) {
    display: none;
  }
`;

/* =========================
   Desktop navigation
========================= */

const DesktopNav = styled.nav`
  display: flex;
  align-items: center;

  gap: clamp(8px, 1vw, 14px);

  @media (max-width: 1020px) {
    display: none;
  }
`;

const NavLink = styled(RouterNavLink)`
  position: relative;

  display: inline-flex;
  align-items: center;

  padding: 12px 9px;

  font-size: 0.85rem;
  font-weight: 650;

  color: ${({ theme }) => theme.colors.cream};

  text-decoration: none;
  white-space: nowrap;

  ${interactive}

  &::after {
    content: "";

    position: absolute;
    bottom: 4px;
    left: 9px;
    right: 9px;

    height: 2px;

    border-radius: 999px;

    background: ${({ theme }) => theme.colors.champagne};

    transform: scaleX(0);
    transform-origin: left;

    transition: transform 250ms ease;
  }

  &:hover,
  &[aria-current="page"] {
    color: ${({ theme }) => theme.colors.white};

    &::after {
      transform: scaleX(1);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    &::after {
      transition: none;
    }
  }
`;

const NavDivider = styled.span`
  width: 1px;
  height: 27px;

  background: linear-gradient(
    transparent,
    rgba(214, 182, 159, 0.32),
    transparent
  );

  margin-inline: 3px;
`;

const Arrow = styled.span`
  flex-shrink: 0;

  font-size: 1.1rem;
  line-height: 1;

  transition: transform 250ms ease;

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;

/* =========================
   Primary login button
========================= */

const CtaLink = styled(RouterNavLink)`
  display: inline-flex;
  align-items: center;
  justify-content: center;

  gap: 12px;

  min-height: 44px;

  padding: 10px 19px;

  border-radius: 12px;

  background: ${({ theme }) => theme.gradients.bronze};

  color: ${({ theme }) => theme.colors.espresso};

  font-size: 0.86rem;
  font-weight: 800;

  text-decoration: none;

  box-shadow:
    0 8px 22px rgba(185, 135, 91, 0.2),
    0 3px 0 #92613c,
    inset 0 1px 0 rgba(255, 255, 255, 0.55);

  ${interactive}

  &:hover {
    transform: translateY(-2px);

    background: linear-gradient(135deg, #fff9f2, #ead0b5 48%, #c49a76);

    box-shadow:
      0 12px 28px rgba(185, 135, 91, 0.28),
      0 3px 0 #92613c;

    ${Arrow} {
      transform: translateX(3px);
    }
  }

  &:active {
    transform: translateY(2px);

    box-shadow:
      0 3px 12px rgba(0, 0, 0, 0.16),
      inset 0 2px 4px rgba(90, 56, 37, 0.18);
  }

  @media (prefers-reduced-motion: reduce) {
    &:hover,
    &:active {
      transform: none;
    }

    &:hover ${Arrow} {
      transform: none;
    }
  }
`;

/* =========================
   Theme and mobile buttons
========================= */

const iconButton = css`
  width: 44px;
  height: 44px;

  flex-shrink: 0;

  display: inline-grid;
  place-items: center;

  padding: 0;

  border-radius: 12px;

  border: 1px solid rgba(214, 182, 159, 0.16);

  background: linear-gradient(
    145deg,
    rgba(214, 182, 159, 0.13),
    rgba(255, 255, 255, 0.025)
  );

  color: ${({ theme }) => theme.colors.champagne};

  box-shadow:
    0 5px 12px rgba(0, 0, 0, 0.12),
    inset 0 1px 0 rgba(255, 255, 255, 0.07);

  cursor: pointer;

  ${interactive}

  &:hover {
    border-color: rgba(214, 182, 159, 0.5);

    background: rgba(214, 182, 159, 0.18);
  }

  @media (max-width: 420px) {
    width: 40px;
    height: 40px;
  }
`;

const ThemeButton = styled.button`
  ${iconButton}

  ${({ theme }) =>
    theme.mode === "light" &&
    css`
      background: ${theme.gradients.bronze};
      color: ${theme.colors.espresso};

      &:hover {
        background: ${theme.colors.champagne};
      }
    `}
`;

const ThemeIcon = styled.span`
  display: inline-grid;
  place-items: center;

  font-size: 1.43rem;
  line-height: 1;

  flex-shrink: 0;
`;

const MobileActions = styled.div`
  display: none;

  align-items: center;
  gap: 7px;

  flex-shrink: 0;

  @media (max-width: 1020px) {
    display: flex;
  }
`;

const MenuButton = styled.button`
  ${iconButton}
`;

const MenuIcon = styled.span`
  width: 19px;

  display: grid;
  gap: 4px;

  span {
    height: 2px;
    width: 100%;

    background: currentColor;

    border-radius: 999px;
  }

  span:last-child {
    width: 72%;
    margin-left: auto;
  }
`;

/* =========================
   Logout button
========================= */

const LogoutButton = styled.button`
  min-height: 44px;

  padding: 10px 15px;

  border-radius: 12px;

  border: 1px solid rgba(229, 115, 115, 0.27);

  background: rgba(229, 115, 115, 0.07);

  color: #ffc3b9;

  font-size: 0.86rem;
  font-weight: 750;

  cursor: pointer;

  ${interactive}

  &:hover {
    color: #ffffff;

    border-color: rgba(229, 115, 115, 0.55);

    background: rgba(179, 56, 56, 0.45);
  }
`;

/* =========================
   Mobile overlay
========================= */

const Overlay = styled.div`
  position: fixed;
  inset: 0;

  z-index: 9998;

  background: rgba(28, 16, 11, 0.76);

  backdrop-filter: blur(8px);

  animation: ${fadeIn} 200ms ease both;

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;

/* =========================
   Premium mobile drawer
========================= */

const Drawer = styled.aside`
  position: fixed;
  inset: 0 0 0 auto;

  z-index: 9999;

  width: min(92vw, 420px);

  display: flex;
  flex-direction: column;

  overflow: hidden;

  background: ${({ theme }) => theme.gradients.surface};

  color: ${({ theme }) => theme.colors.textPrimary};

  box-shadow:
    -24px 0 65px rgba(28, 16, 11, 0.42),
    inset 1px 0 0 rgba(214, 182, 159, 0.18);

  animation: ${slideIn} 300ms cubic-bezier(0.22, 1, 0.36, 1) both;

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;

const DrawerHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;

  gap: 10px;

  flex-shrink: 0;

  padding: calc(21px + env(safe-area-inset-top, 0px)) 16px 21px;

  background: ${({ theme }) => theme.gradients.topBar};

  color: ${({ theme }) => theme.colors.ivory};

  box-shadow: 0 8px 25px rgba(28, 16, 11, 0.12);
`;

const DrawerBrand = styled.div`
  display: flex;
  align-items: center;

  gap: 11px;

  min-width: 0;
`;

const DrawerBrandText = styled.div`
  display: grid;
  gap: 4px;

  min-width: 0;
`;

const DrawerTitle = styled(BrandTitle)`
  font-size: 1.2rem;

  @media (max-width: 420px) {
    font-size: 1rem;
  }
`;

const DrawerSub = styled(BrandSub)`
  font-size: 0.57rem;
`;

const CloseButton = styled.button`
  ${iconButton}

  font-size: 1.8rem;
  line-height: 1;
`;

const DrawerBody = styled.div`
  flex: 1;

  min-height: 0;

  padding: 24px 16px calc(24px + env(safe-area-inset-bottom, 0px));

  overflow-y: auto;
  overscroll-behavior: contain;
`;

const DrawerLinks = styled.nav`
  display: grid;
  gap: 12px;
`;

const drawerItem = css`
  width: 100%;
  min-height: 58px;

  display: flex;
  align-items: center;
  justify-content: space-between;

  gap: 12px;

  padding: 15px 17px;

  border-radius: 14px;

  border: 1px solid ${({ theme }) => theme.colors.border};

  background: ${({ theme }) => theme.colors.surfaceGlass};

  color: ${({ theme }) => theme.colors.textPrimary};

  font-size: 0.95rem;
  font-weight: 700;

  text-decoration: none;
  text-align: left;

  box-shadow: 0 5px 16px rgba(28, 16, 11, 0.06);

  cursor: pointer;

  ${interactive}

  &:hover {
    border-color: ${({ theme }) => theme.colors.bronze};

    background: ${({ theme }) => theme.colors.surfaceElevated};

    transform: translateY(-1px);
  }

  &:focus-visible {
    outline-color: ${({ theme }) => theme.colors.focus};
  }

  @media (prefers-reduced-motion: reduce) {
    &:hover {
      transform: none;
    }
  }
`;

const DrawerLink = styled(RouterNavLink)`
  ${drawerItem}

  &[aria-current="page"] {
    background: ${({ theme }) => theme.colors.surfaceElevated};

    border-color: ${({ theme }) => theme.colors.bronze};
  }
`;

const DrawerCtaLink = styled(DrawerLink)`
  margin-top: 4px;

  color: ${({ theme }) => theme.colors.espresso};

  background: ${({ theme }) => theme.gradients.bronze};

  border-color: rgba(185, 135, 91, 0.55);

  box-shadow:
    0 9px 20px rgba(185, 135, 91, 0.18),
    0 3px 0 #92613c;

  &:hover,
  &[aria-current="page"] {
    color: ${({ theme }) => theme.colors.espresso};

    background: ${({ theme }) => theme.colors.champagne};
  }
`;

const DrawerLogoutButton = styled.button`
  ${drawerItem}

  color: ${({ theme }) => (theme.mode === "light" ? "#9e3737" : "#ffc3b9")};

  background: rgba(229, 115, 115, 0.08);

  border-color: rgba(179, 56, 56, 0.22);

  &:hover {
    background: rgba(179, 56, 56, 0.13);

    border-color: rgba(179, 56, 56, 0.5);
  }
`;

const DrawerThemeButton = styled.button`
  ${drawerItem}

  margin-top: 24px;

  color: ${({ theme }) => theme.colors.textSecondary};

  ${ThemeIcon} {
    color: ${({ theme }) => theme.colors.accent};
  }
`;
