import { useEffect, useState, useCallback, useRef } from "react";
import { Link } from "react-router-dom";
import styled from "styled-components";
import { BookOpen, RefreshCw, ChevronLeft, ChevronRight, ImageIcon, Heart, LibraryBig, ShieldCheck, ArrowUpRight, Lock, ShoppingBag, Users, MessageSquare, ThumbsUp, Eye, Pencil, Archive, Trash2, FileText, Check } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { api, assetId, queryPath, errorMessage, money, readerPath, detailPath, levelText, CHECKOUT_ENABLED, startEbookCheckout } from "./ebookApi.js";
import "./ebookStyles.css";

const Frame = styled.main`
  --eb-bg: ${({theme}) => theme.mode === "light" ? "#f8f1e7" : "#1c100b"};
  --eb-panel: ${({theme}) => theme.colors.surface};
  --eb-raised: ${({theme}) => theme.colors.surfaceElevated};
  --eb-alt: ${({theme}) => theme.colors.surfaceAlt};
  --eb-text: ${({theme}) => theme.colors.textPrimary};
  --eb-muted: ${({theme}) => theme.colors.textMuted};
  --eb-accent: ${({theme}) => theme.colors.accent};
  --eb-line: ${({theme}) => theme.colors.border};
  --eb-shadow: ${({theme}) => theme.mode === "light" ? "0 16px 48px rgba(58,33,20,.12)" : "0 22px 55px rgba(0,0,0,.3)"};
  --eb-focus: ${({theme}) => theme.colors.focus};
  --eb-card-stage: ${({theme}) => theme.mode === "light" ? "#e9d8c5" : "#332015"};
  --eb-card-glow: ${({theme}) => theme.mode === "light" ? "#fff5e6" : "#8e6242"};
  --eb-card-floor: ${({theme}) => theme.mode === "light" ? "#c9a98b" : "#160d08"};
  --eb-card-shadow: ${({theme}) => theme.mode === "light" ? "0 12px 32px rgba(72,42,23,.12)" : "0 18px 42px rgba(0,0,0,.33)"};
  --eb-catalog-hero: ${({theme}) => theme.mode === "light" ? "linear-gradient(115deg,#fffaf1,#dcc2a9)" : "linear-gradient(115deg,#21150e,#3a271b)"};
  --eb-catalog-hero-glow: ${({theme}) => theme.mode === "light" ? "#c79e7840" : "#80553670"};
  --eb-catalog-hero-text: ${({theme}) => theme.mode === "light" ? "#352116" : "#fff9f2"};
  --eb-catalog-hero-muted: ${({theme}) => theme.mode === "light" ? "#62442f" : "#e8d7c5"};
  --eb-paper: #fff9ed;
  --eb-ink: #2f1b12;
`;

export function useEbookAccount() {
  const { user, loading, isAuthenticated, isAdmin } = useAuth();
  const staff = Boolean(isAdmin || ["admin", "superadmin"].includes(String(user?.role || "").toLowerCase()));
  const scope = String(user?._id || user?.id || "guest") + ":" + String(user?.role || "");
  useEffect(() => { if (!loading) syncSnapshotScope(scope); }, [scope, loading]);
  return { user, loading, signedIn: Boolean(isAuthenticated), staff, customer: Boolean(isAuthenticated && !staff), scope };
}

// Short-lived navigation snapshots for collection metadata only. They are never an
// authorization decision. The API revalidates on each mount and all reader requests.
const collectionSnapshots = new Map();
const SNAPSHOT_TTL = 120_000;
const MAX_SNAPSHOTS = 24;
let snapshotScope = null;
function syncSnapshotScope(scope) {
  if (snapshotScope !== scope) {
    collectionSnapshots.clear();
    snapshotScope = scope;
  }
}
function readSnapshot(key, scope) {
  if (snapshotScope !== scope) return null;
  const entry = collectionSnapshots.get(key);
  if (!entry) return null;
  if (Date.now() - entry.at > SNAPSHOT_TTL) {
    return null;
  }
  return entry.result;
}
function saveSnapshot(key, scope, result) {
  if (snapshotScope !== scope) return;
  collectionSnapshots.delete(key);
  collectionSnapshots.set(key, { at: Date.now(), result });
  while (collectionSnapshots.size > MAX_SNAPSHOTS) {
    collectionSnapshots.delete(collectionSnapshots.keys().next().value);
  }
}

