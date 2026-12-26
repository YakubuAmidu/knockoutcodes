import { useState, useRef } from "react";
import { Link, useParams } from "react-router-dom";
import { BookOpen, Check, ShieldCheck, ThumbsUp, BookMarked, Layers, LibraryBig } from "lucide-react";
import { Shell, NavBar, Cover, Rating, BookStats, CheckoutAction, Wait, Notice, Empty, FavoriteLabel, useEbookQuery, useEbookAccount } from "../ebooks/ebookComponents.jsx";
import { money, levelText, readerPath, api, errorMessage, CHECKOUT_ENABLED } from "../ebooks/ebookApi.js";
import EbookDiscussion from "../ebooks/EbookDiscussion.jsx";
import EbookReviews from "../ebooks/EbookReviews.jsx";

function BookDetailBody({ book, account }) {
  const reader=useEbookQuery("/"+book._id+"/reader",{}, {scope:account.scope,enabled:!account.loading,refreshOnFocus:true});
  const preferences=useEbookQuery("/"+book._id+"/me",{}, {scope:account.scope,enabled:account.customer&&!account.loading,refreshOnFocus:true,retain:true});
  const access=reader.result?.data;
  const state=preferences.result?.data;
  const [ratingSummary,setRatingSummary]=useState(null);
  const [busy,setBusy]=useState(false);
  const engagementLock=useRef(false);
  const [error,setError]=useState("");
  const [backCover,setBackCover]=useState(false);
  async function update(field) {
    if (!state || engagementLock.current || !account.customer) return;
    engagementLock.current=true;
    setBusy(true);setError("");
    try {await api.patch("/"+book._id+"/engagement",{[field]:!state[field]});preferences.reload();}
    catch(e){setError(errorMessage(e));}finally{engagementLock.current=false;setBusy(false);}
  }
  return <>
    <div className="eb-detail">
      <div className="eb-detail-art eb-cover-viewer"><Cover book={backCover?{...book,coverImage:book.backCoverImage}:book} className="eb-detail-cover"/>
        {book.backCoverImage && <div className="eb-tabs" aria-label="Book cover view"><button type="button" className={"eb-tab "+(!backCover?"active":"")} aria-pressed={!backCover} onClick={()=>setBackCover(false)}>Front cover</button><button type="button" className={"eb-tab "+(backCover?"active":"")} aria-pressed={backCover} onClick={()=>setBackCover(true)}>Back cover</button></div>}
      </div>
      <div className="eb-detail-copy"><div className="eb-meta"><span>{levelText(book.level)}</span><span>{book.category || "Boxing"}</span><span>{book.pageCount} pages</span>{book.language&&<span>{book.language}</span>}</div>
        <h1>{book.title}</h1>{book.subtitle && <h2>{book.subtitle}</h2>}<p>By {book.author || "KnockoutCodes"}</p><Rating book={ratingSummary || book}/><BookStats book={book} ratingSummary={ratingSummary} likeCount={state?.likeCount}/><p className="eb-detail-summary">{book.summary || book.description}</p>
        <div className="eb-purchase-panel" id="purchase">
          <div className="eb-price">{money(book.priceInCents,book.currency)}</div>
          <div className="eb-actions">
            <Link className={"eb-button "+(access?.fullAccess ? "eb-primary" : "eb-outline")} to={readerPath(book)}><BookOpen size={19}/>{access?.fullAccess?"Open reader":"Read free preview"}</Link>
            {access?.purchased ? <span className="eb-owned-inline"><Check size={18}/> Owned</span> : !account.staff && (
              <CheckoutAction key={book._id+account.scope} book={book} account={account} disabled={reader.loading || Boolean(reader.error) || !access} onAlreadyOwned={()=>{reader.reload();preferences.reload();}}/>
            )}
          </div>
          {reader.loading && <p className="eb-muted" role="status">Checking reading access…</p>}
          {!access?.fullAccess && !account.staff && <p className="eb-muted eb-purchase-note"><ShieldCheck size={17}/>{CHECKOUT_ENABLED ? "Secure Stripe checkout. Full reading access is unlocked only after payment verification." : "Online purchasing is not yet available."}</p>}
        </div>
        {account.customer && <div className="eb-actions"><button className="eb-button eb-ghost" type="button" disabled={busy || preferences.loading || preferences.refreshing || !state} aria-pressed={Boolean(state?.isFavorite)} onClick={()=>update("isFavorite")}><FavoriteLabel value={state?.isFavorite}/></button><button className="eb-button eb-ghost" type="button" disabled={busy || preferences.loading || preferences.refreshing || !state} aria-pressed={Boolean(state?.isLiked)} onClick={()=>update("isLiked")}><ThumbsUp size={17} fill={state?.isLiked?"currentColor":"none"}/>{state?.isLiked?"Unlike":"Like"} · {state?.likeCount ?? book.likeCount ?? 0}</button></div>}
        <Notice error>{error || preferences.error || reader.error}</Notice>
        {!account.signedIn && !account.loading && <p className="eb-muted"><Link className="eb-inline-link" to="/login">Sign in</Link> to like, save and purchase eBooks.</p>}
        {!access?.fullAccess && <p className="eb-muted">Includes a free preview of {book.previewPageCount} interior pages.</p>}
      </div>
    </div>
    <section className="eb-edition-summary" aria-label="What's included">
      <div><Layers size={24}/><strong>{book.pageCount}</strong><span>Interior pages</span></div>
      <div><BookOpen size={24}/><strong>{book.previewPageCount}</strong><span>Free preview pages</span></div>
      <div><BookMarked size={24}/><strong>{levelText(book.level)}</strong><span>Training level</span></div>
      <div><LibraryBig size={24}/><strong>Online reader</strong><span>Personal eBook library</span></div>
    </section>
    {(book.highlights?.length>0 || book.description) && <section className="eb-panel eb-description eb-edition-description">
      <div><h2>About this eBook</h2>{book.description && <p>{book.description}</p>}</div>
      {book.highlights?.length>0 && <div><h2>What you’ll learn</h2><ul className="eb-lesson-path">{book.highlights.map((item,i)=><li key={i}><span className="eb-lesson-icon"><Check size={18}/></span><span>{item}</span></li>)}</ul></div>}
    </section>}
    {book.tags?.length>0 && <section className="eb-panel"><h2>Topics covered</h2><div className="eb-actions eb-topic-list">{book.tags.map(tag=><span className="eb-tag" key={tag}>{tag}</span>)}</div></section>}
    <EbookReviews ebookId={book._id} customer={account.customer} signedIn={account.signedIn} staff={account.staff} canReview={Boolean(account.customer && access?.purchased)} accessLoading={reader.loading} onSummary={setRatingSummary}/>
    <EbookDiscussion key={book._id+account.scope} ebookId={book._id} canPost={Boolean(access?.purchased || (account.staff && access?.fullAccess))}/>
  </>;
}

export default function EbookDetail() {
  const {slug}=useParams();
  const account=useEbookAccount();
  const book=useEbookQuery("/slug/"+encodeURIComponent(slug || ""),{}, {enabled:!account.loading,scope:account.scope,refreshOnFocus:true});
  return <Shell><NavBar back/>{book.loading || account.loading?<Wait label="Opening book…"/>:book.error?<><Notice error>{book.error}</Notice><Link className="eb-button eb-ghost" to="/ebooks">Return to bookstore</Link></>:book.result?.data?<BookDetailBody key={book.result.data._id+account.scope} book={book.result.data} account={account}/>:<Empty title="Book not found"/>}</Shell>;
}
