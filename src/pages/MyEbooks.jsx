import { useState } from "react";
import { Link } from "react-router-dom";
import { LibraryBig, ArrowUpRight } from "lucide-react";
import { Shell, NavBar, BookCard, Wait, Empty, Notice, Reload, useEbookQuery, useEbookAccount } from "../ebooks/ebookComponents.jsx";
export default function MyEbooks() {
  const account = useEbookAccount();
  const [view, setView] = useState("purchased");
  const [cursors, setCursors] = useState([null]);
  const cursor = cursors.at(-1);
  const library = useEbookQuery("/my/library", { view, cursor, limit: 12 }, { enabled: account.customer && !account.loading, scope: account.scope, refreshOnFocus:true });
  const books = library.result?.data || [];
  return <Shell className="eb-collection-suite"><NavBar back/><header className="eb-studio-hero eb-library-hero"><div><p className="eb-kicker">Your personal collection</p><h1>My eBooks</h1><p>Pick up where you left off, revisit your saved editions and build your boxing knowledge.</p></div><Link className="eb-button eb-primary" to="/ebooks"><LibraryBig size={18}/> Explore bookstore <ArrowUpRight size={15}/></Link></header>
    {!account.loading && !account.customer ? <Empty title="Customer library"><p>Sign in with a customer account to view purchased books.</p><Link className="eb-button eb-primary" to="/ebooks">Browse books</Link></Empty> : <>
      <div className="eb-section-head"><div className="eb-tabs">{[["purchased","Purchased"],["favorites","Favorites"],["liked","Liked"]].map(([id,label])=><button type="button" className={"eb-tab " + (view===id?"active":"")} key={id} onClick={()=>{setView(id);setCursors([null]);}} aria-pressed={view===id}>{label}</button>)}</div><Reload onClick={library.reload} disabled={library.loading} busy={library.refreshing}/></div>
      {library.error && <Notice error>{library.error}</Notice>}
      {library.loading || account.loading ? <Wait/> : !library.error && (books.length ? <div className="eb-card-grid">{books.map((entry)=><BookCard key={entry.ebook._id+account.scope} book={entry.ebook} state={entry} account={account} onChanged={library.reload} refreshing={library.refreshing}/>)}</div> : <Empty title={"No " + view + " books yet"}><Link className="eb-button eb-primary" to="/ebooks">Explore the bookstore</Link></Empty>)}
      <div className="eb-pager"><button type="button" className="eb-button eb-ghost" disabled={cursors.length===1 || library.loading} onClick={()=>setCursors((old)=>old.slice(0,-1))}>Previous</button><button type="button" className="eb-button eb-ghost" disabled={!library.result?.pagination?.nextCursor || library.loading} onClick={()=>setCursors((old)=>[...old,library.result.pagination.nextCursor])}>Next</button></div>
    </>}
  </Shell>;
}