export function useEbookQuery(path, params = {}, { enabled = true, scope = "", refreshOnFocus = false, retain = false } = {}) {
  const key = enabled && path ? queryPath(path, params) + "|" + scope : "";
  const cacheable = Boolean(key && scope && (path === "/" || path === "/my/library" || path.startsWith("/slug/")));
  const preserve = cacheable || retain;
  const [version, setVersion] = useState(0);
  const [state, setState] = useState({ key: "", loading: false, refreshing: false, result: null, error: "" });
  const reload = useCallback(() => setVersion(old => old + 1), []);
  const lastAttempt = useRef(0);
  useEffect(() => {
    if (cacheable) syncSnapshotScope(scope);
  }, [cacheable, scope]);
  useEffect(() => {
    if (!key || !refreshOnFocus) return;
    const refresh = () => {
      if (document.visibilityState === "visible" && Date.now() - lastAttempt.current >= 5000) reload();
    };
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [key, refreshOnFocus, reload]);
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    let active = true;
    lastAttempt.current = Date.now();
    setState(previous => {
      const result = preserve && previous.key === key ? previous.result : cacheable ? readSnapshot(key, scope) : null;
      return { key, loading: !result, refreshing: Boolean(result), result, error: "" };
    });
    const url = key.split("|")[0];
    const question = url.indexOf("?");
    const endpoint = (question < 0 ? url : url.slice(0, question)).slice("/ebooks".length);
    const query = question < 0 ? {} : Object.fromEntries(new URLSearchParams(url.slice(question + 1)));
    api.get(endpoint, query, controller.signal).then(result => {
      if (!active) return;
      if (cacheable) saveSnapshot(key, scope, result);
      setState({ key, loading: false, refreshing: false, result, error: "" });
    }).catch(error => {
      if (!active || controller.signal.aborted) return;
      // Fail closed if the API rejects access; never keep stale private results after an error.
      if (cacheable) collectionSnapshots.delete(key);
      setState({ key, loading: false, refreshing: false, result: null, error: errorMessage(error) });
    });
    return () => { active = false; controller.abort(); };
  }, [key, version, scope, cacheable, preserve]);
  if (!key) return { loading: false, refreshing: false, result: null, error: "", reload };
  if (state.key === key) return { ...state, reload };
  const result = cacheable ? readSnapshot(key, scope) : null;
  return { loading: !result, refreshing: Boolean(result), result, error: "", reload };
}

