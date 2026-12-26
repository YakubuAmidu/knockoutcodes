import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Star, CheckCircle2 } from "lucide-react";
import axios from "../../utils/axiosInstance.js";
import { detailPath, errorMessage, objectId } from "./ebookApi.js";
import { Notice, Wait, Rating } from "./ebookComponents.jsx";
import "./ebookReviews.css";

const emptyForm = { rating: 0, title: "", comment: "" };
const pageSize = 6;
const formFrom = (review) => ({
  rating: Number(review?.rating || 0),
  title: review?.title || "",
  comment: review?.comment || "",
});
const stars = [1, 2, 3, 4, 5];

function Stars({ rating }) {
  return <span className="eb-review-stars" aria-label={rating + " out of 5 stars"}>
    {stars.map((star) => <Star key={star} size={16} fill={star <= rating ? "currentColor" : "none"} aria-hidden="true"/>)}
  </span>;
}

function ReviewCard({ review }) {
  const date = review.createdAt ? new Date(review.createdAt) : null;
  return <article className="eb-review-card">
    <div className="eb-review-card-top"><div><strong>{review.user?.name || "Reader"}</strong>
      <small><CheckCircle2 size={13}/> Purchase-verified review</small></div>
      <Stars rating={Number(review.rating)}/></div>
    {review.title && <h3>{review.title}</h3>}
    {review.comment && <p>{review.comment}</p>}
    {date && !Number.isNaN(date.getTime()) && <time dateTime={date.toISOString()}>{date.toLocaleDateString(undefined, {year:"numeric", month:"short", day:"numeric"})}</time>}
  </article>;
}

// Only approved public reviews from the server are displayed on the storefront.
export function FeaturedEbookReviews({ book }) {
  const [listing, setListing] = useState({ bookId: "", reviews: null, error: "" });
  const ebookId = String(book._id || "");
  useEffect(() => {
    if (!objectId(ebookId)) return;
    const controller = new AbortController();
    let active = true;
    axios.get("/reviews", { params: { ebookId, page: 1, limit: 3 }, signal: controller.signal })
      .then(({data}) => {
        if (!active) return;
        if (data?.success !== true || !Array.isArray(data.data?.reviews)) throw new Error("Invalid review response.");
        setListing({ bookId: ebookId, reviews: data.data.reviews.filter(review => review.isApproved === true), error: "" });
      }).catch(error => { if (active) setListing({ bookId: ebookId, reviews: null, error: errorMessage(error) }); });
    return () => { active = false; controller.abort(); };
  }, [ebookId, book]);
  const current = listing.bookId === ebookId ? listing : null;
  return <section className="eb-panel eb-reviews" aria-label="Featured book reader reviews">
    <div className="eb-review-header"><div><h2>Reader ratings &amp; reviews</h2><p className="eb-muted">{book.title}</p><Rating book={book}/></div><Link className="eb-button eb-ghost" to={detailPath(book)+"#reviews"}>All reviews</Link></div>
    {current?.error ? <Notice error>{current.error}</Notice> : !current?.reviews ? <Wait label="Loading reviews…"/> : current.reviews.length ? <div className="eb-review-highlights">{current.reviews.map(review => <ReviewCard key={review._id} review={review}/>)}</div> : <p className="eb-muted">No approved reader reviews yet. Published ratings and reviews will appear here after moderation.</p>}
  </section>;
}

