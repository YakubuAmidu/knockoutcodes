import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import styled, { css } from "styled-components";
import { useSelector } from "react-redux";
import {
  LayoutDashboard, GraduationCap, BookOpen, ShoppingBag, ReceiptText,
  MessageSquare, UserRound, ShieldCheck, MonitorSmartphone, ClipboardList,
  Menu, X, ChevronRight, LogOut, House, CircleHelp, Mail, Star,
} from "lucide-react";
import { useToast } from "../components/Toast";

// Private account destinations and selected public discovery and support links.
// Detail/player/payment-return routes remain contextual, not menu destinations.
const groups = [
  {
    label: "Overview",
    links: [
      { label: "Dashboard", to: "/user-dashboard", icon: LayoutDashboard, detail: "Your account overview" },
    ],
  },
  {
    label: "My learning & purchases",
    links: [
      { label: "My Courses", to: "/my-courses", icon: GraduationCap, detail: "Your enrolled courses", related: ["/course-player"] },
      { label: "My eBooks", to: "/my-ebooks", icon: BookOpen, detail: "Your digital library" },
      { label: "My Enrollments", to: "/enrollment", icon: ClipboardList, detail: "View your enrollment" },
      { label: "My Products", to: "/dashboard/products", icon: ShoppingBag, detail: "Your purchased products" },
      { label: "My Orders", to: "/dashboard/my-orders", icon: ReceiptText, detail: "Your orders and payments" },
    ],
  },
  {
    label: "Account & security",
    links: [
      { label: "My Messages", to: "/my-messages", icon: MessageSquare, detail: "Your private conversations" },
      { label: "My Testimonials", to: "/my-testimonials", icon: Star, detail: "Manage your experience and approval status" },
      { label: "My Profile", to: "/user-profile", icon: UserRound, detail: "Your personal information" },
      { label: "Sign-in & Security", to: "/sign-in-methods", icon: ShieldCheck, detail: "Your authentication settings" },
      { label: "Manage Devices", to: "/manage-devices", icon: MonitorSmartphone, detail: "Your connected devices" },
    ],
  },
  {
    label: "Explore & support",
    links: [
      { label: "Home", to: "/home", icon: House, detail: "KnockoutCodes homepage" },
      { label: "Browse eBooks", to: "/ebooks", icon: BookOpen, detail: "Discover digital editions" },
      { label: "Browse Courses", to: "/courses", icon: GraduationCap, detail: "Explore available training" },
      { label: "Shop Products", to: "/products", icon: ShoppingBag, detail: "Browse boxing equipment" },
      { label: "FAQ", to: "/faq", icon: CircleHelp, detail: "Frequently asked questions" },
      { label: "Contact", to: "/contact", icon: Mail, detail: "Contact KnockoutCodes" },
    ],
  },
];

const links = groups.flatMap((group) => group.links);
const quickPaths = ["/user-dashboard", "/my-courses", "/my-ebooks", "/dashboard/my-orders"];
const quickLinks = quickPaths.map((path) => links.find((link) => link.to === path));

function matchesPath(pathname, path) {
  return pathname === path || pathname.startsWith(`${path}/`);
}

function isActive(pathname, link) {
  return [link.to, ...(link.related || [])].some((path) => matchesPath(pathname, path));
}

