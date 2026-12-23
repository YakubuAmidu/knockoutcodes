import crypto from "node:crypto";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import QRCode from "qrcode";
import { TOTP, Secret } from "otpauth";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import { sendMail } from "../utils/mailer.js";
import User from "../models/UserModel.js";

const { Schema } = mongoose;
const Challenge = mongoose.model(
  "KCChallenge",
  new Schema({
    _id: String,
    kind: String,
    owner: String,
    version: Number,
    challenge: String,
    secret: String,
    expires: { type: Date, expires: 0 },
  }),
);
const Factor = mongoose.model(
  "KCAuthenticator",
  new Schema({ _id: String, secret: String, last: Number, codes: [String] }),
);
const Key = mongoose.model(
  "KCPasskey",
  new Schema({
    _id: String,
    owner: { type: String, index: true },
    publicKey: Buffer,
    counter: Number,
    created: Date,
  }),
);
const random = () => crypto.randomBytes(24).toString("base64url");
function reject(
  message = "Verification failed. Please try again.",
  status = 400,
) {
  throw Object.assign(new Error(message), { publicStatus: status });
}
export function methodError(res, error) {
  return res
    .status(error.publicStatus || 500)
    .json({
      success: false,
      message: error.publicStatus
        ? error.message
        : "Unable to complete verification. Please try again.",
    });
}
function config() {
  const origin = process.env.KC_WEBAUTHN_ORIGIN;
  if (!origin) return null;
  let url;
  try {
    url = new URL(origin);
  } catch {
    return null;
  }
  if (
    url.origin !== origin ||
    !(
      url.protocol === "https:" ||
      (url.hostname === "localhost" && url.protocol === "http:")
    )
  )
    return null;
  return { expectedOrigin: origin, expectedRPID: url.hostname };
}
function encryptionKey() {
  const k = process.env.KC_TOTP_KEY || "";
  if (!/^[a-f0-9]{64}$/i.test(k))
    reject("Authenticator setup is unavailable. Contact support.", 503);
  return Buffer.from(k, "hex");
}
function seal(secret, owner) {
  const iv = crypto.randomBytes(12),
    cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
  cipher.setAAD(Buffer.from(owner));
  return Buffer.concat([
    iv,
    cipher.update(secret, "utf8"),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString("base64");
}
function open(secret, owner) {
  const b = Buffer.from(secret, "base64"),
    cipher = crypto.createDecipheriv(
      "aes-256-gcm",
      encryptionKey(),
      b.subarray(0, 12),
    );
  cipher.setAAD(Buffer.from(owner));
  cipher.setAuthTag(b.subarray(-16));
  return Buffer.concat([
    cipher.update(b.subarray(12, -16)),
    cipher.final(),
  ]).toString();
}
const otp = (secret, label) =>
  new TOTP({
    issuer: "KnockoutCodes",
    label,
    secret: Secret.fromBase32(secret),
    digits: 6,
    period: 30,
    algorithm: "SHA1",
  });
const digest = (code) => crypto.createHash("sha256").update(code).digest("hex");
function step(secret, owner, token) {
  if (!/^\d{6}$/.test(token)) return null;
  const timestamp = Date.now();
  const delta = otp(open(secret, owner), owner).validate({
    token,
    timestamp,
    window: 1,
  });
  return delta === null ? null : Math.floor(timestamp / 30000) + delta;
}
export async function checkFactor(owner, input) {
  const f = await Factor.findById(owner);
  if (!f) return "off";
  const token =
    typeof input === "string"
      ? input.trim().replace(/[ -]/g, "").toUpperCase()
      : "";
  if (!token) return "required";
  if (/^[A-F0-9]{20}$/.test(token)) {
    const hash = digest(token);
    return (
      await Factor.updateOne(
        { _id: owner, codes: hash },
        { $pull: { codes: hash } },
      )
    ).modifiedCount
      ? "ok"
      : "invalid";
  }
  const n = step(f.secret, owner, token);
  if (n === null) return "invalid";
  return (
    await Factor.updateOne(
      { _id: owner, secret: f.secret, last: { $lt: n } },
      { $set: { last: n } },
    )
  ).modifiedCount
    ? "ok"
    : "invalid";
}
async function issue(kind, owner, version, data) {
  const _id = random();
  await Challenge.create({
    _id,
    kind,
    owner,
    version,
    ...data,
    expires: new Date(Date.now() + (kind === "totp" ? 300000 : 120000)),
  });
  return _id;
}
async function take(id, kind, owner, version) {
  if (typeof id !== "string") reject();
  const row = await Challenge.findOneAndDelete({
    _id: id,
    kind,
    owner,
    version,
    expires: { $gt: new Date() },
  });
  if (!row) reject("This request has expired or was used. Start again.");
  return row;
}
function rp(req) {
  const cfg = config();
  if (!cfg || req.get("origin") !== cfg.expectedOrigin)
    reject("Passkeys are unavailable on this site. Use your password.", 403);
  return cfg;
}
async function verify(fn, options) {
  try {
    const result = await fn({ ...options, requireUserVerification: true });
    if (result.verified) return result;
  } catch {
    /* Generic client error */
  }
  reject();
}
export async function passkeyOptions(req, res) {
  try {
    const cfg = rp(req);
    const options = await generateAuthenticationOptions({
      rpID: cfg.expectedRPID,
      userVerification: "required",
      timeout: 90000,
    });
    res
      .set("Cache-Control", "no-store")
      .json({
        options,
        id: await issue("login", "", 0, { challenge: options.challenge }),
      });
  } catch (e) {
    return methodError(res, e);
  }
}
export async function authenticateKey(req) {
  const cfg = rp(req),
    { id, response } = req.body;
  const record = await take(id, "login", "", 0);
  if (typeof response?.id !== "string") reject();
  const key = await Key.findById(response.id);
  if (!key) reject();
  const { authenticationInfo } = await verify(verifyAuthenticationResponse, {
    ...cfg,
    response,
    expectedChallenge: record.challenge,
    credential: {
      id: key.id,
      publicKey: new Uint8Array(key.publicKey),
      counter: key.counter,
    },
  });
  const change = await Key.updateOne(
    { _id: key.id, counter: key.counter },
    { $set: { counter: authenticationInfo.newCounter } },
  );
  if (!change.matchedCount) reject();
  return key.owner;
}
async function notify(email, change) {
  try {
    await sendMail({
      to: email,
      subject: "KnockoutCodes sign-in settings changed",
      text:
        change +
        " If this was not you, contact KnockoutCodes support immediately and review your sessions.",
    });
  } catch {
    console.warn("Sign-in settings notification could not be delivered.");
  }
}
export async function security(req, res) {
  res.set("Cache-Control", "no-store");
  try {
    const owner = String(req.user._id),
      version = Number(req.user.tokenVersion || 0);
    const { action, password, mfaToken, id, response, code } = req.body;
    const user = await User.findById(owner).select(
      "+password +tokenVersion +lockUntil",
    );
    if (
      !user ||
      user.isDeleted ||
      !user.isActive ||
      user.accountStatus !== "active" ||
      Number(user.tokenVersion || 0) !== version ||
      user.lockUntil > Date.now()
    )
      reject("Please sign in again.", 403);
    const factor = await Factor.findById(owner);
    const keys = await Key.find({ owner }).select("_id created");
    if (action === "status")
      return res.json({
        verified: user.isEmailVerified,
        enabled: !!factor,
        remaining: factor?.codes.length || 0,
        keys: keys.map((k) => ({ id: k.id, created: k.created })),
        authyReady: /^[a-f0-9]{64}$/i.test(process.env.KC_TOTP_KEY || ""),
        passkeyReady:
          config()?.expectedOrigin === req.get("origin") && !!config(),
      });
    if (!user.isEmailVerified) reject("Verify your email first.", 403);
    if (action === "totpFinish") {
      const row = await take(id, "totp", owner, version);
      const n =
        typeof code === "string" ? step(row.secret, owner, code.trim()) : null;
      if (n === null || factor)
        reject("Code invalid. Restart setup and scan the new QR code.");
      const codes = Array.from({ length: 8 }, () =>
        crypto.randomBytes(10).toString("hex").toUpperCase(),
      );
      await Factor.create({
        _id: owner,
        secret: row.secret,
        codes: codes.map(digest),
        last: n,
      });
      await Challenge.deleteMany({ owner });
      void notify(user.email, "Authenticator verification was enabled.");
      return res.json({ codes });
    }
    if (action === "keyFinish") {
      const cfg = rp(req),
        row = await take(id, "add", owner, version);
      const {
        registrationInfo: { credential },
      } = await verify(verifyRegistrationResponse, {
        ...cfg,
        response,
        expectedChallenge: row.challenge,
      });
      await Key.create({
        _id: credential.id,
        owner,
        publicKey: Buffer.from(credential.publicKey),
        counter: credential.counter,
        created: new Date(),
      });
      void notify(user.email, "A passkey was registered.");
      return res.json({ success: true });
    }
    if (
      typeof password !== "string" ||
      !password ||
      !(await bcrypt.compare(password, user.password))
    )
      reject("Check your current password.", 403);
    if (action === "totpStart" && !factor) {
      encryptionKey();
      const secret = new Secret({ size: 20 }).base32;
      const qr = await QRCode.toDataURL(otp(secret, user.email).toString(), {
        width: 280,
      });
      return res.json({
        id: await issue("totp", owner, version, {
          secret: seal(secret, owner),
        }),
        qr,
        secret,
      });
    }
    const result = await checkFactor(owner, mfaToken);
    if (result !== "off" && result !== "ok")
      reject("Enter a fresh authenticator or recovery code.", 403);
    if (action === "disable" && factor && result === "ok") {
      void notify(user.email, "Authenticator verification is being disabled.");
      await Factor.deleteOne({ _id: owner, secret: factor.secret });
      await Challenge.deleteMany({ owner });
      return res.json({ success: true });
    }
    if (action === "remove" && typeof id === "string") {
      const change = await Key.deleteOne({ _id: id, owner });
      if (!change.deletedCount) reject("Passkey not found.");
      void notify(user.email, "A passkey was removed.");
      return res.json({ success: true });
    }
    if (action === "keyStart" && keys.length < 8) {
      const cfg = rp(req);
      const options = await generateRegistrationOptions({
        rpName: "KnockoutCodes",
        rpID: cfg.expectedRPID,
        userID: new TextEncoder().encode(owner),
        userName: user.email,
        timeout: 90000,
        attestationType: "none",
        excludeCredentials: keys.map((k) => ({ id: k.id })),
        authenticatorSelection: {
          residentKey: "required",
          userVerification: "required",
        },
      });
      return res.json({
        options,
        id: await issue("add", owner, version, {
          challenge: options.challenge,
        }),
      });
    }
    reject("Refresh and check your sign-in settings.");
  } catch (e) {
    return methodError(res, e);
  }
}