export function Shell({ children, className = "" }) {
  return <Frame className={"kc-ebook " + className}><div className="eb-container">{children}</div></Frame>;
}
export function NavBar({ back = false }) {
  const account = useEbookAccount();
  return <nav className="eb-nav" aria-label="eBook navigation">
    <Link to="/ebooks" className="eb-brand"><BookOpen size={21}/><span>{back ? "Back to bookstore" : "KnockoutCodes Library"}</span></Link>
    <div className="eb-actions">
      {account.customer && <Link className="eb-button eb-ghost" to="/my-ebooks"><LibraryBig size={17}/> My library</Link>}
      {account.staff && <Link className="eb-button eb-ghost" to="/admin/ebooks"><ShieldCheck size={17}/> Creation studio</Link>}
      {!account.loading && !account.signedIn && <Link className="eb-button eb-ghost" to="/login">Sign in</Link>}
    </div>
  </nav>;
}
export function Notice({ children, error = false }) {
  if (!children) return null;
  return <div className={"eb-notice " + (error ? "eb-error" : "")} role={error ? "alert" : "status"}>{children}</div>;
}
export function Wait({ label = "Loading library…" }) {
  return <div className="eb-wait" role="status"><span className="eb-spinner"/>{label}</div>;
}
export function Empty({ title = "Nothing here yet", children }) {
  return <div className="eb-empty"><BookOpen size={34}/><h3>{title}</h3>{children && <div>{children}</div>}</div>;
}
export function Reload({ onClick, disabled = false, busy = false }) {
  return <button className="eb-button eb-ghost" type="button" onClick={onClick} disabled={disabled || busy} aria-busy={busy}>{busy ? <span className="eb-mini-spinner" aria-hidden="true"/> : <RefreshCw size={16}/>} {busy ? "Updating…" : "Refresh"}</button>;
}
export function Pager({ page = 1, pages = 1, onChange, disabled }) {
  return pages > 1 ? <div className="eb-pager"><button className="eb-button eb-ghost" type="button" disabled={disabled || page <= 1} onClick={() => onChange(page - 1)}><ChevronLeft size={16}/> Previous</button><span>Page {page} of {pages}</span><button className="eb-button eb-ghost" type="button" disabled={disabled || page >= pages} onClick={() => onChange(page + 1)}>Next <ChevronRight size={16}/></button></div> : null;
}
export function AssetImage({ value, alt = "", className = "", fallback = null }) {
  const { scope, loading } = useEbookAccount();
  const id = assetId(value);
  const [image, setImage] = useState({ key: "", url: "" });
  const key = id + ":" + scope;
  useEffect(() => {
    if (!id || loading) return;
    const controller = new AbortController();
    let active = true;
    let blobUrl = "";
    api.asset(id, controller.signal).then((blob) => {
      if (!active) return;
      blobUrl = URL.createObjectURL(blob);
      setImage({ key, url: blobUrl });
    }).catch(() => { if (active) setImage({ key, url: "" }); });
    return () => {
      active = false;
      controller.abort();
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [id, key, loading]);
  return !loading && image.key === key && image.url
    ? <img className={className} src={image.url} alt={alt} draggable={false} />
    : fallback || <div className={"eb-image-fallback " + className}><ImageIcon size={25}/><span>Image unavailable</span></div>;
}
export function Cover({ book, className = "" }) {
  return <div className={"eb-book " + className}>
    <div className="eb-cover">
      <AssetImage value={book?.coverImage} alt={(book?.title || "eBook") + " cover"} fallback={
        <div className="eb-cover-placeholder"><span>KnockoutCodes</span><BookOpen size={38}/><strong>{book?.title || "The boxing library"}</strong><small>{book?.author || "Training collection"}</small></div>
      }/>
    </div>
  </div>;
}
export function Rating({ book }) {
  const count = Number(book?.ratingCount || 0);
  const average = Number(book?.ratingAverage);
  const rated = Number.isSafeInteger(count) && count > 0 && Number.isFinite(average) && average >= 1 && average <= 5;
  return <span className="eb-rating eb-star-rating" role="img" aria-label={rated ? average.toFixed(1)+" out of 5, "+count+" ratings" : "No ratings yet"}>
    <span className="eb-stars" aria-hidden="true"><span>★★★★★</span><span className="eb-star-fill" style={{width:(rated ? average/5*100 : 0)+"%"}}>★★★★★</span></span>
    <span aria-hidden="true">{rated ? average.toFixed(1)+" / 5" : "Not yet rated"} {rated&&<small>({count.toLocaleString("en-US")} {count===1?"rating":"ratings"})</small>}</span>
  </span>;
}
function formatCount(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value.toLocaleString("en-US") : "—";
}

export function BookStats({ book, ratingSummary, likeCount }) {
  return <div className="eb-book-stats" aria-label="Book statistics">
    <span><Users size={16} aria-hidden="true"/><strong>{formatCount(book.readerCount)}</strong> <span title="Readers with verified active purchase access">enrolled readers</span></span>
    <span><MessageSquare size={16} aria-hidden="true"/><strong>{formatCount(ratingSummary?.reviewCount ?? book.reviewCount)}</strong> reviews</span>
    <span><ThumbsUp size={16} aria-hidden="true"/><strong>{formatCount(likeCount ?? book.likeCount)}</strong> likes</span>
  </div>;
}

// Checkout is shared between the bookstore and details. Access itself is always
// resolved by the server; a payment redirect or success URL is not entitlement.
export function CheckoutAction({ book, account, disabled = false, onAlreadyOwned }) {
  const active = useRef(false);
  const inFlight = useRef(false);
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  useEffect(() => {
    active.current = true;
    // A browser may restore checkout's previous page from its back/forward cache.
    const restore = (event) => {
      if (event.persisted) {
        inFlight.current = false;
        setStatus("idle");
        setError("");
      }
    };
    window.addEventListener("pageshow", restore);
    return () => {
      active.current = false;
      window.removeEventListener("pageshow", restore);
    };
  }, []);

  async function purchase() {
    if (!active.current || inFlight.current || disabled || account.loading || !account.customer || account.staff || !CHECKOUT_ENABLED) return;
    inFlight.current = true;
    setStatus("loading"); setError("");
    let redirecting = false;
    try {
      const result = await startEbookCheckout(String(book._id));
      if (!active.current) return;
      if (result.status === "owned") {
        setStatus("owned");
        onAlreadyOwned?.();
      } else if (result.status === "pending") {
        setStatus("pending");
      } else {
        window.location.assign(result.url);
        redirecting = true;
      }
    } catch (error) {
      if (active.current) {
        setError(errorMessage(error));
        setStatus("idle");
      }
    } finally {
      if (!redirecting) inFlight.current = false;
    }
  }

  if (account.loading || account.staff) return null;
  if (status === "owned") return <Link className="eb-button eb-primary" to={readerPath(book)}><BookOpen size={17}/> Open owned book</Link>;
  if (status === "pending") return <div className="eb-checkout-action">
    <Notice>Payment is being verified. Access will appear in your library after confirmation.</Notice>
    <Link className="eb-button eb-outline" to="/my-ebooks">Check my library</Link>
  </div>;
  if (!CHECKOUT_ENABLED) return <button type="button" disabled className="eb-button eb-outline" title="Online purchasing is not yet available"><Lock size={16}/> Buy now</button>;
  if (!account.customer) return <Link className="eb-button eb-primary" to="/login"><Lock size={16}/> Sign in to buy</Link>;
  return <div className="eb-checkout-action">
    <button type="button" className="eb-button eb-primary" disabled={disabled || status === "loading"} aria-busy={status === "loading"} onClick={purchase}>
      {status === "loading" ? <span className="eb-mini-spinner" aria-hidden="true"/> : <ShoppingBag size={17} aria-hidden="true"/>}
      {status === "loading" ? "Opening checkout…" : "Buy now"}
    </button>
    <Notice error>{error}</Notice>
  </div>;
}

// All three collections use the same metadata and card. Privileged actions
// are supplied only by the admin studio; the API remains the source of access.
export function BookCard({ book, state, storefront = false, account, admin, onChanged, refreshing = false }) {
  const owned = Boolean(state?.purchased);
  const publicDetails = storefront || book.status === "published";
  const canRead = Number(book.pageCount) > 0 &&
    (admin || owned || (publicDetails && Number(book.previewPageCount) > 0));
  const publicOrReader = publicDetails ? detailPath(book) : readerPath(book);
  const target = owned ? readerPath(book) : publicOrReader;
  const pageCount = Number.isSafeInteger(book.pageCount) ? Math.max(0, book.pageCount) : 0;
  const previewCount = Number.isSafeInteger(book.previewPageCount)
    ? Math.max(0, Math.min(pageCount, book.previewPageCount)) : 0;
  const progress = Math.max(0, Math.min(100, Number(state?.reading?.progressPercentage) || 0));
  const [engagementBusy, setEngagementBusy] = useState(false);
  const [engagementError, setEngagementError] = useState("");
  const engagementLock = useRef(false);

  async function changeEngagement(field) {
    if (engagementLock.current || !state || !account?.customer || account.loading || refreshing || !onChanged) return;
    engagementLock.current = true;
    setEngagementBusy(true); setEngagementError("");
    try {
      await api.patch("/" + book._id + "/engagement", { [field]: !state[field] });
      onChanged();
    } catch (error) {
      setEngagementError(errorMessage(error));
    } finally {
      engagementLock.current = false; setEngagementBusy(false);
    }
  }

  const artwork = <>
    <Cover book={book}/>
    <div className="eb-card-badges">
      {admin ? <span className={"eb-status eb-status-" + (["draft","archived","published"].includes(book.status) ? book.status : "draft")}>{book.status}</span>
        : owned ? <span className="eb-card-owned"><Check size={13}/> Owned</span>
        : book.isFeatured ? <span className="eb-card-featured">Featured</span> : null}
      {!admin && book.status === "archived" && <span className="eb-status eb-status-archived">Archived</span>}
    </div>
    <span className="eb-card-format"><BookOpen size={13}/> eBook</span>
  </>;

  return <article className="eb-edition-card">
    {admin
      ? <button type="button" className="eb-edition-art" onClick={admin.onDetails} disabled={admin.busy} aria-label={"Manage " + book.title}>{artwork}</button>
      : <Link to={target} className="eb-edition-art" aria-label={"Open " + book.title}>{artwork}</Link>}
    <div className="eb-edition-card-body">
      <div className="eb-edition-meta"><span className="eb-level-chip">{levelText(book.level)}</span>{book.category && <span>{book.category}</span>}{book.language && <span>{book.language}</span>}</div>
      <h3 className="eb-edition-card-title">{admin
        ? <button type="button" onClick={admin.onDetails} disabled={admin.busy}>{book.title}</button>
        : <Link to={target}>{book.title}</Link>}</h3>
      <p className="eb-byline">By {book.author || "KnockoutCodes"}</p>
      <Rating book={book}/>
      <p className="eb-edition-card-summary">{book.summary || book.subtitle || book.description || (admin ? "Add a description in the editor." : "Explore this edition.")}</p>
      <div className="eb-edition-facts" aria-label="Edition information">
        <span><FileText size={15}/>{pageCount} interior {pageCount===1 ? "page" : "pages"}</span>
        <span><Eye size={15}/>{previewCount} preview {previewCount===1 ? "page" : "pages"}</span>
      </div>
      <BookStats book={book}/>
      {!admin && publicDetails && <Link className="eb-inline-link eb-review-link" to={detailPath(book)+"#reviews"}>{book.ratingCount ? "Read ratings & reviews" : "Reader ratings & reviews"} <ArrowUpRight size={14}/></Link>}
      {!!book.tags?.length && <div className="eb-edition-tags">{book.tags.slice(0,3).map((tag,i)=><span key={i}>{tag}</span>)}</div>}
      {owned && state?.reading && <div className="eb-edition-progress">
        <div><span>{progress===100 ? "Reading completed" : "Reading progress"}</span><strong>{progress}%</strong></div>
        <div className="eb-progress" role="progressbar" aria-label="Reading progress" aria-valuemin={0} aria-valuenow={progress} aria-valuemax={100}><span style={{width:progress+"%"}}/></div>
      </div>}
      {state && account?.customer && onChanged && <div className="eb-edition-engagement">
        <button className="eb-button eb-ghost eb-small" type="button" disabled={engagementBusy || refreshing} aria-pressed={Boolean(state.isFavorite)} onClick={()=>changeEngagement("isFavorite")}><FavoriteLabel value={state.isFavorite}/></button>
        <button className="eb-button eb-ghost eb-small" type="button" disabled={engagementBusy || refreshing} aria-pressed={Boolean(state.isLiked)} onClick={()=>changeEngagement("isLiked")}><ThumbsUp size={15} fill={state.isLiked ? "currentColor" : "none"}/>{state.isLiked ? "Unlike" : "Like"}</button>
      </div>}
      <Notice error>{engagementError}</Notice>
      <div className="eb-edition-footer">
        <div className="eb-edition-price"><div><span>{owned ? "Edition price" : "Digital edition"}</span><strong>{money(book.priceInCents, book.currency)}</strong></div>
          {admin && book.updatedAt && <small>Updated {new Date(book.updatedAt).toLocaleDateString()}</small>}
          {owned && <span className="eb-edition-access"><ShieldCheck size={15}/> Access granted</span>}
        </div>
        <div className="eb-edition-actions">
          {admin ? <button type="button" className="eb-button eb-outline" disabled={admin.busy} onClick={admin.onDetails}><Pencil size={15}/> Details / edit</button>
            : publicDetails ? <Link className="eb-button eb-outline" to={detailPath(book)}>Details <ArrowUpRight size={15}/></Link>
              : <button type="button" className="eb-button eb-outline" disabled title="This edition is archived">Details</button>}
          {canRead ? <Link className="eb-button eb-ghost" to={readerPath(book)}><Eye size={15}/>{owned ? "Open reader" : "Preview"}</Link>
            : <button type="button" className="eb-button eb-ghost" disabled title="Add interior pages to make the preview available"><Eye size={15}/> Preview</button>}
        </div>
        <div className="eb-edition-main-action">
          {owned ? <Link className="eb-button eb-primary" to={readerPath(book)}><BookOpen size={17}/> {state?.reading ? (progress>0 ? "Continue reading" : "Start reading") : "Open owned book"}</Link>
            : admin || account?.staff ? <button className="eb-button eb-outline" type="button" disabled title="Only customers may buy eBooks"><Lock size={16}/> Buy now</button>
              : account && publicDetails ? <CheckoutAction key={book._id+account.scope} book={book} account={account} disabled={!canRead || refreshing || (account.customer && !state)} onAlreadyOwned={onChanged}/>
                : <button type="button" className="eb-button eb-outline" disabled><Lock size={16}/> Buy now</button>}
        </div>
        {!owned && <p className="eb-edition-action-note">{admin || account?.staff ? "Purchases are restricted to customers." : !CHECKOUT_ENABLED ? "Online purchasing is not yet available." : !publicDetails ? "This edition is not on sale." : !canRead ? "This edition is not ready for purchase." : "Secure checkout · verified reader access"}</p>}
        {admin && <div className="eb-edition-admin-actions">
          {book.status==="published" && <Link className="eb-button eb-ghost eb-small" to={detailPath(book)}><Eye size={14}/> Storefront</Link>}
          {admin.onArchive && <button className="eb-button eb-outline eb-small" type="button" disabled={admin.busy} onClick={admin.onArchive}><Archive size={14}/> Archive</button>}
          {admin.onDelete && <button className="eb-button eb-danger eb-small" type="button" disabled={admin.busy} onClick={admin.onDelete}><Trash2 size={14}/> Delete</button>}
          {admin.working && <span className="eb-mini-spinner" role="status" aria-label="Saving changes"/>}
        </div>}
      </div>
    </div>
  </article>;
}
export function PageContent({ page }) {
  return <div className={"eb-page-content eb-layout-" + (page?.layout || "standard")}>
    {page?.title && <h2>{page.title}</h2>}
    {(page?.blocks || []).map((block, index) => {
      const align = ["left","center","right","justify"].includes(block.alignment) ? block.alignment : "left";
      const props = { style: { textAlign: align } };
      switch (block.type) {
        case "heading": {
          const Heading = ["h2","h3","h4"].includes("h" + block.headingLevel) ? "h" + block.headingLevel : "h3";
          return <Heading key={index} {...props}>{block.text}</Heading>;
        }
        case "paragraph": return <p key={index} {...props}>{block.text}</p>;
        case "quote": return <blockquote key={index} {...props}>{block.text}</blockquote>;
        case "divider": return <hr key={index}/>;
        case "list": {
          const List = block.listStyle === "numbered" ? "ol" : "ul";
          return <List key={index} {...props}>{(block.items || []).map((item, i) => <li key={i}>{item}</li>)}</List>;
        }
        case "image": return <figure key={index} {...props} className={"eb-illustration eb-size-" + (["small","medium","full"].includes(block.imageSize) ? block.imageSize : "full")}><AssetImage value={block.assetId} alt={block.alt || "Book illustration"}/>{block.caption && <figcaption>{block.caption}</figcaption>}</figure>;
        default: return null;
      }
    })}
  </div>;
}
export function FavoriteLabel({ value }) { return <><Heart size={17} fill={value ? "currentColor" : "none"}/>{value ? "Saved" : "Save"}</>; }