export default function UserNavbar({ currentUser, onLogout }) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const dialogRef = useRef(null);
  const menuRef = useRef(null);
  const closeRef = useRef(null);
  const drawerId = useId();
  const titleId = useId();
  const { showToast } = useToast();
  const rawNotifications = useSelector((state) => state?.userDashboard?.stats?.notificationsCount || 0);
  const count = Math.max(0, Math.floor(Number(rawNotifications) || 0));
  const countLabel = count > 99 ? "99+" : String(count);
  const name = typeof currentUser?.name === "string" && currentUser.name.trim()
    ? currentUser.name.trim() : "Member";
  const initials = useMemo(() => name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase(), [name]);

  useEffect(() => { setOpen(false); }, [pathname]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
      closeRef.current?.focus();
      const previous = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => { document.body.style.overflow = previous; };
    }
    if (dialog.open) {
      dialog.close();
      menuRef.current?.focus();
    }
  }, [open]);

  async function handleLogout() {
    if (!onLogout || loggingOut) return;
    setLoggingOut(true);
    setOpen(false);
    try {
      await onLogout();
      showToast("Logged out successfully", "success");
    } catch {
      showToast("Unable to log out. Please try again.", "error");
    } finally {
      setLoggingOut(false);
    }
  }

  // AppShell only mounts this component for an authenticated non-admin user.
  // Never render account navigation until the current user is available.
  if (!currentUser) return null;

  return (
    <Bar aria-label="Member navigation">
      <Inner>
        <Brand to="/home" aria-label="KnockoutCodes home">
          <Mark aria-hidden="true">KC</Mark>
          <BrandText>
            <strong>KnockoutCodes</strong>
            <span>Member account</span>
          </BrandText>
        </Brand>

        <QuickNav aria-label="Member shortcuts">
          {quickLinks.map((link) => {
            const Icon = link.icon;
            const active = isActive(pathname, link);
            return (
              <QuickLink key={link.to} to={link.to} $active={active} aria-current={active ? "page" : undefined}>
                <Icon size={17} aria-hidden="true" />
                {link.label}
                {link.to === "/user-dashboard" && count > 0 && <Count aria-label={`${count} notifications`}>{countLabel}</Count>}
              </QuickLink>
            );
          })}
        </QuickNav>

        <AccountActions>
          <ProfileLink to="/user-profile" aria-label="My profile">
            <Avatar aria-hidden="true">{initials}</Avatar>
            <ProfileMeta><strong>{name}</strong><span>My profile</span></ProfileMeta>
          </ProfileLink>
          <MenuButton ref={menuRef} type="button" onClick={() => setOpen(true)} aria-expanded={open} aria-controls={drawerId} aria-label="Open all account links">
            <Menu size={22} aria-hidden="true" />
            <span>Menu</span>
          </MenuButton>
        </AccountActions>
      </Inner>

      <Drawer
        ref={dialogRef}
        id={drawerId}
        aria-labelledby={titleId}
        onCancel={(event) => { event.preventDefault(); setOpen(false); }}
        onClose={() => setOpen(false)}
        onClick={(event) => { if (event.target === event.currentTarget) setOpen(false); }}
      >
        <DrawerInner>
          <DrawerHeader>
            <div>
              <DrawerTitle id={titleId}>My account</DrawerTitle>
            </div>
            <IconButton ref={closeRef} type="button" aria-label="Close account menu" onClick={() => setOpen(false)}>
              <X size={23} aria-hidden="true" />
            </IconButton>
          </DrawerHeader>

          <AccountCard to="/user-profile" onClick={() => setOpen(false)}>
            <LargeAvatar aria-hidden="true">{initials}</LargeAvatar>
            <AccountCardText><strong>{name}</strong><span>View my profile</span></AccountCardText>
            <ChevronRight size={19} aria-hidden="true" />
          </AccountCard>

          <DrawerNav aria-label="Account navigation and support">
            {groups.map((group) => (
              <Group key={group.label}>
                <GroupTitle>{group.label}</GroupTitle>
                {group.links.map((link) => {
                  const Icon = link.icon;
                  const active = isActive(pathname, link);
                  return (
                    <DrawerLink key={link.to} to={link.to} $active={active} aria-current={active ? "page" : undefined} onClick={() => setOpen(false)}>
                      <LinkIcon><Icon size={20} strokeWidth={1.8} aria-hidden="true" /></LinkIcon>
                      <LinkText><strong>{link.label}</strong><span>{link.detail}</span></LinkText>
                      {link.to === "/user-dashboard" && count > 0 ? <Count aria-label={`${count} notifications`}>{countLabel}</Count> : <ChevronRight size={17} aria-hidden="true" />}
                    </DrawerLink>
                  );
                })}
              </Group>
            ))}
          </DrawerNav>

          {onLogout && <DrawerFooter>
            <LogoutButton type="button" onClick={handleLogout} disabled={loggingOut}>
              <LogOut size={19} aria-hidden="true" />
              {loggingOut ? "Signing out…" : "Sign out"}
            </LogoutButton>
          </DrawerFooter>}
        </DrawerInner>
      </Drawer>
    </Bar>
  );
}

const palette = css`
  --kn-surface: ${({ theme }) => theme.mode === "light" ? "#fff9f2" : "#25170f"};
  --kn-panel: ${({ theme }) => theme.mode === "light" ? "#f3e6d9" : "#342116"};
  --kn-panel-soft: ${({ theme }) => theme.mode === "light" ? "#faf0e5" : "#2c1b13"};
  --kn-text: ${({ theme }) => theme.mode === "light" ? "#2f1b12" : "#fff9f2"};
  --kn-muted: ${({ theme }) => theme.mode === "light" ? "#73533e" : "#c9ae99"};
  --kn-accent: ${({ theme }) => theme.mode === "light" ? "#865737" : "#d6b69f"};
  --kn-active: ${({ theme }) => theme.mode === "light" ? "#e6cbb3" : "#513523"};
  --kn-hover: ${({ theme }) => theme.mode === "light" ? "#eadacc" : "#432a1b"};
  --kn-shadow: ${({ theme }) => theme.mode === "light" ? "rgba(75,43,23,.12)" : "rgba(0,0,0,.36)"};
  color: var(--kn-text);
  color-scheme: ${({ theme }) => theme.mode === "light" ? "light" : "dark"};
  & * { box-sizing: border-box; }
  & a:focus-visible, & button:focus-visible { outline: 2px solid var(--kn-accent); outline-offset: 3px; }
  & button { font: inherit; }
  @media (prefers-reduced-motion: reduce) { &, & * { transition: none !important; animation: none !important; } }
`;

