import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import styled from "styled-components";
import { ArrowUpRight, BookOpen, ChevronLeft, ChevronRight, Heart, LibraryBig, ReceiptText, ShieldCheck, ThumbsUp } from "lucide-react";
import { Shell, Cover, Wait, Empty, Notice, Reload, useEbookQuery, useEbookAccount } from "../ebooks/ebookComponents.jsx";
import { api, errorMessage, levelText, objectId, readerPath } from "../ebooks/ebookApi.js";

const filters = [["all", "All owned"], ["favorites", "Favorites"], ["liked", "Liked"], ["reading", "In progress"], ["completed", "Completed"]];
const progressOf = (entry) => Math.round(Math.max(0, Math.min(100, Number(entry?.reading?.progressPercentage) || 0)));
const isOwned = (entry) => entry?.purchased === true && objectId(entry?.ebook?._id);
function formatDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : null;
}
function receiptMoney(value, currency) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || !/^[A-Z]{3}$/.test(currency || "")) return "—";
  try { return new Intl.NumberFormat(undefined, {style:"currency",currency}).format(value); }
  catch { return "—"; }
}
function OwnedBook({ entry, account, refreshing, reload }) {
  const book = entry.ebook;
  const progress = progressOf(entry);
  const receipt = entry.purchaseReceipt?.paymentStatus === "paid" ? entry.purchaseReceipt : null;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const pageCount = Number.isSafeInteger(book.pageCount) ? Math.max(0, book.pageCount) : 0;
  const lastRead = formatDate(entry.reading?.lastReadAt);
  const bookmarks = Array.isArray(entry.reading?.bookmarks) ? entry.reading.bookmarks.length : null;

  async function change(field) {
    if (lock.current || refreshing || !account.customer || !isOwned(entry)) return;
    lock.current = true; setBusy(true); setError("");
    try {
      await api.patch("/" + book._id + "/engagement", { [field]: !entry[field] });
      reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      lock.current = false; setBusy(false);
    }
  }

  return <Edition>
    <Art><Cover book={book}/><Owned><ShieldCheck size={15}/> Purchased</Owned></Art>
    <EditionBody>
      <Meta>{levelText(book.level)}{book.category && <span> · {book.category}</span>}</Meta>
      <h2>{book.title}</h2>
      <Byline>By {book.author || "KnockoutCodes"}</Byline>
      <ProgressHead><span>{progress === 100 ? "Completed" : progress > 0 ? "Reading progress" : "Not started"}</span><strong>{progress}%</strong></ProgressHead>
      <Progress role="progressbar" aria-label={"Reading progress for " + book.title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><span style={{width: progress + "%"}}/></Progress>
      <Facts>
        <div><span>Pages</span><strong>{pageCount || "—"}</strong></div>
        <div><span>Bookmarks</span><strong>{bookmarks ?? "—"}</strong></div>
        {lastRead && <div><span>Last read</span><strong>{lastRead}</strong></div>}
      </Facts>
      {receipt && <ReceiptBanner><div><span><ReceiptText size={15}/> Recorded payment</span><strong>{receiptMoney(receipt.amountPaid, receipt.currency)}</strong></div>{formatDate(receipt.accessGrantedAt) && <small>Access granted {formatDate(receipt.accessGrantedAt)}</small>}</ReceiptBanner>}
      <Engagement>
        <button type="button" aria-pressed={Boolean(entry.isFavorite)} disabled={busy || refreshing} onClick={() => change("isFavorite")}><Heart size={16} fill={entry.isFavorite ? "currentColor" : "none"}/>{entry.isFavorite ? "Favorited" : "Favorite"}</button>
        <button type="button" aria-pressed={Boolean(entry.isLiked)} disabled={busy || refreshing} onClick={() => change("isLiked")}><ThumbsUp size={16} fill={entry.isLiked ? "currentColor" : "none"}/>{entry.isLiked ? "Liked" : "Like"}</button>
      </Engagement>
      <Notice error>{error}</Notice>
      <Details>
        <summary>Edition & purchase details</summary>
        <p>{book.description || book.summary || book.subtitle || "Your digital edition."}</p>
        {book.language && <p><strong>Language:</strong> {book.language}</p>}
        <p><strong>Access:</strong> Purchased digital edition. Your reader access is verified when opened.</p>
        {receipt ? <ReceiptDetails>
          <div><span>Payment status</span><strong>Paid</strong></div>
          {receipt.paymentMethod && <div><span>Payment method</span><strong>{receipt.paymentMethod}</strong></div>}
          {formatDate(receipt.orderPlacedAt) && <div><span>Order placed</span><strong>{formatDate(receipt.orderPlacedAt)}</strong></div>}
          <div><span>Subtotal</span><strong>{receiptMoney(receipt.subtotal,receipt.currency)}</strong></div>
          <div><span>Discount</span><strong>{receiptMoney(receipt.discount,receipt.currency)}</strong></div>
          <div><span>Original amount paid</span><strong>{receiptMoney(receipt.amountPaid,receipt.currency)}</strong></div>
        </ReceiptDetails> : <p>Payment details are not available here. Check your order history for the original purchase.</p>}
        <Link className="eb-inline-link" to="/dashboard/my-orders"><ReceiptText size={15}/> View order and payment history <ArrowUpRight size={14}/></Link>
      </Details>
      {pageCount > 0 ? <Link className="eb-button eb-primary" to={readerPath(book)}><BookOpen size={18}/>{progress === 100 ? "Read again" : progress > 0 ? "Continue reading" : "Start reading"}</Link> : <p role="status">Reading pages are currently unavailable.</p>}
    </EditionBody>
  </Edition>;
}

function PurchasedLibrary({ account }) {
  const [filter, setFilter] = useState("all");
  const [cursors, setCursors] = useState([null]);
  const library = useEbookQuery("/my/library", { view: "purchased", cursor: cursors.at(-1), limit: 12 }, { enabled: account.customer && !account.loading, scope: account.scope, refreshOnFocus: true });
  const owned = (Array.isArray(library.result?.data) ? library.result.data : []).filter(isOwned);
  const filtered = owned.filter(entry => {
    if (filter === "favorites") return !!entry.isFavorite;
    if (filter === "liked") return !!entry.isLiked;
    if (filter === "reading") return progressOf(entry) > 0 && progressOf(entry) < 100;
    if (filter === "completed") return progressOf(entry) === 100;
    return true;
  });
  return <Library>
    <Hero>
      <div><span className="private-label"><ShieldCheck size={16}/> Private library</span><h1>My eBooks</h1><p>Every edition you own, your reading progress and your bookmarks in one place.</p><div className="hero-actions"><Link className="eb-button eb-primary" to="/dashboard/my-orders"><ReceiptText size={17}/> My orders</Link><Link className="eb-button eb-ghost" to="/ebooks">Explore bookstore <ArrowUpRight size={15}/></Link></div></div>
      <div className="hero-mark" aria-hidden="true"><LibraryBig size={64} strokeWidth={1.2}/></div>
    </Hero>
    <Toolbar>
      <div><h2>Purchased editions</h2><p>Page {cursors.length} · Filters apply to this page of your library.</p></div>
      <Reload onClick={library.reload} disabled={library.loading} busy={library.refreshing}/>
    </Toolbar>
    <FilterBar role="group" aria-label="Filter owned editions">
      {filters.map(([id,label]) => <button key={id} type="button" aria-pressed={filter===id} onClick={()=>setFilter(id)}>{label}</button>)}
    </FilterBar>
    {library.error ? <Notice error>{library.error}</Notice> : library.loading || library.refreshing ? <Wait label={library.refreshing ? "Verifying your library…" : "Loading your library…"}/> : filtered.length ? <Editions>{filtered.map(entry => <OwnedBook key={entry.ebook._id + account.scope} entry={entry} account={account} reload={library.reload} refreshing={library.refreshing}/>)}</Editions> : <Empty title={owned.length ? "No matching editions on this page" : "No purchased editions on this page"}>{owned.length ? <button className="eb-button eb-ghost" type="button" onClick={()=>setFilter("all")}>Show all owned editions</button> : cursors.length === 1 ? <Link className="eb-button eb-primary" to="/ebooks">Explore bookstore</Link> : null}</Empty>}
    <div className="eb-pager">
      <button type="button" className="eb-button eb-ghost" disabled={cursors.length===1 || library.loading || library.refreshing} onClick={()=>setCursors(old=>old.slice(0,-1))}><ChevronLeft size={16}/> Previous</button>
      <span>Page {cursors.length}</span>
      <button type="button" className="eb-button eb-ghost" disabled={!library.result?.pagination?.nextCursor || library.loading || library.refreshing} onClick={()=>setCursors(old=>[...old,library.result.pagination.nextCursor])}>Next <ChevronRight size={16}/></button>
    </div>
  </Library>;
}

export default function MyEbooks() {
  const account = useEbookAccount();
  return <Shell className="eb-collection-suite">
    {account.loading ? <Wait/> : account.customer ? <PurchasedLibrary key={account.scope} account={account}/> : <Empty title="Customer library"><p>Sign in with a customer account to access purchased editions.</p><Link className="eb-button eb-primary" to="/ebooks">Browse books</Link></Empty>}
  </Shell>;
}
const Library = styled.div`
  padding: 8px 0 45px; color: var(--eb-text);
  * { box-sizing: border-box; }
  button:focus-visible, a:focus-visible, summary:focus-visible { outline: 2px solid var(--eb-focus); outline-offset: 3px; }
`;
const Hero = styled.header`
  display: flex; justify-content: space-between; align-items: center; gap: 24px; padding: clamp(24px, 4vw, 54px);
  border-radius: 26px; background: radial-gradient(ellipse at 100% 0%,var(--eb-catalog-hero-glow),transparent 60%),var(--eb-catalog-hero);
  color: var(--eb-catalog-hero-text); box-shadow: var(--eb-shadow);
  h1 { font-size: clamp(2.2rem,5.5vw,4.3rem); letter-spacing: -.055em; line-height: 1.04; margin: 14px 0 10px; }
  p { color: var(--eb-catalog-hero-muted); max-width: 52ch; margin: 0; line-height: 1.65; }
  .private-label { display: inline-flex; align-items: center; gap: 7px; font-size: 13px; font-weight: 750; }
  .hero-actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 22px; }
  .hero-mark { flex: 0 0 auto; width: clamp(100px,16vw,190px); aspect-ratio: 1; display: grid; place-items: center; border-radius: 28px; color: #432819; background: linear-gradient(140deg,#edd9c4,#b4845d); box-shadow: 0 24px 45px #2a170b33,inset 0 1px 0 #fff9; transform: rotate(-7deg); }
  @media(max-width:650px){ .hero-mark { display:none; } }
`;
const Toolbar = styled.div`
  display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:14px; margin:32px 0 14px;
  h2 { font-size: clamp(1.35rem,2.5vw,1.85rem); margin:0; letter-spacing:-.025em; }
  p { margin:5px 0 0; color:var(--eb-muted); font-size:.84rem; }
`;
const FilterBar = styled.div`
  display:flex; flex-wrap:wrap; gap:8px; margin:0 0 22px;
  button { border:0; cursor:pointer; padding:11px 15px; border-radius:999px; color:var(--eb-text); background:var(--eb-alt); font:inherit; font-size:.86rem; font-weight:700; }
  button[aria-pressed="true"] { color:#28180e; background:linear-gradient(135deg,#ead2bb,#c49169); box-shadow:0 5px 15px #39231620; }
`;
const Editions = styled.div`
  display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:20px; align-items:start;
  @media(max-width:1000px){grid-template-columns:repeat(2,minmax(0,1fr));}
  @media(max-width:640px){grid-template-columns:1fr;}
`;
const Edition = styled.article`
  min-width:0; border-radius:24px; overflow:hidden; background:var(--eb-panel); box-shadow:var(--eb-card-shadow);
`;
const Art = styled.div`
  position:relative; display:grid; place-items:center; min-height:260px; padding:35px 25px 25px;
  background: radial-gradient(ellipse at 48% 25%,var(--eb-card-glow),transparent 65%),linear-gradient(160deg,var(--eb-card-stage),var(--eb-card-floor));
  .eb-book { width:min(50%,165px); margin:0; }
`;
const Owned = styled.span`
  position:absolute; top:12px; left:12px; display:flex; align-items:center; gap:5px; padding:7px 10px; color:#302012; background:#eed6b9; border-radius:99px; font-size:.72rem; font-weight:800;
`;
const EditionBody = styled.div`
  padding:22px; display:grid; gap:14px; h2 { margin:0; font-size:1.3rem; line-height:1.25; overflow-wrap:anywhere; letter-spacing:-.025em; }
  > .eb-button { width:100%; }
`;
const Meta = styled.div`font-size:.76rem; color:var(--eb-accent); font-weight:800; text-transform:uppercase; letter-spacing:.07em;`;
const Byline = styled.p`margin:-8px 0 4px; color:var(--eb-muted); font-size:.84rem;`;
const ProgressHead = styled.div`display:flex; align-items:center; justify-content:space-between; gap:10px; font-size:.82rem; color:var(--eb-muted); strong{color:var(--eb-text);}`;
const Progress = styled.div`height:8px; background:var(--eb-alt); border-radius:99px; overflow:hidden; margin-top:-7px; span{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#ac784e,#daba97);}`;
const Facts = styled.div`display:flex; flex-wrap:wrap; gap:12px; div{flex:1; min-width:70px; display:grid; gap:4px;} span{font-size:.72rem;color:var(--eb-muted);} strong{font-size:.90rem;}`;
const Engagement = styled.div`
  display:flex; flex-wrap:wrap; gap:8px;
  button{display:inline-flex;align-items:center;gap:7px;padding:9px 12px;border:0;border-radius:10px;background:var(--eb-alt);color:var(--eb-text);font:inherit;font-size:.82rem;cursor:pointer;}
  button[aria-pressed="true"]{color:var(--eb-accent);font-weight:800;} button:disabled{opacity:.6;cursor:wait;}
`;
const Details = styled.details`
  padding:12px; border-radius:12px; background:var(--eb-alt); font-size:.82rem;
  summary { cursor:pointer; font-weight:750; } p { color:var(--eb-muted); line-height:1.55; margin:10px 0; overflow-wrap:anywhere; white-space:pre-line; }
  a{display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;}
`;

const ReceiptBanner = styled.div`
  display:grid;gap:8px;padding:14px;border-radius:14px;background:var(--eb-alt);
  div{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;}
  span{display:inline-flex;align-items:center;gap:6px;color:var(--eb-muted);font-size:.8rem;}
  strong{font-size:1.25rem;color:var(--eb-accent);font-variant-numeric:tabular-nums;}
  small{color:var(--eb-muted);font-size:.75rem;}
`;
const ReceiptDetails = styled.div`
  display:grid;gap:8px;margin:14px 0;padding-bottom:12px;border-bottom:1px solid ${({theme})=>theme.colors.border};
  div{display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;}
  span{color:var(--eb-muted);} strong{color:var(--eb-text);overflow-wrap:anywhere;text-align:right;}
`;
