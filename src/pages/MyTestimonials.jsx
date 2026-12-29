import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate } from "react-router-dom";
import styled, { keyframes, css } from "styled-components";
import { CheckCircle2, Clock3, Pencil, Plus, Quote, RefreshCw, ShieldCheck, Star, Trash2 } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { useTestimonialLiveUpdates } from "../hooks/useTestimonialLiveUpdates.js";
import TestimonialImageInput from "../components/TestimonialImageInput.jsx";
import axiosInstance from "../../utils/axiosInstance.js";
import { testimonialImage, testimonialRating, testimonialUploadError } from "../../utils/testimonialPolicy.js";

const isId = (value) => typeof value === "string" && /^[a-f0-9]{24}$/i.test(value);
const dateLabel = (value) => {
  const date = new Date(value || "");
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "Unavailable";
};
const errorMessage = (error, fallback) => {
  const message = error?.response?.data?.message;
  return typeof message === "string" && message.length <= 500 ? message : fallback;
};

function MemberPhoto({ record }) {
  const [url, setUrl] = useState("");
  const id = record._id;
  const uploaded = record.hasUploadedImage === true;
  const legacy = testimonialImage(record.legacyImage);
  useEffect(() => {
    if (!uploaded || !isId(id)) return undefined;
    const abort = new AbortController();
    let objectUrl = "";
    axiosInstance.get("/testimonials/mine/" + id + "/image", { responseType: "blob", signal: abort.signal })
      .then(({ data }) => {
        if (abort.signal.aborted || !(data instanceof Blob) || data.type !== "image/jpeg" || !data.size) return;
        objectUrl = URL.createObjectURL(data);
        setUrl(objectUrl);
      }).catch(() => {});
    return () => {
      abort.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id, uploaded]);
  let legacySrc = "";
  if (!uploaded && legacy) {
    try {
      const origin = new URL(axiosInstance.defaults.baseURL || "/", window.location.origin).origin;
      legacySrc = legacy.startsWith("/") ? new URL(legacy, origin).href : legacy;
    } catch { /* Fall back to initials. */ }
  }
  const [failed, setFailed] = useState(false);
  const src = uploaded ? url : legacySrc;
  const initials = (record.name || "Member").trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  return <Portrait>{src && !failed ? <img src={src} alt="Your testimonial photo" referrerPolicy="no-referrer" onError={() => setFailed(true)} /> : initials}</Portrait>;
}

function Stars({ rating }) {
  return <Rating aria-label={rating + " out of 5 stars"}>
    {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={20} strokeWidth={1.6} fill={n <= rating ? "currentColor" : "none"} aria-hidden="true" />)}
    <span>{rating}/5</span>
  </Rating>;
}