const Bar = styled.header`
  ${palette}
  position: sticky;
  top: 0;
  z-index: 50;
  width: 100%;
  background: radial-gradient(ellipse at 6% 0%, var(--kn-panel) 0%, transparent 46%), var(--kn-surface);
  box-shadow: 0 10px 35px var(--kn-shadow);
`;

const Inner = styled.div`
  width: 100%;
  max-width: ${({ theme }) => theme.layout?.max || "1440px"};
  margin: auto;
  min-height: 76px;
  padding: 10px clamp(14px, 2.8vw, 34px);
  display: flex;
  align-items: center;
  gap: clamp(12px, 2vw, 30px);
  @media (max-width: 600px) { min-height: 68px; padding: 9px 12px; gap: 10px; }
`;

const Brand = styled(Link)`
  display: flex;
  align-items: center;
  gap: 11px;
  color: var(--kn-text);
  text-decoration: none;
  flex-shrink: 0;
  min-width: 0;
  @media (max-width: 380px) { gap: 7px; }
`;

const Mark = styled.span`
  width: 46px; height: 46px; flex: 0 0 46px;
  border-radius: 14px;
  display: grid; place-items: center;
  background: linear-gradient(145deg, #e2bfa0 1%, #b57d51 45%, #704226 100%);
  color: #21130c; font-size: 16px; font-weight: 950; letter-spacing: .08em;
  box-shadow: 0 6px 18px var(--kn-shadow), inset 0 1px 0 rgba(255,255,255,.55);
  @media (max-width: 380px) { width:38px; height:38px; flex-basis:38px; }
`;

const BrandText = styled.span`
  display: grid; gap: 3px;
  strong { font-size: clamp(13px, 1.3vw, 17px); font-weight: 900; letter-spacing: -.03em; }
  span { font-size: 11px; font-weight: 600; color: var(--kn-muted); }
  @media (max-width: 380px) { span { font-size: 10px; } }
`;

const QuickNav = styled.nav`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  margin-inline: auto;
  @media (max-width: 1050px) { display: none; }
`;

const QuickLink = styled(Link)`
  display: inline-flex; align-items: center; justify-content: center; gap: 7px;
  min-height: 42px; padding: 9px 12px; border-radius: 10px;
  text-decoration: none; white-space: nowrap;
  font-size: 13px; font-weight: 750;
  color: ${({ $active }) => $active ? "var(--kn-text)" : "var(--kn-muted)"};
  background: ${({ $active }) => $active ? "var(--kn-active)" : "transparent"};
  transition: background .18s ease, color .18s ease;
  &:hover { background: var(--kn-hover); color: var(--kn-text); }
`;

const AccountActions = styled.div`
  margin-left: auto;
  flex: 0 0 auto;
  display: flex; align-items: center; gap: 10px;
`;

const ProfileLink = styled(Link)`
  display: flex; align-items: center; gap: 9px;
  text-decoration: none; color: var(--kn-text);
  @media (max-width: 660px) { display: none; }
`;

const Avatar = styled.span`
  width: 40px; height: 40px; flex: 0 0 40px;
  border-radius: 50%; display: grid; place-items: center;
  background: var(--kn-active); color: var(--kn-text);
  font-weight: 850; font-size: 13px; letter-spacing: .04em;
  box-shadow: 0 4px 12px var(--kn-shadow);
`;

const ProfileMeta = styled.span`
  display: grid; gap: 3px; max-width: 112px;
  strong { font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  span { font-size: 11px; color: var(--kn-muted); }
  @media (max-width: 760px) { display: none; }
`;

const MenuButton = styled.button`
  display: flex; align-items: center; justify-content: center; gap: 8px;
  min-height: 46px; padding: 0 14px; border: 0; border-radius: 13px;
  background: linear-gradient(145deg, #e1bc9d, #bb855a);
  color: #2a190e; font-weight: 850; cursor: pointer;
  box-shadow: 0 6px 16px var(--kn-shadow), inset 0 1px 0 rgba(255,255,255,.5);
  transition: filter .18s ease, transform .18s ease;
  &:hover { filter: brightness(1.06); transform: translateY(-1px); }
  @media (max-width: 420px) { width: 44px; min-height: 44px; padding: 0; span { display: none; } }
`;

