import React, { useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Eye,
  EyeOff,
  ArrowRight,
  Fingerprint,
  ShieldCheck,
  ArrowUpRight,
} from "lucide-react";
import { startAuthentication } from "@simplewebauthn/browser";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../components/Toast";
import api from "../../utils/axiosInstance";
import "./memberAccess.css";

export function AccessFrame({ children, title, kicker }) {
  return (
    <section className="kc-access" aria-label={title}>
      <div className="ka-layout">
        <aside>
          <Link className="ka-brand" to="/home">
            <i aria-hidden="true" />
            KNOCKOUT<span>CODES</span>
          </Link>
          <div className="ka-art" aria-hidden="true">
            <svg viewBox="0 0 500 420" fill="none">
              <defs>
                <linearGradient id="kcbeam" x2="0" y2="1">
                  <stop stopColor="#ffdcb1" stopOpacity=".26" />
                  <stop offset="1" stopColor="#bd7b46" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="kcmat" x2=".2" y2="1">
                  <stop stopColor="#bc8154" />
                  <stop offset="1" stopColor="#211b18" />
                </linearGradient>
              </defs>
              {[0, 1].map((i) => (
                <g key={i} transform={i ? "translate(500) scale(-1 1)" : ""}>
                  <path d="M54 36L134 23L424 330L55 315Z" fill="url(#kcbeam)" />
                  {[0, 1, 2, 3].map((j) => (
                    <circle
                      key={j}
                      cx={62 + j * 20}
                      cy={34 - j * 3}
                      r="4"
                      fill="#ffebce"
                      style={{ filter: "drop-shadow(0 0 7px #ffbf74)" }}
                    />
                  ))}
                </g>
              ))}
              <path d="M27 268L268 214L474 257L228 341Z" fill="url(#kcmat)" />
              <path
                d="M27 268L228 341L474 257V285L228 383L27 294Z"
                fill="#100e0d"
                stroke="#9c704a"
              />
              {[0, 1, 2, 3].map((j) => (
                <path
                  key={j}
                  transform={"translate(0 " + -j * 22 + ")"}
                  d="M40 255L268 205L458 246"
                  stroke="#b28866"
                  strokeWidth="2"
                />
              ))}
              <path d="M268 132V213" stroke="#76553c" strokeWidth="7" />
              {[0, 1, 2, 3].map((j) => (
                <path
                  key={j}
                  transform={"translate(0 " + -j * 24 + ")"}
                  d="M40 255Q120 291 228 322Q344 292 458 246"
                  stroke={j === 3 ? "#f0bc87" : "#9f704c"}
                  strokeWidth="3"
                />
              ))}
              <path
                d="M40 268V171M458 256V162M228 339V231"
                stroke="#251c15"
                strokeWidth="13"
              />
              <path
                d="M34 268V171M452 256V162M222 339V231"
                stroke="#e9b27b"
                strokeWidth="2"
              />
              <rect
                x="215"
                y="237"
                width="24"
                height="55"
                rx="6"
                fill="#ac6f40"
              />
            </svg>
          </div>
          <div className="ka-copy">
            <small>KNOCKOUTCODES / BOXING</small>
            <strong>
              Every round
              <br />
              counts<span>.</span>
            </strong>
          </div>
        </aside>
        <div className="ka-panel">
          <small>{kicker}</small>
          <h1>{title}</h1>
          {children}
          <footer>
            <Link to="/contact">
              Need help? <ArrowUpRight size={14} />
            </Link>
            <Link to="/privacy">Privacy</Link>
            <Link to="/terms">Terms</Link>
          </footer>
        </div>
      </div>
    </section>
  );
}
export function Password({ label = "Password", ...props }) {
  const [visible, set] = useState(false);
  return (
    <div>
      <label htmlFor={props.id}>{label}</label>
      <div className="ka-secret">
        <input {...props} type={visible ? "text" : "password"} />
        <button
          type="button"
          aria-label={(visible ? "Hide " : "Show ") + label.toLowerCase()}
          aria-pressed={visible}
          onClick={() => set(!visible)}
        >
          {visible ? <EyeOff size={19} /> : <Eye size={19} />}
        </button>
      </div>
    </div>
  );
}
function redirect(from, role) {
  const fallback = role === "admin" ? "/admin/dashboard" : "/user-profile";
  if (
    typeof from !== "string" ||
    !/^\/(?![/\\])/.test(from) ||
    /[\\\x00-\x1f]/.test(from)
  )
    return fallback;
  const url = new URL(from, window.location.origin);
  return url.origin !== window.location.origin ||
    /^\/(login|register|forgot-password|reset-password)(\/|$)/i.test(
      url.pathname,
    )
    ? fallback
    : url.pathname + url.search + url.hash;
}
export function failure(e) {
  return (
    e?.response?.data?.message ||
    (e?.name === "NotAllowedError" || e?.name === "AbortError"
      ? "Passkey request cancelled or timed out."
      : "Unable to complete this request. Please try again.")
  );
}
export function AccessForm({ joining = false }) {
  const { login, register } = useAuth(),
    nav = useNavigate(),
    { state } = useLocation(),
    { showToast } = useToast();
  const [email, setEmail] = useState(state?.registeredEmail || ""),
    [password, setPassword] = useState(""),
    [confirm, setConfirm] = useState(""),
    [name, setName] = useState("");
  const [mfa, setMfa] = useState(false),
    [token, setToken] = useState(""),
    [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(""),
    lock = useRef(false),
    [error, setError] = useState(""),
    [verify, setVerify] = useState(!!state?.needsEmailVerification),
    [notice, setNotice] = useState("");
  const rules = [
    ["12+ characters", password.length >= 12],
    ["Uppercase", /[A-Z]/.test(password)],
    ["Lowercase", /[a-z]/.test(password)],
    ["Number", /\d/.test(password)],
  ];
  const canKey = !!window.PublicKeyCredential && window.isSecureContext;
  async function run(method) {
    if (lock.current) return;
    lock.current = true;
    setBusy(method);
    setError("");
    setNotice("");
    const address = email.trim().toLowerCase();
    try {
      if (method === "resend") {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address))
          return setError("Enter a valid email address.");
        const { data } = await api.post("/auth/resend-verification", {
          email: address,
        });
        setNotice(data.message);
        return;
      }
      if (joining) {
        if (name.trim().length < 2)
          return setError("Enter at least two characters for your name.");
        if (rules.some((r) => !r[1]))
          return setError("Meet all four password requirements.");
        if (new TextEncoder().encode(password).length > 72)
          return setError("Password exceeds 72 bytes. Use a shorter password.");
        if (password !== confirm) return setError("Passwords do not match.");
        const result = await register(
          {
            name: name.trim(),
            email: address,
            password,
            confirmPassword: confirm,
          },
          { remember: true },
        );
        if (!result.ok) return setError(result.error);
        showToast("Check your email to verify your account.", "success");
        nav("/login", {
          replace: true,
          state: {
            registeredEmail: address,
            needsEmailVerification: true,
            from: state?.from,
          },
        });
        return;
      }
      let credentials = { email: address, password, mfaToken: token.trim() };
      if (method === "key") {
        const { data } = await api.post("/auth/passkey/options", {});
        credentials = {
          id: data.id,
          response: await startAuthentication({ optionsJSON: data.options }),
        };
      }
      const result = await login(credentials, {
        remember,
        passkey: method === "key",
      });
      if (result.restricted) return;
      if (result.code === "MFA_REQUIRED" || result.code === "MFA_INVALID") {
        setMfa(true);
        setToken("");
        if (result.code === "MFA_INVALID") setError(result.error);
        return;
      }
      if (!result.ok) {
        if (result.code === "EMAIL_NOT_VERIFIED") setVerify(true);
        return setError(result.error);
      }
      try {
        [
          "lastRegisteredEmail",
          "accountAccessMessage",
          "accountStatus",
        ].forEach((k) => localStorage.removeItem(k));
      } catch {
        /* storage unavailable */
      }
      showToast("Signed in successfully.", "success");
      nav(redirect(state?.from, result.role), { replace: true });
    } catch (e) {
      setError(failure(e));
    } finally {
      lock.current = false;
      setBusy("");
    }
  }
  return (
    <AccessFrame
      title={
        joining ? "Create account" : mfa ? "Verify your login" : "Welcome back"
      }
      kicker={joining ? "Create a profile" : "Member access"}
    >
      <p>
        {joining
          ? "Join KnockoutCodes to start your training."
          : mfa
            ? "Use a fresh six-digit code from Authy or a one-time recovery code."
            : "Sign in to continue your training."}
      </p>
      {verify && !joining && (
        <div className="ka-note">
          Check the inbox and spam folder for{" "}
          <strong style={{ overflowWrap: "anywhere" }}>{email}</strong>.{" "}
          Look for “Verify your KnockoutCodes email”.{" "}
          <button type="button" disabled={!!busy} onClick={() => run("resend")}>
            {busy === "resend" ? "Sending…" : "Resend link"}
          </button>
        </div>
      )}
      {notice && <p role="status">{notice}</p>}
      {!joining && !mfa && canKey && (
        <>
          <button
            className="ka-alt"
            type="button"
            disabled={!!busy}
            onClick={() => run("key")}
          >
            <Fingerprint size={21} />
            {busy === "key"
              ? "Waiting for your device…"
              : "Sign in with a passkey"}
          </button>
          <div className="ka-or">or use email</div>
        </>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run("password");
        }}
      >
        {joining && (
          <label>
            Full name
            <input
              autoComplete="name"
              name="name"
              required
              minLength={2}
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
        )}
        {!mfa ? (
          <>
            <label>
              Email address
              <input
                type="email"
                name="email"
                id="login-email"
                required
                autoComplete={joining ? "email" : "username"}
                maxLength={120}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setVerify(false);
                }}
              />
            </label>
            <Password
              id="login-password"
              name="password"
              autoComplete={joining ? "new-password" : "current-password"}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </>
        ) : (
          <>
            <label>
              Authenticator or recovery code
              <input
                id="login-mfa"
                autoFocus
                required
                autoComplete="one-time-code"
                maxLength={30}
                value={token}
                onChange={(e) => setToken(e.target.value)}
              />
            </label>
            <button
              type="button"
              disabled={!!busy}
              onClick={() => {
                setMfa(false);
                setToken("");
                setError("");
                setPassword("");
              }}
            >
              Use another sign-in method
            </button>
          </>
        )}
        {joining ? (
          <>
            <div className="ka-rules">
              {rules.map(([text, ok]) => (
                <span key={text} className={ok ? "ka-ok" : ""}>
                  {ok ? "✓ " : "○ "}
                  {text}
                </span>
              ))}
            </div>
            <Password
              label="Confirm password"
              id="kc-confirm"
              name="confirmPassword"
              required
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
            {confirm && confirm !== password && (
              <span role="status">Passwords do not match yet.</span>
            )}
            <div className="ka-fine">
              By joining you agree to our <Link to="/terms">Terms</Link> and{" "}
              <Link to="/privacy">Privacy Policy</Link>.
            </div>
          </>
        ) : (
          !mfa && (
            <div className="ka-between">
              <label>
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                />
                Remember me
              </label>
              <Link to="/forgot-password">Forgot password?</Link>
            </div>
          )
        )}
        {error && <div role="alert">{error}</div>}
        <button className="ka-primary" disabled={!!busy}>
          {busy === "password"
            ? "Please wait…"
            : joining
              ? "Create account"
              : mfa
                ? "Verify and sign in"
                : "Sign in"}
          <ArrowRight size={19} />
        </button>
      </form>
      <div className="ka-switch">
        {joining ? "Already a member?" : "New to KnockoutCodes?"}{" "}
        <Link
          state={{ from: state?.from }}
          to={joining ? "/login" : "/register"}
        >
          {joining ? "Sign in" : "Create account"}
        </Link>
      </div>
      <div className="ka-fine">
        <ShieldCheck size={16} />{" "}
        {joining ? (
          "Add Authy and passkeys after sign-in."
        ) : (
          <Link to="/sign-in-methods">Manage Authy and passkeys</Link>
        )}
      </div>
    </AccessFrame>
  );
}