function Workspace({ user }) {
  const [view, setView] = useState({ ready: false, item: null, error: "" });
  const [draft, setDraft] = useState(null);
  const [image, setImage] = useState(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [notice, setNotice] = useState("");
  const [writeError, setWriteError] = useState("");
  const lock = useRef(false);
  const version = useRef(0);
  const alive = useRef(false);
  const mutation = useRef(null);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; mutation.current?.abort(); };
  }, []);

  const load = useCallback(async (signal) => {
    if (lock.current) return;
    const epoch = version.current;
    try {
      const { data } = await axiosInstance.get("/testimonials/mine", { signal });
      if (signal.aborted || !alive.current || epoch !== version.current || lock.current) return;
      if (data?.success !== true || (data.testimonial !== null && !isId(data.testimonial?._id))) {
        throw new Error("Unverified testimonial response.");
      }
      setView({ ready: true, item: data.testimonial, error: "" });
    } catch (error) {
      if (signal.aborted || !alive.current || epoch !== version.current || lock.current) return;
      setView({ ready: false, item: null, error: errorMessage(error, "Your testimonial could not be verified. Please refresh.") });
    }
  }, []);
  const { refresh, refreshInBackground, manualRefreshing } = useTestimonialLiveUpdates(load);
  const record = view.item;
  const staleDraft = !!draft && (draft.id ? record?._id !== draft.id || record?.updatedAt !== draft.expectedUpdatedAt : !!record);

  function closeEditor() {
    setDraft(null); setImage(null); setRemoveImage(false); setWriteError("");
  }
  function openEditor(item) {
    setNotice(""); setWriteError(""); setConfirmDelete(null); setImage(null); setRemoveImage(false);
    setDraft(item ? { id: item._id, name: item.name || "", message: item.message || "", rating: testimonialRating(item.rating) ? item.rating : 5, website: "", expectedUpdatedAt: item.updatedAt } :
      { id: null, name: typeof user?.name === "string" ? user.name.slice(0, 80) : "", message: "", rating: 5, website: "" });
  }

  function startWrite() {
    if (lock.current || !alive.current) return null;
    const controller = new AbortController();
    mutation.current = controller; lock.current = true; version.current += 1;
    setBusy(true); setNotice(""); setWriteError("");
    return controller;
  }
  function finishWrite(controller) {
    if (mutation.current !== controller) return;
    mutation.current = null; version.current += 1; lock.current = false;
    if (alive.current && !controller.signal.aborted) {
      setBusy(false); refreshInBackground();
    }
  }

  async function save(event) {
    event.preventDefault();
    if (!view.ready || !draft || staleDraft || lock.current) return;
    const name = draft.name.trim(), message = draft.message.trim();
    if (name.length < 2 || name.length > 80 || message.length < 3 || message.length > 1200 || !testimonialRating(draft.rating)) {
      setWriteError("Check your display name, rating and testimonial."); return;
    }
    const problem = testimonialUploadError(image);
    if (problem) { setWriteError(problem); return; }
    const fields = new FormData();
    fields.append("name", name); fields.append("message", message); fields.append("rating", String(draft.rating)); fields.append("website", draft.website);
    if (image) fields.append("image", image);
    if (draft.id) {
      if (removeImage) fields.append("removeImage", "true");
      fields.append("expectedUpdatedAt", draft.expectedUpdatedAt || "");
    }
    const controller = startWrite();
    if (!controller) return;
    try {
      const { data } = draft.id
        ? await axiosInstance.put("/testimonials/mine/" + draft.id, fields, { signal: controller.signal })
        : await axiosInstance.post("/testimonials", fields, { signal: controller.signal });
      if (data?.success !== true) throw new Error("Unverified testimonial response.");
      if (!alive.current || controller.signal.aborted) return;
      // Creation already uses the original, proven endpoint. Re-read private state before showing actions.
      if (draft.id && isId(data.testimonial?._id)) setView({ ready: true, item: data.testimonial, error: "" });
      else setView({ ready: false, item: null, error: "" });
      closeEditor();
      setNotice(draft.id ? "Changes saved. Your testimonial is awaiting review." : "Testimonial submitted. It will be published only after approval.");
    } catch (error) {
      if (!alive.current || controller.signal.aborted) return;
      setWriteError(errorMessage(error, "Could not confirm the save. Refresh before submitting again."));
    } finally { finishWrite(controller); }
  }

  async function remove() {
    if (!view.ready || !isId(record?._id) || !confirmDelete || !record.updatedAt) return;
    if (confirmDelete.id !== record._id || confirmDelete.updatedAt !== record.updatedAt) {
      setConfirmDelete(null);
      setWriteError("The testimonial changed. Review it before confirming deletion.");
      return;
    }
    const controller = startWrite();
    if (!controller) return;
    try {
      const { data } = await axiosInstance.delete("/testimonials/mine/" + record._id, {
        data: { expectedUpdatedAt: record.updatedAt }, signal: controller.signal,
      });
      if (data?.success !== true || data.deletedId !== record._id) throw new Error("Unverified deletion response.");
      if (!alive.current || controller.signal.aborted) return;
      setView({ ready: true, item: null, error: "" });
      setConfirmDelete(null);
      setNotice("Your testimonial has been deleted.");
    } catch (error) {
      if (!alive.current || controller.signal.aborted) return;
      setConfirmDelete(null);
      setWriteError(errorMessage(error, "Could not confirm deletion. Refresh to verify its status."));
    } finally { finishWrite(controller); }
  }

  return <Page>
    <Inner>
      <Hero>
        <div>
          <Eyebrow><ShieldCheck size={17} aria-hidden="true"/> Member account</Eyebrow>
          <h1>My Testimonials</h1>
          <p>Share your training experience, review its publication status and manage your submission.</p>
          <HeroActions>
            {!record && view.ready && !draft && <Primary type="button" disabled={busy} onClick={() => openEditor(null)}><Plus size={19}/> Write a testimonial</Primary>}
            <HeroRefresh type="button" onClick={refresh} disabled={manualRefreshing || busy} aria-label="Refresh testimonials" aria-busy={manualRefreshing}>
              {manualRefreshing ? <Spinner aria-hidden="true"/> : <RefreshCw size={18} aria-hidden="true"/>}
              {manualRefreshing ? "Refreshing…" : "Refresh"}
            </HeroRefresh>
          </HeroActions>
        </div>
        <HeroMark aria-hidden="true"><Quote strokeWidth={1.05} size={100}/></HeroMark>
      </Hero>

      <Stats aria-label="Testimonial overview">
        <Stat><span>Submitted</span><strong>{view.ready ? (record ? "1" : "0") : "—"}</strong><small>One per account</small></Stat>
        <Stat><span>Published</span><strong>{view.ready ? (record?.approved ? "1" : "0") : "—"}</strong><small>Administrator approved</small></Stat>
        <Stat><span>Not approved</span><strong>{view.ready ? (record && !record.approved ? "1" : "0") : "—"}</strong><small>Awaiting review or unpublished</small></Stat>
      </Stats>
      {notice && <Notice role="status">{notice}</Notice>}
      {view.error && <Notice $error role="alert">{view.error}</Notice>}
      {writeError && <Notice $error role="alert">{writeError}</Notice>}
      {!view.ready && !view.error && <Loading role="status"><Spinner aria-hidden="true"/> Verifying your testimonial…</Loading>}
      {view.ready && !record && !draft && <Empty>
        <Quote size={40} strokeWidth={1.3} aria-hidden="true"/>
        <h2>Your story starts here.</h2>
        <p>You have not submitted a testimonial yet. Share your genuine experience with KnockoutCodes.</p>
        <Primary type="button" onClick={() => openEditor(null)} disabled={busy}><Plus size={18}/> Write a testimonial</Primary>
      </Empty>}

      {view.ready && record && !draft && <Card>
        <CardHeading>
          <div><h2>Your testimonial</h2><p>Submitted {dateLabel(record.createdAt)} · Updated {dateLabel(record.updatedAt)}</p></div>
          <Status $approved={record.approved}>{record.approved ? <CheckCircle2 size={17}/> : <Clock3 size={17}/>} {record.approved ? "Approved" : "Not approved"}</Status>
        </CardHeading>
        <QuoteBody>
          <MemberPhoto key={record._id + ":" + String(record.updatedAt)} record={record}/>
          <div>
            <h3>{record.name}</h3>
            <Stars rating={record.rating}/>
          </div>
          <Quote className="quote-decoration" size={48} strokeWidth={1} aria-hidden="true"/>
        </QuoteBody>
        <Message>{record.message}</Message>
        <ReviewNote><ShieldCheck size={20} aria-hidden="true"/><span>{record.approved ? "Your testimonial is currently visible in the public carousel. Changes require a new review." : "Your testimonial is not published. It will appear publicly only if an administrator approves it."}</span></ReviewNote>
        <Actions>
          <Secondary type="button" disabled={busy || !record.updatedAt} onClick={() => openEditor(record)}><Pencil size={17}/> Edit testimonial</Secondary>
          <Danger type="button" disabled={busy || !record.updatedAt} onClick={() => { setConfirmDelete({ id: record._id, updatedAt: record.updatedAt }); setWriteError(""); }}><Trash2 size={17}/> Delete</Danger>
        </Actions>
        {confirmDelete && <Confirm role="group" aria-label="Confirm testimonial deletion">
          <strong>Delete this testimonial permanently?</strong>
          <p>It will be removed from your account and the public carousel. This cannot be undone.</p>
          <Actions>
            <Danger type="button" disabled={busy} onClick={remove}>{busy ? <Spinner aria-hidden="true"/> : <Trash2 size={17}/>} {busy ? "Deleting…" : "Confirm deletion"}</Danger>
            <Secondary type="button" disabled={busy} onClick={() => setConfirmDelete(null)}>Cancel</Secondary>
          </Actions>
        </Confirm>}
      </Card>}

      {view.ready && draft && <Card as="form" onSubmit={save} aria-busy={busy}>
        <CardHeading><div><h2>{draft.id ? "Edit testimonial" : "Write a testimonial"}</h2><p>Display name, rating, message and optional photo may be published after moderation.</p></div></CardHeading>
        {staleDraft && <Notice $error role="alert">The record changed while you were editing. Cancel and reopen the latest version before saving.</Notice>}
        <Fields disabled={busy || staleDraft}>
          <Trap aria-hidden="true"><label>Leave blank<input tabIndex={-1} autoComplete="off" value={draft.website} onChange={(event) => setDraft((old) => ({ ...old, website: event.target.value }))}/></label></Trap>
          <FieldGrid>
            <Field><span>Public display name</span><input value={draft.name} required minLength={2} maxLength={80} autoComplete="nickname" onChange={(event) => setDraft((old) => ({ ...old, name: event.target.value }))}/></Field>
            <Field><span>Rating</span><select value={draft.rating} onChange={(event) => setDraft((old) => ({ ...old, rating: Number(event.target.value) }))}>{[5,4,3,2,1].map((n) => <option value={n} key={n}>{n} {n === 1 ? "star" : "stars"}</option>)}</select></Field>
          </FieldGrid>
          <Field><span>Your experience</span><textarea value={draft.message} required minLength={3} maxLength={1200} onChange={(event) => setDraft((old) => ({ ...old, message: event.target.value }))} placeholder="What has your training experience been like?"/><small>{draft.message.length}/1200 characters</small></Field>
          <TestimonialImageInput file={image} label={draft.id ? "Replace photo (optional)" : "Add a photo (optional)"} onChange={(file) => { setImage(file); if (file) setRemoveImage(false); }} onError={setWriteError} disabled={busy || staleDraft}/>
          {draft.id && (record?.hasUploadedImage || record?.legacyImage) && <RemoveChoice><input type="checkbox" checked={removeImage} onChange={(event) => { setRemoveImage(event.target.checked); if (event.target.checked) setImage(null); }}/> Remove existing photo</RemoveChoice>}
        </Fields>
        <ReviewNote><ShieldCheck size={20}/><span>Do not include private contact, health or payment details. {draft.id ? "Saving changes withdraws approval until your testimonial is reviewed again." : "One submission is allowed per account."}</span></ReviewNote>
        <Actions>
          <Primary type="submit" disabled={busy || staleDraft}>{busy && <Spinner aria-hidden="true"/>}{busy ? "Saving…" : draft.id ? "Save and submit for review" : "Submit testimonial"}</Primary>
          <Secondary type="button" disabled={busy} onClick={closeEditor}>Cancel</Secondary>
        </Actions>
      </Card>}
    </Inner>
  </Page>;
}