const Drawer = styled.dialog`
  ${palette}
  position: fixed; inset: 0 0 0 auto; margin: 0; padding: 0;
  width: min(440px, 100vw); max-width: 100vw;
  height: 100%; max-height: 100%; height: 100dvh;
  border: 0; overflow: hidden;
  background: var(--kn-surface);
  box-shadow: -20px 0 72px rgba(0,0,0,.38);
  &::backdrop { background: rgba(13,8,5,.66); backdrop-filter: blur(4px); }
  &[open] { animation: kn-drawer-in .22s ease-out; }
  @keyframes kn-drawer-in { from { transform: translateX(18px); opacity: .75; } to { transform: translateX(0); opacity: 1; } }
`;

const DrawerInner = styled.div`
  height: 100%; display: flex; flex-direction: column;
  padding: 24px 22px max(16px, env(safe-area-inset-bottom));
  background: radial-gradient(ellipse at 90% 0%, var(--kn-panel) 0%, transparent 45%);
  @media (max-width: 420px) { padding: 18px 14px max(14px, env(safe-area-inset-bottom)); }
`;

const DrawerHeader = styled.div`
  display: flex; align-items: center; justify-content: space-between; gap: 14px; margin-bottom: 20px;
`;
const DrawerTitle = styled.h2`
  margin: 0; font-size: 29px; line-height: 1.1; letter-spacing: -.045em; font-weight: 850;
`;
const IconButton = styled.button`
  width: 44px; height: 44px; flex: 0 0 44px; border: 0; border-radius: 12px;
  display: grid; place-items: center; background: var(--kn-panel); color: var(--kn-text); cursor: pointer;
  &:hover { background: var(--kn-hover); }
`;
const AccountCard = styled(Link)`
  display: flex; align-items: center; gap: 13px; padding: 16px; margin-bottom: 18px;
  border-radius: 18px; text-decoration: none; color: var(--kn-text);
  background: linear-gradient(140deg, var(--kn-active), var(--kn-panel-soft));
  box-shadow: 0 7px 20px var(--kn-shadow);
  &:hover { background: var(--kn-hover); }
`;
const LargeAvatar = styled(Avatar)`width: 51px; height: 51px; flex-basis: 51px; font-size: 18px;`;
const AccountCardText = styled.span`
  flex: 1; min-width: 0; display: grid; gap: 4px;
  strong { font-size: 16px; font-weight: 850; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  span { font-size: 12px; color: var(--kn-muted); }
`;
const DrawerNav = styled.nav`
  flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain;
  display: flex; flex-direction: column; gap: 19px; padding: 5px 3px 9px;
  scrollbar-width: thin; scrollbar-color: var(--kn-accent) transparent;
`;
const Group = styled.section`display: grid; gap: 4px;`;
const GroupTitle = styled.h3`
  margin: 0 0 5px 8px; font-size: 11px; letter-spacing: .1em; text-transform: uppercase;
  color: var(--kn-muted); font-weight: 800;
`;
const DrawerLink = styled(Link)`
  display: flex; align-items: center; gap: 11px; min-height: 61px; padding: 8px 10px;
  border-radius: 13px; text-decoration: none; color: var(--kn-text);
  background: ${({ $active }) => $active ? "var(--kn-active)" : "transparent"};
  transition: background .18s ease;
  &:hover { background: var(--kn-hover); }
  > svg { color: var(--kn-accent); flex-shrink: 0; }
`;
const LinkIcon = styled.span`
  display: grid; place-items: center; width: 42px; height: 42px; flex: 0 0 42px; border-radius: 12px;
  color: var(--kn-accent); background: var(--kn-panel);
`;
const LinkText = styled.span`
  flex: 1; min-width: 0; display: grid; gap: 3px;
  strong { font-size: 13.5px; line-height: 1.25; font-weight: 800; }
  span { font-size: 11.5px; line-height: 1.25; color: var(--kn-muted); }
`;
const Count = styled.span`
  min-width: 23px; padding: 3px 6px; text-align: center; border-radius: 999px;
  color: #28170d; background: #d6b69f; font-size: 10px; line-height: 1.25; font-weight: 900;
`;
const DrawerFooter = styled.div`padding: 13px 3px 0;`;
const LogoutButton = styled.button`
  display: flex; align-items: center; justify-content: center; gap: 10px;
  width: 100%; min-height: 47px; padding: 11px; border: 0; border-radius: 13px; cursor: pointer;
  background: var(--kn-panel); color: var(--kn-text); font-weight: 800;
  &:hover { background: var(--kn-hover); }
  &:disabled { opacity: .6; cursor: not-allowed; }
`;
