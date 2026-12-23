import React, { useEffect, useState, useRef } from "react";
import { Link } from "react-router-dom";
import { startRegistration } from "@simplewebauthn/browser";
import { AccessFrame, Password, failure } from "./MemberAccess";
import api from "../../utils/axiosInstance";
import { useAuth } from "../context/AuthContext";

const request = async (action, fields = {}) =>
  (await api.post("/auth/sign-in-methods", { action, ...fields })).data;
export default function SignInMethods() {
  const { user } = useAuth();
  const [status, set] = useState(null),
    [password, setPassword] = useState(""),
    [token, setToken] = useState(""),
    [setup, setSetup] = useState(null),
    [codes, setCodes] = useState(null),
    [msg, setMsg] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    lock = useRef(false);
  useEffect(() => {
    let live = true;
    request("status")
      .then((s) => {
        if (live) set(s);
      })
      .catch((e) => {
        if (live) setError(failure(e));
      });
    return () => {
      live = false;
    };
  }, []);
  async function go(action, id) {
    if (lock.current) return;
    if (
      ["remove", "disable"].includes(action) &&
      !window.confirm(
        action === "disable"
          ? "Disable authenticator protection for password sign-ins and invalidate all recovery codes?"
          : "Remove this passkey from your account?",
      )
    )
      return;
    lock.current = true;
    setBusy(true);
    setError("");
    setMsg("");
    try {
      if (action !== "totpFinish" && !password)
        return setError("Enter your current password first.");
      const result = await request(
        action,
        action === "totpFinish"
          ? { code: token, id: setup.id }
          : { password, mfaToken: token, id },
      );
      setPassword("");
      setToken("");
      if (action === "totpStart") {
        setSetup(result);
        return;
      }
      if (action === "totpFinish") {
        setCodes(result.codes);
        setSetup(null);
      }
      if (action === "keyStart") {
        const response = await startRegistration({
          optionsJSON: result.options,
        });
        await request("keyFinish", { id: result.id, response });
      }
      setMsg("Sign-in settings updated.");
      set(await request("status"));
    } catch (e) {
      if (action === "totpFinish") {
        setSetup(null);
        setToken("");
      }
      setError(failure(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <AccessFrame kicker="Account security" title="Sign-in methods">
      <p>
        Use a verified passkey instead of a password, or protect password
        sign-ins with Authy.
      </p>
      {codes ? (
        <div className="ka-note">
          <strong>Save your recovery codes now</strong>
          <p>
            Keep these somewhere private. Each code works once and this list is
            shown only here.
          </p>
          {codes.map((c) => (
            <code key={c}>{c}</code>
          ))}
          <button className="ka-alt" onClick={() => setCodes(null)}>
            I saved my codes
          </button>
        </div>
      ) : setup ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            go("totpFinish");
          }}
        >
          <p>
            In Authy, add an account. Scan this QR code or enter the setup key.
            Finish within five minutes.
          </p>
          <img
            width="220"
            alt="Private authenticator setup QR"
            src={setup.qr}
          />
          <code>{setup.secret}</code>
          <label>
            Six-digit code
            <input
              autoComplete="one-time-code"
              inputMode="numeric"
              required
              pattern="[0-9]{6}"
              value={token}
              onChange={(e) => setToken(e.target.value)}
            />
          </label>
          <button className="ka-primary" disabled={busy}>
            Enable Authy
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setSetup(null);
              setToken("");
            }}
          >
            Cancel setup
          </button>
        </form>
      ) : status ? (
        <div className="ka-settings">
          <div className="ka-note">
            Authy{" "}
            {status.enabled
              ? "on · " + status.remaining + " recovery codes left"
              : "off"}{" "}
            · Passkeys {status.keys.length}
          </div>
          <Password
            id="current-password"
            label="Confirm current password"
            value={password}
            autoComplete="current-password"
            onChange={(e) => setPassword(e.target.value)}
          />
          {status.enabled && (
            <label>
              Fresh Authy or recovery code
              <input
                value={token}
                autoComplete="one-time-code"
                onChange={(e) => setToken(e.target.value)}
              />
            </label>
          )}
          {status.enabled || status.authyReady ? (
            <button
              className="ka-alt"
              disabled={busy}
              onClick={() => go(status.enabled ? "disable" : "totpStart")}
            >
              {status.enabled ? "Disable Authy" : "Set up Authy"}
            </button>
          ) : (
            <p>Authenticator enrollment is unavailable.</p>
          )}
          {status.passkeyReady &&
          window.PublicKeyCredential &&
          window.isSecureContext ? (
            <button
              className="ka-primary"
              disabled={busy || status.keys.length >= 8}
              onClick={() => go("keyStart")}
            >
              Add a passkey
            </button>
          ) : (
            <p>Passkey setup is unavailable on this site or device.</p>
          )}
          {status.keys.map((k, i) => (
            <div className="ka-between" key={k.id}>
              Key {i + 1} · {new Date(k.created).toLocaleDateString()}{" "}
              <button disabled={busy} onClick={() => go("remove", k.id)}>
                Remove
              </button>
            </div>
          ))}
        </div>
      ) : (
        !error && "Loading…"
      )}
      {error && <div role="alert">{error}</div>}
      {msg && <p role="status">{msg}</p>}
      <div className="ka-switch">
        <Link
          to={user?.role === "admin" ? "/admin/dashboard" : "/user-profile"}
        >
          Back to account
        </Link>
      </div>
    </AccessFrame>
  );
}