export default function MyTestimonials() {
  const { user, isAuthenticated, initializing, isAdmin } = useAuth();
  if (initializing) return null;
  if (!isAuthenticated || !user) return <Navigate to="/login" replace state={{ from: "/my-testimonials" }}/>;
  if (isAdmin || user.role !== "user") return <Navigate to={isAdmin ? "/admin/dashboard" : "/user-dashboard"} replace/>;
  const scope = String(user._id || user.id || "");
  if (!isId(scope)) return <Page><Inner><Notice $error role="alert">Your account could not be verified. Please sign in again.</Notice></Inner></Page>;
  return <Workspace key={scope} user={user}/>;
}

const spin = keyframes`to { transform: rotate(360deg); }`;
const Spinner = styled.span`
  width: 19px; height: 19px; flex: 0 0 19px; display: inline-block;
  border: 2px solid currentColor; border-right-color: transparent; border-radius: 50%;
  animation: ${spin} .75s linear infinite;
  @media (prefers-reduced-motion: reduce) { animation: none; }
`;
const Page = styled.main`
  min-height: 72vh; padding: clamp(1.25rem, 5vw, 4rem) 1rem 4rem;
  color: var(--kc-text); background: var(--kc-page);
`;
const Inner = styled.div`width: min(100%, 1100px); margin: 0 auto; display: grid; gap: clamp(1rem, 3vw, 1.6rem); min-width: 0;`;
const Hero = styled.section`
  position: relative; overflow: hidden; display: grid; grid-template-columns: minmax(0,1fr) auto;
  align-items: center; gap: 2rem; padding: clamp(1.5rem, 5vw, 3.5rem);
  background: radial-gradient(ellipse at 92% 12%, #815438 0%, transparent 52%), linear-gradient(138deg,#3f271b,#23140e 78%);
  border-radius: 28px; box-shadow: var(--kc-shadow), inset 0 1px 0 #f9d7b52b; color: #fff9f2;
  h1 { font-size: clamp(2.2rem, 6vw, 4.1rem); line-height: 1.06; letter-spacing: -.05em; margin: .75rem 0; color: #fff9f2; }
  p { max-width: 540px; color: #e7cdb7; font-size: clamp(.95rem,2.5vw,1.1rem); line-height: 1.7; margin: 0; }
  @media(max-width: 660px) { grid-template-columns: minmax(0,1fr); gap: 0; }
`;
const Eyebrow = styled.span`display: inline-flex; align-items:center; gap:.45rem; color:#ead0b5; font-size:.8rem; font-weight:750; letter-spacing:.08em; text-transform:uppercase;`;
const HeroMark = styled.div`
  width: clamp(112px, 17vw, 186px); aspect-ratio:1; display:grid; place-items:center; color:#eac9a8;
  border-radius: 50%; background: linear-gradient(145deg,#b88b6355,#2b190f44);
  box-shadow: 0 20px 40px #110a0755, inset 0 1px 1px #f2d2b56b, inset 0 -1px 0 #110a0780;
  @media(max-width:660px) { display:none; }
`;
const button = css`
  appearance:none; border:0; font:inherit; font-weight:750; line-height:1.25; cursor:pointer;
  min-height:46px; padding:.8rem 1.05rem; border-radius:12px; display:inline-flex; align-items:center; justify-content:center; gap:.5rem;
  text-align:center; transition: background .18s, transform .18s; max-width:100%;
  &:focus-visible { outline: 2px solid var(--kc-accent); outline-offset:3px; }
  &:disabled { opacity:.55; cursor:not-allowed; }
  &:hover:not(:disabled) { transform:translateY(-1px); }
  @media(prefers-reduced-motion: reduce) { transition:none; &:hover:not(:disabled) { transform:none; } }
`;
const Primary = styled.button`${button}; color:#2f1b12; background:linear-gradient(135deg,#f2d9be,#d6b69f 60%,#c2946f); box-shadow:0 6px 16px #160c0826; &:hover:not(:disabled){background:#ead0b5;}`;
const Secondary = styled.button`${button}; background:var(--kc-inset); color:var(--kc-text); &:hover:not(:disabled){background:var(--kc-hover);}`;
const HeroRefresh = styled.button`${button}; background:#f0d2b51c; color:#f2d9be; box-shadow:inset 0 0 0 1px #e9c4a047; &:hover:not(:disabled){background:#f0d2b536;} &:focus-visible{outline-color:#eac9a8;}`;
const Danger = styled.button`${button}; color:var(--kc-danger); background:var(--kc-inset); &:hover:not(:disabled){background:var(--kc-hover);}`;
const HeroActions = styled.div`display:flex; flex-wrap:wrap; gap:.7rem; margin-top:1.45rem;`;
const Stats = styled.section`display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,14rem),1fr)); grid-auto-flow:row; grid-auto-rows:auto; gap:clamp(.7rem,2vw,1.1rem);`;
const Stat = styled.div`
  min-width:0; background:var(--kc-panel-gradient); color:var(--kc-text);
  border-radius:20px; box-shadow:var(--kc-shadow); padding:clamp(1rem, 3vw, 1.55rem); display:grid; gap:.4rem;
  span,small { color:var(--kc-muted); font-size:.88rem; } strong { font-size:clamp(1.7rem,4vw,2.55rem); line-height:1.1; letter-spacing:-.04em; color:var(--kc-accent); }
  small { font-size:.77rem; line-height:1.4; }
`;
const Card = styled.section`
  display:grid; gap:1.2rem; min-width:0; padding:clamp(1.2rem,4vw,2.1rem); border-radius:24px; color:var(--kc-text);
  background:var(--kc-panel-gradient); box-shadow:var(--kc-shadow);
`;
const CardHeading = styled.div`
  display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:.8rem;
  h2 { font-size:clamp(1.35rem,3vw,1.8rem); letter-spacing:-.025em; color:var(--kc-text); margin:0 0 .35rem; }
  p { color:var(--kc-muted); margin:0; line-height:1.55; font-size:.88rem; }
`;
const Status = styled.span`
  min-width:0; display:inline-flex; align-items:center; gap:.4rem; padding:.55rem .8rem; border-radius:999px;
  font-size:.83rem; font-weight:800; background:var(--kc-inset); color:${({$approved}) => $approved ? "var(--kc-positive)" : "var(--kc-warning)"};
`;
const QuoteBody = styled.div`
  display:flex; align-items:center; gap:1rem; min-width:0;
  > div:nth-child(2) { min-width:0; flex:1; }
  h3 { margin:0 0 .4rem; overflow-wrap:anywhere; color:var(--kc-text); font-size:1.2rem; }
  .quote-decoration { flex-shrink:0; margin-left:auto; color:var(--kc-accent); opacity:.42; }
  @media(max-width:400px){.quote-decoration{display:none;}}
`;
const Portrait = styled.div`
  flex:0 0 64px; width:64px; height:64px; display:grid; place-items:center; overflow:hidden; border-radius:18px;
  background:var(--kc-inset); color:var(--kc-accent); font-weight:800; font-size:1.3rem; img{width:100%;height:100%;object-fit:cover;}
`;
const Rating = styled.div`display:flex; flex-wrap:wrap; align-items:center; gap:.2rem; color:var(--kc-accent); span{color:var(--kc-muted); margin-left:.4rem; font-size:.88rem;}`;
const Message = styled.p`margin:0; font-size:clamp(1.05rem,2.5vw,1.25rem); line-height:1.78; color:var(--kc-text); overflow-wrap:anywhere; white-space:pre-wrap;`;
const ReviewNote = styled.div`
  display:flex; align-items:flex-start; gap:.65rem; padding:.95rem 1rem; color:var(--kc-muted); border-radius:14px;
  background:var(--kc-inset); font-size:.86rem; line-height:1.6; svg{flex:0 0 auto;color:var(--kc-accent);}
`;
const Actions = styled.div`display:flex; flex-wrap:wrap; gap:.65rem; @media(max-width:460px){> button{flex:1 1 100%;}}`;
const Confirm = styled.div`display:grid; gap:.65rem; border-radius:16px; padding:1rem; background:var(--kc-inset); strong{color:var(--kc-danger);} p{color:var(--kc-muted);margin:0;line-height:1.5;}`;
const Notice = styled.div`padding:1rem; border-radius:14px; background:var(--kc-panel); color:${({$error})=>$error?"var(--kc-danger)":"var(--kc-positive)"}; box-shadow:var(--kc-shadow); line-height:1.55; overflow-wrap:anywhere;`;
const Loading = styled.div`display:flex; justify-content:center; align-items:center; gap:.65rem; background:var(--kc-panel); border-radius:20px; min-height:160px; color:var(--kc-accent);`;
const Empty = styled(Card)`text-align:center; justify-items:center; padding-block:clamp(2rem,6vw,4rem); color:var(--kc-accent); h2{color:var(--kc-text);margin:0;} p{margin:0;max-width:480px;color:var(--kc-muted);line-height:1.65;}`;
const Fields = styled.fieldset`border:0; margin:0; padding:0; min-width:0; display:grid; gap:1.1rem; position:relative;`;
const Trap = styled.div`position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(100%);opacity:0;pointer-events:none;`;
const FieldGrid = styled.div`display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,16rem),1fr)); grid-auto-flow:row; grid-auto-rows:auto; gap:1rem;`;
const Field = styled.label`
  display:grid; gap:.5rem; min-width:0; color:var(--kc-text); font-size:.88rem; font-weight:750;
  input,select,textarea{width:100%;min-width:0;border:1px solid var(--kc-line);border-radius:12px;background:var(--kc-panel);color:var(--kc-text);font:inherit;font-weight:500;font-size:1rem;padding:.85rem;min-height:46px;}
  textarea{min-height:145px;resize:vertical;line-height:1.55;}
  select option{background:var(--kc-panel);color:var(--kc-text);}
  small{text-align:right;color:var(--kc-muted);font-weight:500;}
  input:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid var(--kc-accent);outline-offset:2px;}
`;
const RemoveChoice = styled.label`display:flex;align-items:center;gap:.6rem;color:var(--kc-muted);font-size:.88rem;input{accent-color:#b9875b;width:17px;height:17px;}`;
