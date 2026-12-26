import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowDown, ArrowUpRight, BookOpen, Search, LibraryBig } from "lucide-react";
import { Shell, NavBar, Cover, BookCard, BookStats, Rating, Empty, Wait, Notice, Pager, Reload, useEbookQuery, useEbookAccount } from "../ebooks/ebookComponents.jsx";
import { FeaturedEbookReviews } from "../ebooks/EbookReviews.jsx";
import { detailPath, readerPath, money, levelText } from "../ebooks/ebookApi.js";

export default function Ebook() {
  const account = useEbookAccount();
  const [params] = useSearchParams();
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [level, setLevel] = useState("");
  const [sort, setSort] = useState("");
  const [page, setPage] = useState(1);
  const catalog = useEbookQuery("/", { q, level, sort, page, limit: 12 }, { enabled: !account.loading, scope: account.scope, refreshOnFocus:true });
  const books = catalog.result?.data || [];
  const featured = books.find((book) => book.isFeatured) || books[0];
  const checkoutVerified = account.customer && !catalog.refreshing && books.some(book =>
    String(book._id) === params.get("ebookId") && book.viewer?.purchased === true);

  return <Shell className="eb-collection-suite">
    <NavBar/>
    {params.get("checkout") === "success" && <Notice>{checkoutVerified ? "Payment verified. Your eBook is available." : "Payment confirmation is being checked. Access appears in your library only when the payment is verified."} <Link to="/my-ebooks">Check my library</Link>.</Notice>}
    {params.get("checkout") === "cancelled" && <Notice>Checkout was cancelled. You can continue browsing the library.</Notice>}
    <header className="eb-hero">
      <div className="eb-hero-copy">
        <p className="eb-kicker">{featured ? "Featured KnockoutCodes edition" : "The KnockoutCodes collection"}</p>
        {featured ? <>
          <div className="eb-featured-meta"><span>{levelText(featured.level)}</span><span>{featured.pageCount} pages</span><span>Digital edition</span></div>
          <h1 className="eb-featured-title">{featured.title}</h1>
          <p>{featured.summary || featured.subtitle || "Discover the complete training guide."}</p>
          <div className="eb-featured-rating"><Rating book={featured}/><strong>{money(featured.priceInCents,featured.currency)}</strong></div>
          <div className="eb-featured-stats"><BookStats book={featured}/></div>
          <div className="eb-actions"><Link className="eb-button eb-primary" to={detailPath(featured)}>Explore this book <ArrowUpRight size={17}/></Link><Link className="eb-button eb-outline" to={readerPath(featured)}><BookOpen size={17}/> {account.customer && featured.viewer?.purchased ? "Open owned book" : "Read free preview"}</Link></div>
        </> : <>
          <h1>Build the fighter.<br/><em>Master the craft.</em></h1><p>Explore boxing blueprints, technique breakdowns and training systems. Open a book and read the free preview before you choose.</p>
          <div className="eb-actions"><a className="eb-button eb-primary" href="#collection">Explore the collection <ArrowDown size={17}/></a>{account.customer && <Link className="eb-button eb-outline" to="/my-ebooks"><LibraryBig size={17}/> My library</Link>}</div>
        </>}
      </div>
      <div className="eb-hero-art">{featured ? <Link to={detailPath(featured)} aria-label={"Explore " + featured.title}><Cover book={featured} className="eb-hero-cover"/></Link> : <Cover className="eb-hero-cover" book={{title:"The boxing library",author:"KnockoutCodes"}}/>}</div>
    </header>
    <section id="collection" className="eb-section">
      <div className="eb-section-head"><div><p className="eb-kicker">Digital editions</p><h2>The collection</h2><p>{catalog.result ? (catalog.result.meta?.total ?? books.length) + " published books" : "Find your next training guide."}</p></div><Reload onClick={catalog.reload} disabled={catalog.loading} busy={catalog.refreshing}/></div>
      <div className="eb-tools">
        <form className="eb-search" onSubmit={(event) => {event.preventDefault();setQ(search.trim());setPage(1);}}><Search size={19}/><input value={search} maxLength={100} aria-label="Search books" placeholder="Search titles, topics, authors…" onChange={(event)=>setSearch(event.target.value)}/><button className="eb-button eb-primary" type="submit">Search</button></form>
        <label className="eb-select-label">Level<select value={level} onChange={(e)=>{setLevel(e.target.value);setPage(1);}}><option value="">Any level</option><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advance">Advanced</option><option value="complete">Complete</option></select></label>
        <label className="eb-select-label">Sort<select value={sort} onChange={(e)=>{setSort(e.target.value);setPage(1);}}><option value="">Featured</option><option value="newest">Newest</option><option value="popular">Popular</option><option value="rating">Top rated</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option></select></label>
      </div>
      {catalog.error && <Notice error>{catalog.error}</Notice>}
      {catalog.loading || account.loading ? <Wait label="Opening the collection…"/> : !catalog.error && (books.length ? <div className="eb-card-grid">{books.map((book)=><BookCard key={book._id+account.scope} book={book} storefront state={account.customer ? book.viewer : undefined} account={account} onChanged={catalog.reload} refreshing={catalog.refreshing}/>)}</div> : <Empty title="No published books found"><p>Try another search or check back as new titles are published.</p>{account.staff && <Link className="eb-button eb-primary" to="/admin/ebooks">Create a book</Link>}</Empty>)}
      <Pager page={page} pages={catalog.result?.meta?.pages || 1} onChange={setPage} disabled={catalog.loading}/>
    </section>
    {featured && <FeaturedEbookReviews key={featured._id} book={featured}/> }
    <div className="eb-footer-note"><BookOpen size={20}/><span>Read free previews. Your purchased editions stay in your personal library.</span></div>
  </Shell>;
}