export default function EbookReviews({ ebookId, customer, signedIn, staff, canReview, accessLoading, onSummary }) {
  const { hash } = useLocation();
  const reviewArea = useRef(null);
  useEffect(() => { if (hash === "#reviews") reviewArea.current?.scrollIntoView({block:"start"}); }, [hash, ebookId]);
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [publicVersion, setPublicVersion] = useState(0);
  const [listing, setListing] = useState({loading:true, data:null, error:""});
  const [own, setOwn] = useState({loading:true, data:null, error:""});
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [mutationError, setMutationError] = useState("");
  const inFlight = useRef(false);

  useEffect(() => {
    if (!objectId(ebookId)) return;
    const controller = new AbortController();
    let active = true;
    setListing(previous => ({...previous, loading:true, error:""}));
    axios.get("/reviews", {params:{ebookId, page, limit:pageSize}, signal:controller.signal})
      .then(({data}) => {
        if (!active) return;
        const result = data?.data;
        if (!result || !Array.isArray(result.reviews)) throw new Error("Invalid review response.");
        setListing({loading:false, data:result, error:""});
        onSummary?.({ratingAverage:result.averageRating, ratingCount:result.ratingCount, reviewCount:result.writtenReviewCount});
        if (page > Number(result.pages || 1)) setPage(Math.max(1, Number(result.pages || 1)));
      })
      .catch((error) => {if (active) {setListing({loading:false, data:null, error:errorMessage(error)}); onSummary?.(null);}});
    return () => {active=false; controller.abort();};
  }, [ebookId, page, version, publicVersion, onSummary]);

  useEffect(() => {
    if (!customer || !objectId(ebookId)) return;
    const controller = new AbortController();
    let active = true;
    setOwn({loading:true, data:null, error:""});
    axios.get("/reviews/my/ebook/" + encodeURIComponent(ebookId), {signal:controller.signal})
      .then(({data}) => {
        if (!active) return;
        if (data?.success !== true) throw new Error("Invalid personal review response.");
        const review = data.data || null;
        setOwn({loading:false, data:review, error:""});
        setForm(formFrom(review));
        setEditing(false);
        setConfirmDelete(false);
      })
      .catch((error) => {if (active) setOwn({loading:false, data:null, error:errorMessage(error)});});
    return () => {active=false; controller.abort();};
  }, [ebookId, customer, version]);

  const refresh = () => {setPage(1); setVersion((value) => value + 1);};
  const change = (key,value) => setForm((current) => ({...current, [key]:value}));
  const mine = customer ? own.data : null;
  useEffect(() => {
    const refreshOnFocus = () => {
      if (document.visibilityState !== "visible" || inFlight.current) return;
      // Do not erase a new or edited draft on window focus.
      if (mine && !editing && !confirmDelete) setVersion(value => value + 1);
      else setPublicVersion(value => value + 1);
    };
    window.addEventListener("focus", refreshOnFocus);
    return () => window.removeEventListener("focus", refreshOnFocus);
  }, [mine, editing, confirmDelete]);
  const valid = Number.isInteger(form.rating) && form.rating >= 1 && form.rating <= 5 &&
    form.title.trim().length <= 80 && form.comment.trim().length <= 1000 &&
    (!form.comment.trim() || form.comment.trim().length >= 10);

  async function save(event) {
    event.preventDefault();
    if (inFlight.current || !customer || !canReview || own.loading || own.error || !valid || (mine && !editing)) return;
    if (mine && !objectId(mine._id)) return;
    inFlight.current=true; setBusy(true); setMessage(""); setMutationError("");
    try {
      const payload = {rating:form.rating,title:form.title.trim(),comment:form.comment.trim()};
      if (mine) await axios.put("/reviews/" + encodeURIComponent(mine._id), payload);
      else await axios.post("/reviews", {reviewType:"ebook",ebookId,...payload});
      setMessage(mine ? "Review updated. It is awaiting approval again." : "Thank you. Your review is awaiting approval.");
      refresh();
    } catch (error) {
      setMutationError(errorMessage(error));
      if (error?.response?.status === 409) refresh();
    } finally {inFlight.current=false;setBusy(false);}
  }

  async function remove() {
    if (inFlight.current || !customer || !confirmDelete || !objectId(mine?._id)) return;
    inFlight.current=true;setBusy(true);setMessage("");setMutationError("");
    try {
      await axios.delete("/reviews/" + encodeURIComponent(mine._id));
      setMessage("Your review was deleted.");
      refresh();
    } catch (error) {setMutationError(errorMessage(error));}
    finally {inFlight.current=false;setBusy(false);setConfirmDelete(false);}
  }

  const stats=listing.data;
  const count=Number(stats?.ratingCount || 0);
  const showForm=customer && canReview && !own.loading && !own.error && (!mine || editing);

  return <section id="reviews" ref={reviewArea} className="eb-panel eb-reviews" aria-label="eBook ratings and reviews">
    <div className="eb-review-header"><div><h2>Reader ratings &amp; reviews</h2><p className="eb-muted">Reviews are moderated before they appear publicly.</p></div>
      <button className="eb-button eb-ghost eb-small" type="button" disabled={busy || listing.loading || (customer && own.loading)} onClick={refresh}>Refresh</button></div>
    <div className="eb-review-layout">
      <div className="eb-review-compose">
        {listing.loading && !stats ? <Wait label="Loading ratings…"/> : listing.error ? <Notice error>{listing.error}</Notice> :
          <div className="eb-review-summary">
            <strong>{count ? Number(stats.averageRating || 0).toFixed(1) : "—"}<span> / 5</span></strong>
            <Stars rating={Math.round(Number(stats?.averageRating || 0))}/>
            <p className="eb-muted">{count} {count === 1 ? "rating" : "ratings"} · {Number(stats?.writtenReviewCount || 0)} written</p>
            {[...stars].reverse().map((star) => {
              const amount=Number(stats?.ratingBreakdown?.[star] || 0);
              return <div className="eb-review-bar-row" key={star}><span>{star} ★</span><div className="eb-review-track" aria-hidden="true"><span style={{width:(count ? Math.min(100, Math.max(0, amount/count*100)) : 0) + "%"}}/></div><span>{amount}</span></div>;
            })}
          </div>}
        <Notice>{message}</Notice><Notice error>{mutationError}</Notice>
        {customer && own.loading && <Wait label="Loading your review…"/>}
        {customer && own.error && <Notice error>{own.error}</Notice>}
        {mine && !editing && <div className="eb-review-own"><h3>Your review</h3><p className="eb-muted">{mine.isApproved ? "Published · visible to everyone" : "Awaiting administrator approval · not visible to other readers yet"}</p><Stars rating={Number(mine.rating)}/>
          {mine.title && <strong>{mine.title}</strong>}{mine.comment && <p>{mine.comment}</p>}
          {confirmDelete ? <><p>Delete your review permanently?</p><div className="eb-actions"><button type="button" className="eb-button eb-primary eb-small" disabled={busy} onClick={remove}>Confirm delete</button><button type="button" className="eb-button eb-ghost eb-small" disabled={busy} onClick={()=>setConfirmDelete(false)}>Cancel</button></div></> :
            <div className="eb-actions">{canReview && <button type="button" className="eb-button eb-ghost eb-small" disabled={busy} onClick={()=>{setEditing(true);setForm(formFrom(mine));setMutationError("");}}>Edit review</button>}<button type="button" className="eb-button eb-outline eb-small" disabled={busy} onClick={()=>setConfirmDelete(true)}>Delete review</button></div>}
        </div>}
        {showForm && <form className="eb-review-form" onSubmit={save}>
          <h3>{mine ? "Edit your review" : "Rate this eBook"}</h3>
          <fieldset disabled={busy}><legend>Your rating</legend><div className="eb-review-choice">
            {stars.map((star)=><label key={star}><input type="radio" name={"ebook-rating-"+ebookId} value={star} checked={form.rating===star} onChange={()=>change("rating",star)} required/><Star size={27} fill={form.rating>=star ? "currentColor" : "none"} aria-hidden="true"/><span>{star} star{star===1?"":"s"}</span></label>)}
          </div></fieldset>
          <label>Title (optional)<input value={form.title} maxLength={80} disabled={busy} onChange={(event)=>change("title",event.target.value)}/></label>
          <label>Review (optional)<textarea value={form.comment} rows={4} maxLength={1000} disabled={busy} onChange={(event)=>change("comment",event.target.value)} placeholder="What did you learn from this book?"/></label>
          <p className="eb-muted">You can leave a rating only. Written reviews must be 10–1,000 characters, without links.</p>
          <div className="eb-actions"><button className="eb-button eb-primary" disabled={busy || !valid} type="submit">{busy ? "Saving…" : mine ? "Save changes" : "Submit for approval"}</button>
            {mine && <button className="eb-button eb-ghost" type="button" disabled={busy} onClick={()=>{setEditing(false);setForm(formFrom(mine));}}>Cancel</button>}</div>
        </form>}
        {!customer && !signedIn && <p className="eb-muted"><Link to="/login">Sign in</Link> to review an eBook you own.</p>}
        {staff && <p className="eb-muted">Administrators moderate reviews in Manage Reviews.</p>}
        {customer && !accessLoading && !canReview && !mine && !own.loading && !own.error && <p className="eb-muted">You must own this eBook to leave a rating or review.</p>}
      </div>
      <div className="eb-review-list">
        {listing.loading && !stats ? <Wait label="Loading reviews…"/> : listing.error ? <Notice error>Unable to load reviews. Use Refresh to try again.</Notice> : <>
          {stats?.reviews?.length ? stats.reviews.map((review)=><ReviewCard key={review._id} review={review}/>) : <div className="eb-review-card"><h3>No published reviews yet</h3><p className="eb-muted">Approved reader reviews will appear here.</p></div>}
          {Number(stats?.pages || 1)>1 && <div className="eb-actions eb-review-pagination"><button className="eb-button eb-ghost eb-small" type="button" disabled={page<=1 || busy} onClick={()=>setPage((value)=>value-1)}>Previous</button><span className="eb-muted">Page {page} of {stats.pages}</span><button className="eb-button eb-ghost eb-small" type="button" disabled={page>=stats.pages || busy} onClick={()=>setPage((value)=>value+1)}>Next</button></div>}
        </>}
      </div>
    </div>
  </section>;
}
