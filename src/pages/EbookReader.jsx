import { useState, useEffect, useRef, useCallback } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, Bookmark, Maximize, Minimize, BookOpen, Lock, RotateCcw } from "lucide-react";
import { api, errorMessage, detailPath, money, objectId, CHECKOUT_ENABLED } from "../ebooks/ebookApi.js";
import { Shell, NavBar, Cover, PageContent, Wait, Notice, Empty, useEbookAccount } from "../ebooks/ebookComponents.jsx";

function Reader({ ebookId, account }) {
  const [params] = useSearchParams();
  const [access,setAccess] = useState(null);
  const [state,setState] = useState(null);
  const [page,setPage] = useState(0);
  const [content,setContent] = useState(null);
  const [loaded,setLoaded] = useState(null);
  const [initial,setInitial] = useState(true);
  const [loading,setLoading] = useState(false);
  const [error,setError] = useState("");
  const [saveError,setSaveError] = useState("");
  const [busy,setBusy] = useState(false);
  const [full,setFull] = useState(false);
  const [direction,setDirection] = useState("next");
  const [refresh,setRefresh] = useState(0);
  const area=useRef(null);
  const serial=useRef(Promise.resolve());
  const alive=useRef(true);
  const currentPage=useRef(0);
  const firstLoad=useRef(true);
  const requestStartOver=useRef(params.get("start")==="cover");

  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  useEffect(()=>{
    let active=true;
    const controller=new AbortController();
    setError("");
    setContent(null);
    setLoaded(null);
    setInitial(true);
    async function load(){
      try{
        const data=(await api.get("/"+ebookId+"/reader",{},controller.signal)).data;
        if(!active)return;
        let personal=null;
        if(account.customer) {
          try {personal=(await api.get("/"+ebookId+"/me",{},controller.signal)).data;}
          catch(e){if(active&&!controller.signal.aborted)setSaveError(errorMessage(e));}
        }
        if(!active)return;
        setAccess(data);setState(personal);
        const start=firstLoad.current
          ? requestStartOver.current?0:Math.min(data.availablePageCount,personal?.reading?.lastPage||0)
          : Math.min(currentPage.current,data.availablePageCount);
        firstLoad.current=false;
        currentPage.current=start;setPage(start);setInitial(false);
      }catch(e){if(active&&!controller.signal.aborted){setAccess(null);setError(errorMessage(e));setInitial(false);}}
    }
    load();
    return()=>{active=false;controller.abort();};
  },[ebookId,account.customer,refresh]);

  useEffect(()=>{
    if(!access || initial)return;
    const controller=new AbortController();
    let active=true;
    setContent(null);setLoaded(null);setError("");setLoading(page>0);
    if(page===0){setLoaded(0);return()=>{active=false;controller.abort();};}
    api.get("/"+ebookId+"/reader/pages/"+page,{},controller.signal).then(result=>{
      if(!active)return;
      if(result.data?.pageNumber!==page)throw new Error("The requested page was not returned.");
      setContent(result.data);setLoaded(page);setLoading(false);
      if(account.customer){
        const requested=page;
        serial.current=serial.current.catch(()=>{}).then(async()=>{
          if(!alive.current)return;
          const saved=await api.patch("/"+ebookId+"/reading",{pageNumber:requested});
          if(alive.current&&currentPage.current===requested){setState(previous=>({...previous,...saved.data}));setSaveError("");}
        }).catch(e=>{if(alive.current)setSaveError("Reading progress: "+errorMessage(e));});
      }
    }).catch(e=>{
      if(active&&!controller.signal.aborted){
        setLoading(false);setContent(null);setLoaded(null);setError(errorMessage(e));
        if([401,403,404].includes(e?.response?.status)){setAccess(null);setState(null);setPage(0);currentPage.current=0;}
      }
    });
    return()=>{active=false;controller.abort();};
  },[access,ebookId,page,account.customer,initial]);

  const limit=Math.max(0,access?.availablePageCount||0);
  const go=useCallback((next)=>{
    if(initial||loading||!access||!Number.isSafeInteger(next)||next<0||next>limit||next===currentPage.current)return;
    setDirection(next>currentPage.current?"next":"prev");
    currentPage.current=next;setPage(next);setContent(null);setLoaded(null);
    if(next===0&&account.customer){
      serial.current=serial.current.catch(()=>{}).then(async()=>{
        if(!alive.current)return;
        const saved=await api.patch("/"+ebookId+"/reading",{pageNumber:0});
        if(alive.current&&currentPage.current===0)setState(previous=>({...previous,...saved.data}));
      }).catch(e=>{if(alive.current)setSaveError(errorMessage(e));});
    }
  },[initial,loading,access,limit,account.customer,ebookId]);

  useEffect(()=>{
    const listener=e=>{
      if(e.target?.closest?.("input,textarea,select,button,[contenteditable]"))return;
      if(e.key==="ArrowRight"){e.preventDefault();go(currentPage.current+1);}
      if(e.key==="ArrowLeft"){e.preventDefault();go(currentPage.current-1);}
    };
    window.addEventListener("keydown",listener);
    return()=>window.removeEventListener("keydown",listener);
  },[go]);

  useEffect(()=>{
    function focus(){ if(document.visibilityState==="visible") setRefresh(v=>v+1); }
    document.addEventListener("visibilitychange",focus);
    return()=>document.removeEventListener("visibilitychange",focus);
  },[]);

  useEffect(()=>{
    const update=()=>setFull(document.fullscreenElement===area.current);
    document.addEventListener("fullscreenchange",update);
    return()=>document.removeEventListener("fullscreenchange",update);
  },[]);

  async function fullscreen(){
    try{if(document.fullscreenElement===area.current)await document.exitFullscreen();else if(area.current?.requestFullscreen)await area.current.requestFullscreen();else setSaveError("Fullscreen is unavailable on this device.");}
    catch{setSaveError("Fullscreen is unavailable on this device.");}
  }
  async function bookmark(){
    if(!state||!account.customer||page===0||loaded!==page)return;
    const requested=page;
    const marked=state.reading?.bookmarks?.includes(page);
    setBusy(true);setSaveError("");
    try{
      await serial.current;
      const result=await api.patch("/"+ebookId+"/bookmarks",{pageNumber:requested,isBookmarked:!marked});
      if(alive.current)setState(previous=>({...previous,...result.data}));
    }catch(e){if(alive.current)setSaveError(errorMessage(e));}finally{if(alive.current)setBusy(false);}
  }
  const book=access?.ebook;
  return <Shell className="eb-reader-shell"><NavBar back/>
    {initial?<Wait label="Verifying reader access…"/>:!book?<><Notice error>{error || "The book is unavailable."}</Notice><button className="eb-button eb-primary" type="button" onClick={()=>setRefresh(v=>v+1)}>Retry reader</button></>:<>
      <header className="eb-reader-heading"><div><p className="eb-kicker">{access.accessType==="admin"?"Administrator preview":access.purchased?"Your purchased edition":"Free preview"}</p><h1>{book.title}</h1><p>{book.author}</p></div><div className="eb-actions"><button className="eb-button eb-ghost" type="button" onClick={()=>setRefresh(v=>v+1)}>Check access</button>{book.status==="published"&&<Link className="eb-button eb-ghost" to={detailPath(book)}>Book details</Link>}</div></header>
      <section ref={area} className="eb-reader-area">
        <div className="eb-reader-toolbar"><span><BookOpen size={18}/> {page===0?"Front cover":"Page "+page} / {book.pageCount}</span><div className="eb-actions">{account.customer&&<button className="eb-button eb-ghost eb-small" type="button" onClick={bookmark} disabled={busy||!state||page===0||loaded!==page}><Bookmark size={17} fill={state?.reading?.bookmarks?.includes(page)?"currentColor":"none"}/>{state?.reading?.bookmarks?.includes(page)?"Bookmarked":"Bookmark"}</button>}<button className="eb-button eb-ghost eb-small" type="button" onClick={fullscreen}>{full?<Minimize size={17}/>:<Maximize size={17}/>} {full?"Exit full screen":"Full screen"}</button></div></div>
        <Notice error>{error || saveError}</Notice>
        <div className="eb-reader-desk">
          <button className="eb-reader-arrow" aria-label="Previous page" type="button" disabled={page===0||loading} onClick={()=>go(page-1)}><ChevronLeft/></button>
          <div className="eb-reader-stage">
            {error&&!loading&&loaded!==page ? <div className="eb-paper"><div className="eb-empty"><h3>Page unavailable</h3><button className="eb-button eb-primary" type="button" onClick={()=>setRefresh(v=>v+1)}>Retry page</button></div></div> : loading||loaded!==page ? <div className="eb-paper"><Wait label="Turning page…"/></div> : page===0 ? <div key="cover" className={"eb-reader-cover eb-turn-"+direction}><Cover book={book}/><p>Front cover</p></div> : content && <div className={"eb-paper eb-turn-"+direction} key={page}><PageContent page={content}/><footer>{book.title}<span>{page}</span></footer></div>}
          </div>
          <button className="eb-reader-arrow" aria-label="Next page" type="button" disabled={page>=limit||loading} onClick={()=>go(page+1)}><ChevronRight/></button>
        </div>
        <div className="eb-reader-controls">
          <button className="eb-button eb-ghost" type="button" onClick={()=>go(0)} disabled={page===0||loading}><RotateCcw size={16}/> Cover</button>
          <label>Go to page <select value={page} onChange={e=>go(Number(e.target.value))} disabled={loading}><option value={0}>Cover</option>{Array.from({length:limit},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}</select></label>
          {account.customer&&state?.reading?.bookmarks?.length>0&&<label>Bookmarks <select aria-label="Jump to bookmark" value="" onChange={e=>{if(e.target.value)go(Number(e.target.value));}} disabled={loading}><option value="">Select</option>{state.reading.bookmarks.filter(n=>n<=limit).map(n=><option key={n} value={n}>Page {n}</option>)}</select></label>}
        </div>
      </section>
      {!access.fullAccess&&page===limit&&<div className="eb-panel eb-locked"><Lock size={26}/><div><h2>End of free preview</h2><p>{book.pageCount-limit} remaining pages · {money(book.priceInCents,book.currency)}. {CHECKOUT_ENABLED ? "Purchase the full edition to continue reading." : "Checkout is not yet available."}</p></div><Link className="eb-button eb-primary" to={detailPath(book)}>Book details</Link></div>}
      {access.purchased&&<div className="eb-footer-note">Reading progress: {state?.reading?.progressPercentage || 0}% completed</div>}
    </>}
  </Shell>;
}
export default function EbookReader(){
  const {ebookId}=useParams();
  const account=useEbookAccount();
  if(account.loading)return <Shell><Wait label="Checking your session…"/></Shell>;
  if(!objectId(ebookId))return <Shell><NavBar back/><Empty title="Invalid book identifier"/></Shell>;
  return <Reader key={ebookId+":"+account.scope} ebookId={ebookId} account={account}/>;
}
