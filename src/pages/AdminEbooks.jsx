import { useEffect, useState, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Plus, Save, ArrowUp, ArrowDown, Trash2, Upload, BookOpen, CheckCircle2, Search, Archive, Eye, FileText, LibraryBig, ShieldCheck } from "lucide-react";
import { Shell, NavBar, Cover, BookCard, AssetImage, PageContent, BookStats, Rating, Wait, Notice, Empty, Pager, Reload, useEbookQuery, useEbookAccount } from "../ebooks/ebookComponents.jsx";
import { api, errorMessage, money, levelText, readerPath, detailPath, objectId } from "../ebooks/ebookApi.js";

const BEGINNER_DRAFT_ID = "6b2cf0ab0ecef0ba2ec894d1";
const canPrepareBeginner = book =>
  String(book?._id || "") === BEGINNER_DRAFT_ID &&
  book?.status === "draft" &&
  !book.publishedAt &&
  book.level === "beginner" &&
  book.pageCount === 0;

const inputFields = [
  ["title","Title",180],["slug","URL slug (optional)",180],["subtitle","Subtitle",250],["author","Author",120],["category","Category",80],["language","Language",40],
];
const freshMeta = book => ({
  title:book?.title || "",slug:book?.slug || "",subtitle:book?.subtitle || "",author:book?.author || "KnockoutCodes",category:book?.category || "Boxing",language:book?.language || "English",
  summary:book?.summary || "",description:book?.description || "",level:book?.level || "all",price:book?((book.priceInCents||0)/100).toFixed(2):"",previewPageCount:String(book?.previewPageCount || 3),
  tags:(book?.tags||[]).join("\n"),highlights:(book?.highlights||[]).join("\n"),isFeatured:Boolean(book?.isFeatured),
});
const lines = value => value.split("\n").map(t=>t.trim()).filter(Boolean);
function metadataPayload(values, book){
  const price=Number(values.price);
  if(!values.title.trim()||!values.price.trim()||!Number.isFinite(price)||price<0||!Number.isSafeInteger(Math.round(price*100))||Math.abs(price*100-Math.round(price*100))>0.000001)throw new Error("Enter a title and a valid price with at most two decimal places.");
  const result={...values,priceInCents:Math.round(price*100),previewPageCount:Number(values.previewPageCount),tags:lines(values.tags),highlights:lines(values.highlights)};
  delete result.price;
  if(!result.slug.trim()||book?.publishedAt||(book && book.status!=="draft"))delete result.slug;
  if(result.tags.length>15||result.highlights.length>12)throw new Error("Use at most 15 tags and 12 highlights.");
  return result;
}
function MetadataForm({book,onSaved,onCancel}){
  const [form,setForm]=useState(()=>freshMeta(book));
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const update=(field,value)=>setForm(previous=>({...previous,[field]:value}));
  async function save(e){
    e.preventDefault();setBusy(true);setError("");setNotice("");
    try{const body=metadataPayload(form,book);const result=book?await api.patch("/admin/"+book._id,body):await api.post("/admin",body);setNotice(result.message);onSaved(result.data);}
    catch(e){setError(errorMessage(e));}finally{setBusy(false);}
  }
  return <form className="eb-form" onSubmit={save}>
    <div className="eb-section-head"><h2>{book?"Book information":"Create an eBook draft"}</h2>{!book&&<button className="eb-button eb-ghost" type="button" onClick={onCancel}>Cancel</button>}</div>
    <div className="eb-form-grid">{inputFields.map(([field,label,max])=><label key={field}>{label}<input value={form[field]} onChange={e=>update(field,e.target.value)} required={field==="title"} maxLength={max} disabled={busy||(field==="slug"&&Boolean(book?.publishedAt))}/></label>)}
      <label>Skill level<select value={form.level} onChange={e=>update("level",e.target.value)}>{["all","beginner","intermediate","advance","complete"].map(level=><option key={level} value={level}>{levelText(level)}</option>)}</select></label>
      <label>Price (USD)<input type="number" min="0" step="0.01" required value={form.price} onChange={e=>update("price",e.target.value)}/></label>
      <label>Preview pages<select value={form.previewPageCount} onChange={e=>update("previewPageCount",e.target.value)}><option value="2">2 pages</option><option value="3">3 pages</option></select></label>
      <label className="eb-checkbox"><input type="checkbox" checked={form.isFeatured} onChange={e=>update("isFeatured",e.target.checked)}/>Feature on storefront</label>
    </div>
    <label>Short summary<textarea rows={2} maxLength={350} value={form.summary} onChange={e=>update("summary",e.target.value)}/></label>
    <label>Description<textarea rows={5} maxLength={12000} value={form.description} onChange={e=>update("description",e.target.value)}/></label>
    <div className="eb-form-grid"><label>Tags (one per line)<textarea rows={3} value={form.tags} onChange={e=>update("tags",e.target.value)}/></label><label>Highlights (one per line)<textarea rows={3} value={form.highlights} onChange={e=>update("highlights",e.target.value)}/></label></div>
    <Notice error>{error}</Notice><Notice>{notice}</Notice><button className="eb-button eb-primary" type="submit" disabled={busy}><Save size={18}/>{busy?"Saving…":book?"Save book information":"Create draft"}</button>
  </form>;
}

function AssetStudio({book,onChanged,scope}){
  const [page,setPage]=useState(1);
  const [kind,setKind]=useState("front_cover");
  const [label,setLabel]=useState("");
  const [file,setFile]=useState(null);
  const [inputKey,setInputKey]=useState(0);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  const assets=useEbookQuery("/admin/"+book._id+"/assets",{page,limit:20},{scope});
  async function upload(e){
    e.preventDefault();setBusy(true);setError("");setNotice("");
    try{const result=await api.upload(book._id,file,kind,label);setNotice(result.message);setFile(null);setInputKey(v=>v+1);assets.reload();onChanged();}
    catch(e){setError(errorMessage(e));}finally{setBusy(false);}
  }
  async function remove(asset){
    if(!window.confirm("Delete this unused image? Referenced images cannot be deleted."))return;
    setBusy(true);setError("");setNotice("");
    try{const result=await api.remove("/admin/"+book._id+"/assets/"+asset._id);setNotice(result.message);assets.reload();onChanged();}
    catch(e){setError(errorMessage(e));}finally{setBusy(false);}
  }
  return <section className="eb-panel"><div className="eb-section-head"><div><h2>Cover and image studio</h2><p>JPG, PNG or WebP · Maximum 5 MB per image.</p></div><Reload onClick={assets.reload} disabled={busy}/></div>
    <div className="eb-cover-pair"><div><h3>Front cover</h3><Cover book={book}/></div><div><h3>Back cover</h3><Cover book={{...book,coverImage:book.backCoverImage}}/></div></div>
    <form className="eb-form eb-upload-form" onSubmit={upload}><div className="eb-form-grid"><label>Image type<select value={kind} onChange={e=>setKind(e.target.value)}><option value="front_cover">Front cover</option><option value="back_cover">Back cover</option><option value="page_image">Interior illustration</option></select></label><label>Label<input maxLength={100} value={label} onChange={e=>setLabel(e.target.value)} placeholder="Optional image label"/></label></div><label>Choose image<input key={inputKey} type="file" accept="image/jpeg,image/png,image/webp" required onChange={e=>setFile(e.target.files?.[0]||null)}/></label><button className="eb-button eb-primary" type="submit" disabled={busy||!file}><Upload size={18}/>{busy?"Working…":"Upload image"}</button></form>
    <Notice error>{error||assets.error}</Notice><Notice>{notice}</Notice>
    {assets.loading?<Wait label="Loading images…"/>:<div className="eb-asset-grid">{(assets.result?.data||[]).map(asset=><article className="eb-asset" key={asset._id}><AssetImage value={asset._id} alt={asset.label||asset.kind}/><strong>{asset.label||asset.kind.replaceAll("_"," ")}</strong><small>{asset.width} × {asset.height}</small><button className="eb-button eb-ghost eb-small" type="button" disabled={busy} onClick={()=>remove(asset)}><Trash2 size={14}/> Delete unused</button></article>)}</div>}
    <Pager page={page} pages={assets.result?.pagination?.totalPages||1} onChange={setPage}/>
  </section>;
}

const blockTypes=["heading","paragraph","quote","list","image","divider"];
const blockDefaults=type=>({type,text:"",headingLevel:2,alignment:"left",listStyle:"bullet",items:[],assetId:null,alt:"",caption:"",imageSize:"full"});
function cleanBlock(block){
  const result={type:block.type};
  if(["heading","paragraph","quote"].includes(block.type)){result.text=block.text||"";result.alignment=block.alignment||"left";if(block.type==="heading")result.headingLevel=Number(block.headingLevel)||2;}
  if(block.type==="list"){result.items=Array.isArray(block.items)?block.items.map(s=>s.trim()).filter(Boolean):lines(block.items||"");result.listStyle=block.listStyle||"bullet";result.alignment=block.alignment||"left";}
  if(block.type==="image"){result.assetId=block.assetId;result.alt=block.alt||"";result.caption=block.caption||"";result.imageSize=block.imageSize||"full";result.alignment=block.alignment||"center";}
  return result;
}
function move(items,index,direction){
  const next=index+direction;
  if(next<0||next>=items.length)return items;
  const copy=[...items];[copy[index],copy[next]]=[copy[next],copy[index]];return copy;
}
function BlockEditor({block,index,count,onChange,onMove,onDelete,assets}){
  const update=(key,value)=>onChange({...block,[key]:value});
  return <div className="eb-block"><div className="eb-section-head"><strong>Block {index+1}</strong><div className="eb-actions"><button type="button" className="eb-icon" aria-label="Move block up" disabled={index===0} onClick={()=>onMove(-1)}><ArrowUp size={16}/></button><button type="button" className="eb-icon" aria-label="Move block down" disabled={index===count-1} onClick={()=>onMove(1)}><ArrowDown size={16}/></button><button type="button" className="eb-icon" aria-label="Remove block" onClick={onDelete}><Trash2 size={16}/></button></div></div>
    <label>Block type<select value={block.type} onChange={e=>onChange(blockDefaults(e.target.value))}>{blockTypes.map(type=><option key={type} value={type}>{type}</option>)}</select></label>
    {["heading","paragraph","quote"].includes(block.type)&&<label>Text<textarea value={block.text||""} rows={block.type==="heading"?2:4} maxLength={12000} required onChange={e=>update("text",e.target.value)}/></label>}
    {block.type==="heading"&&<label>Heading size<select value={block.headingLevel||2} onChange={e=>update("headingLevel",Number(e.target.value))}>{[2,3,4].map(n=><option key={n} value={n}>Heading {n}</option>)}</select></label>}
    {block.type==="list"&&<><label>List style<select value={block.listStyle||"bullet"} onChange={e=>update("listStyle",e.target.value)}><option value="bullet">Bullets</option><option value="numbered">Numbered</option></select></label><label>List items (one per line)<textarea rows={4} required value={Array.isArray(block.items)?block.items.join("\n"):block.items||""} onChange={e=>update("items",e.target.value.split("\n"))}/></label></>}
    {block.type==="image"&&<><label>Protected image<select required value={block.assetId||""} onChange={e=>update("assetId",e.target.value)}><option value="">Select an uploaded image</option>{assets.map(a=><option key={a._id} value={a._id}>{a.label||a._id}</option>)}{block.assetId&&!assets.some(a=>a._id===block.assetId)&&<option value={block.assetId}>Existing illustration</option>}</select></label><label>Alternative text<input required maxLength={250} value={block.alt||""} onChange={e=>update("alt",e.target.value)}/></label><label>Caption<input maxLength={500} value={block.caption||""} onChange={e=>update("caption",e.target.value)}/></label><label>Image size<select value={block.imageSize||"full"} onChange={e=>update("imageSize",e.target.value)}>{["small","medium","full"].map(v=><option key={v} value={v}>{v}</option>)}</select></label></>}
    {block.type!=="divider"&&<label>Alignment<select value={block.alignment||"left"} onChange={e=>update("alignment",e.target.value)}>{["left","center","right","justify"].map(v=><option key={v} value={v}>{v}</option>)}</select></label>}
  </div>;
}
function PageEditor({book,initial,assets,onSaved}){
  const [title,setTitle]=useState(initial?.title||"");
  const [layout,setLayout]=useState(initial?.layout||"standard");
  const [blocks,setBlocks]=useState(initial?.blocks||[]);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [busy,setBusy]=useState(false);
  const [preview,setPreview]=useState(false);
  async function save(e){
    e.preventDefault();setBusy(true);setError("");setNotice("");
    try{
      const body={title:layout==="blank"?"":title,layout,blocks:layout==="blank"?[]:blocks.map(cleanBlock)};
      if(layout!=="blank"&&!body.title.trim()&&!body.blocks.length)throw new Error("Add a title or content block.");
      for(const block of body.blocks){if(block.type==="list"&&(!block.items.length||block.items.length>30))throw new Error("List blocks require 1–30 items.");if(block.type==="image"&&(!objectId(block.assetId)||!block.alt.trim()))throw new Error("Each image requires an uploaded asset and alternative text.");}
      const result=initial?await api.patch("/admin/"+book._id+"/pages/"+initial._id,body):await api.post("/admin/"+book._id+"/pages",body);
      setNotice(result.message);onSaved(result.data);
    }catch(e){setError(errorMessage(e));}finally{setBusy(false);}
  }
  return <form className="eb-form eb-page-editor" onSubmit={save}><div className="eb-section-head"><h2>{initial?"Edit page "+initial.pageNumber:"New page"}</h2><button className="eb-button eb-ghost" type="button" onClick={()=>setPreview(v=>!v)}>{preview?"Hide preview":"Preview page"}</button></div>
    <label>Page layout<select value={layout} onChange={e=>{if(e.target.value==="blank"&&(title||blocks.length)&&!window.confirm("A blank page saves without content. Continue?"))return;setLayout(e.target.value);}}>{["standard","chapter","illustration","blank"].map(v=><option key={v} value={v}>{v}</option>)}</select></label>
    {layout!=="blank"&&<><label>Page title<input maxLength={250} value={title} onChange={e=>setTitle(e.target.value)}/></label>{blocks.map((block,index)=><BlockEditor key={index} block={block} index={index} count={blocks.length} assets={assets} onChange={value=>setBlocks(old=>old.map((b,i)=>i===index?value:b))} onMove={d=>setBlocks(old=>move(old,index,d))} onDelete={()=>setBlocks(old=>old.filter((_,i)=>i!==index))}/>)}<button className="eb-button eb-ghost" type="button" disabled={blocks.length>=40} onClick={()=>setBlocks(old=>[...old,blockDefaults("paragraph")])}><Plus size={17}/> Add content block ({blocks.length}/40)</button></>}
    {preview&&<div className="eb-paper eb-admin-preview"><PageContent page={{title:layout==="blank"?"":title,layout,blocks:layout==="blank"?[]:blocks.map(cleanBlock)}}/></div>}
    <Notice error>{error}</Notice><Notice>{notice}</Notice><button className="eb-button eb-primary" type="submit" disabled={busy}><Save size={18}/>{busy?"Saving page…":"Save page"}</button>
  </form>;
}
function PageStudio({book,scope,onChanged}){
  const [selection,setSelection]=useState("");
  const [revision,setRevision]=useState(0);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [assetPage,setAssetPage]=useState(1);
  const list=useEbookQuery("/admin/"+book._id+"/pages",{},{scope});
  const single=useEbookQuery(selection&&selection!=="new"?"/admin/"+book._id+"/pages/"+selection:"",{},{scope,enabled:objectId(selection)});
  const assets=useEbookQuery("/admin/"+book._id+"/assets",{kind:"page_image",limit:100,page:assetPage},{scope});
  const pages=list.result?.data||[];
  const locked=book.status==="published"||Boolean(book.publishedAt);
  function choose(id){
    if(id===selection)return;
    if(selection&&!window.confirm("Switch pages? Unsaved edits on the current page will be discarded."))return;
    setSelection(id);setRevision(v=>v+1);
  }
  function refresh(){list.reload();single.reload();assets.reload();onChanged();}
  async function reorder(index,direction){
    setBusy(true);setError("");setNotice("");
    try{const result=await api.patch("/admin/"+book._id+"/pages/reorder",{pageIds:move(pages,index,direction).map(p=>p._id)});setNotice(result.message);list.reload();onChanged();}
    catch(e){setError(errorMessage(e));}finally{setBusy(false);}
  }
  async function remove(page){
    if(!window.confirm("Permanently delete page "+page.pageNumber+"?"))return;
    setBusy(true);setError("");setNotice("");
    try{const result=await api.remove("/admin/"+book._id+"/pages/"+page._id);setNotice(result.message);if(selection===page._id)setSelection("");refresh();}
    catch(e){setError(errorMessage(e));}finally{setBusy(false);}
  }
  return <section className="eb-panel"><div className="eb-section-head"><div><h2>Page studio</h2><p>{pages.length} interior pages{locked?" · Previously published page order is protected.":""}</p></div><button type="button" className="eb-button eb-primary" onClick={()=>choose("new")}><Plus size={18}/> New page</button></div>
    <Notice error>{error||list.error||single.error||assets.error}</Notice><Notice>{notice}</Notice>
    <div className="eb-page-studio"><aside className="eb-page-list">
      {list.loading?<Wait/>:pages.map((p,i)=><div className={"eb-page-row "+(selection===p._id?"selected":"")} key={p._id}><button type="button" className="eb-page-select" onClick={()=>choose(p._id)}><strong>Page {p.pageNumber}</strong><span>{p.title||p.layout}</span></button><div className="eb-actions"><button className="eb-icon" type="button" aria-label="Move page up" disabled={busy||locked||i===0} onClick={()=>reorder(i,-1)}><ArrowUp size={14}/></button><button className="eb-icon" type="button" aria-label="Move page down" disabled={busy||locked||i===pages.length-1} onClick={()=>reorder(i,1)}><ArrowDown size={14}/></button><button className="eb-icon" type="button" aria-label="Delete page" disabled={busy||locked} onClick={()=>remove(p)}><Trash2 size={14}/></button></div></div>)}
      {!list.loading&&!pages.length&&<p className="eb-muted">Create the first page.</p>}</aside>
      <div>{assets.result?.pagination?.totalPages>1&&<div className="eb-actions"><span>Illustration picker</span><Pager page={assetPage} pages={assets.result.pagination.totalPages} onChange={setAssetPage}/></div>}{selection==="new"?<PageEditor key={"new:"+revision} book={book} assets={assets.result?.data||[]} onSaved={p=>{setSelection(p._id);setRevision(v=>v+1);refresh();}}/>:selection?single.loading?<Wait label="Loading page…"/>:single.result?.data?<PageEditor key={selection+":"+revision} book={book} initial={single.result.data} assets={assets.result?.data||[]} onSaved={()=>{list.reload();onChanged();}}/>:<Empty title="Page unavailable"/>:<Empty title="Select a page to start editing"/>}</div>
    </div>
  </section>;
}

function publishingChecks(book){
  return [
    ["Author",Boolean(book.author?.trim())],
    ["Description",Boolean(book.description?.trim())],
    ["Price at least $0.50",book.priceInCents>=50],
    ["Front cover",Boolean(book.coverImage)],
    ["Back cover",Boolean(book.backCoverImage)],
    ["More than "+book.previewPageCount+" interior pages",book.pageCount>book.previewPageCount],
  ];
}
function Status({status}){return <span className={"eb-status eb-status-"+status}>{status}</span>;}
function mayDelete(book){return !book.publishedAt&&["draft","archived"].includes(book.status);}
function Editor({id,scope,onBack,onChanged}){
  const book=useEbookQuery("/admin/"+id,{},{scope});
  const [data,setData]=useState(null);
  const [tab,setTab]=useState("metadata");
  const [busy,setBusy]=useState(false);
  const prepareLock=useRef(false);
  const [editionFile,setEditionFile]=useState(null);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [revision,setRevision]=useState(0);
  useEffect(()=>{if(book.result?.data)setData(book.result.data);},[book.result]);
  async function publish(action){
    if(!window.confirm(action==="publish"?"Publish the last saved version of this eBook to the public storefront? Unsaved changes are not included.":"Archive this eBook? Existing verified purchasers retain access."))return;
    setBusy(true);setError("");setNotice("");
    try{const result=await api.patch("/admin/"+id+"/"+action,{});setNotice(result.message);book.reload();onChanged();}
    catch(e){setError(errorMessage(e));}finally{setBusy(false);}
  }
  async function prepareEdition(){
    if(prepareLock.current || busy || book.loading || !canPrepareBeginner(data) || !editionFile)return;
    if(!window.confirm("Prepare the original beginner draft with 24 interior pages and update its subtitle, summary, description, highlights and tags? Existing title, price, covers and preview settings stay unchanged. This does not publish the eBook."))return;
    prepareLock.current=true;setBusy(true);setError("");setNotice("");
    try{
      if(!editionFile.name.toLowerCase().endsWith(".json") || editionFile.size>128*1024)throw new Error("Choose the original private edition JSON file (up to 128 KB).");
      let edition;
      try{edition=JSON.parse(await editionFile.text());}catch{throw new Error("The selected file is not valid JSON.");}
      const result=await api.post("/admin/"+id+"/prepare-beginner-edition",{confirm:"prepare-beginner-edition",edition});
      if(!result?.success || result.data?.pageCount!==24)throw new Error("Preparation could not be confirmed. Refresh the draft before trying again.");
      setData(old=>({...old,pageCount:result.data.pageCount}));
      setEditionFile(null);setNotice(result.message);setRevision(v=>v+1);setTab("pages");book.reload();onChanged();
    }catch(e){setError(errorMessage(e));book.reload();}
    finally{prepareLock.current=false;setBusy(false);}
  }
  function changeTab(next){if(next===tab)return;if(!window.confirm("Switch studio sections? Unsaved edits will be discarded."))return;setTab(next);}
  function refresh(){book.reload();onChanged();}
  if(!data)return book.error?<Notice error>{book.error}</Notice>:<Wait label="Opening creation studio…"/>;
  const checks=publishingChecks(data);
  const ready=checks.every(([,passed])=>passed);
  return <><div className="eb-section-head eb-editor-head"><div><button className="eb-button eb-ghost" type="button" onClick={onBack}>← All books</button><h2>{data.title}</h2><div className="eb-meta"><Status status={data.status}/><span>{data.pageCount} pages</span><span>{money(data.priceInCents,data.currency)}</span></div><div className="eb-admin-engagement"><Rating book={data}/><BookStats book={data}/></div></div><div className="eb-actions"><Link className="eb-button eb-ghost" to={readerPath(data)}><BookOpen size={16}/> Reader preview</Link>{data.status==="published"&&<Link className="eb-button eb-outline" to={detailPath(data)}><Eye size={16}/> View storefront</Link>}{data.status!=="published"&&<button className="eb-button eb-primary" type="button" disabled={busy||book.loading||!ready} onClick={()=>publish("publish")}><CheckCircle2 size={17}/> {data.status==="archived"?"Republish":"Publish"}</button>}{data.status!=="archived"&&<button className="eb-button eb-outline" type="button" disabled={busy||book.loading} onClick={()=>publish("archive")}>Archive</button>}</div></div>
    <Notice error>{error||book.error}</Notice><Notice>{notice}</Notice>
    {canPrepareBeginner(data)&&<section className="eb-prepare-edition" aria-label="Prepare the complete existing beginner eBook">
      <div className="eb-prepare-content"><div className="eb-kicker">Complete the current draft</div>
        <h3>From empty draft to complete training guide.</h3>
        <p>Load 24 protected interior pages, including 20 boxing lessons, drills, a four-week practice plan and a training assessment. Your existing title, covers, price and preview stay intact.</p>
        <div className="eb-prepare-facts"><span><strong>24</strong> interior pages</span><span><strong>20</strong> lessons</span><span><strong>4 weeks</strong> training plan</span></div>
      </div>
      <div className="eb-prepare-upload">
        <label>Private edition file<input type="file" accept=".json,application/json" disabled={busy||book.loading} onChange={e=>setEditionFile(e.target.files?.[0]||null)}/></label>
        <button className="eb-button eb-primary" type="button" disabled={busy||book.loading||!editionFile} onClick={prepareEdition}>{busy?<span className="eb-mini-spinner"/>:<BookOpen size={18}/>} {busy?"Preparing…":"Prepare complete edition"}</button>
      </div>
    </section>}
    {data.status!=="published"&&<div className="eb-publish-board"><div><h3>Ready to publish?</h3><p>{checks.filter(([,ok])=>ok).length} of {checks.length} requirements met. Final validation runs on the server.</p></div><div className="eb-publish-check">{checks.map(([label,ok])=><span key={label} className={ok?"eb-check-ok":""}>{ok?"✓":"○"} {label}</span>)}</div></div>}
    <div className="eb-tabs">{[["metadata","Book information"],["assets","Covers & images"],["pages","Page studio"]].map(([value,label])=><button type="button" key={value} className={"eb-tab "+(tab===value?"active":"")} aria-pressed={tab===value} onClick={()=>changeTab(value)}>{label}</button>)}<Reload disabled={book.loading} onClick={()=>{if(window.confirm("Refresh book information? Unsaved edits will be discarded.")){setRevision(v=>v+1);refresh();}}}/></div>
    <div className="eb-studio-panel">{tab==="metadata"?<section className="eb-panel"><MetadataForm key={id+":"+revision} book={data} onSaved={saved=>{setData(saved);refresh();}}/></section>:tab==="assets"?<AssetStudio key={id+":"+revision} book={data} scope={scope} onChanged={refresh}/>:<PageStudio key={id+":"+revision} book={data} scope={scope} onChanged={refresh}/>}</div>
  </>;
}
function Moderation({scope}){
  const [status,setStatus]=useState("pending");
  const [page,setPage]=useState(1);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const queue=useEbookQuery("/admin/comments",{status,page,limit:20},{scope});
  async function action(item,status){
    setBusy(true);setError("");setNotice("");
    try{const result=await api.patch("/admin/"+item.ebook+"/comments/"+item._id+"/moderate",{status});setNotice(result.message);queue.reload();}
    catch(e){setError(errorMessage(e));}finally{setBusy(false);}
  }
  return <section className="eb-panel"><div className="eb-section-head"><h2>Discussion moderation</h2><Reload disabled={busy||queue.loading} onClick={queue.reload}/></div><label>Filter by status<select value={status} onChange={e=>{setStatus(e.target.value);setPage(1);}}>{["pending","approved","hidden","deleted","all"].map(s=><option key={s} value={s}>{s}</option>)}</select></label><Notice error>{error||queue.error}</Notice><Notice>{notice}</Notice>
    {queue.loading?<Wait/>:!(queue.result?.data||[]).length?<Empty title="No comments in this queue"/>:queue.result.data.map(item=><article className="eb-comment" key={item._id}><div className="eb-section-head"><div><strong>{item.author?.name||"Former member"}</strong><p>{item.book?.title||"eBook"} · {item.status}</p></div><span className="eb-tag">{item.status}</span></div><p>{item.body}</p>{item.status!=="deleted"&&<div className="eb-actions"><button className="eb-button eb-primary" type="button" disabled={busy||item.status==="approved"} onClick={()=>action(item,"approved")}>Approve</button><button className="eb-button eb-ghost" type="button" disabled={busy||item.status==="hidden"} onClick={()=>action(item,"hidden")}>Hide</button></div>}</article>)}
    <Pager page={page} pages={queue.result?.pagination?.totalPages||1} onChange={setPage}/>
  </section>;
}
function Studio({scope}){
  const [params,setParams]=useSearchParams();
  const selected=params.get("book")||"";
  const [mode,setMode]=useState("books");
  const [create,setCreate]=useState(false);
  const [search,setSearch]=useState("");
  const [q,setQ]=useState("");
  const [filter,setFilter]=useState("");
  const [sort,setSort]=useState("");
  const [page,setPage]=useState(1);
  const [busy,setBusy]=useState("");
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  const books=useEbookQuery("/admin/all",{q,status:filter,sort,page,limit:12},{scope,enabled:mode==="books"});
  const counts=books.result?.counts;
  const rows=books.result?.data||[];
  const maxPages=books.result?.meta?.pages||1;
  useEffect(()=>{if(books.result&&page>maxPages)setPage(maxPages);},[books.result,page,maxPages]);

  function open(id){if(create&&!window.confirm("Discard unsaved draft details?"))return;setCreate(false);setParams({book:id});}
  function back(){if(window.confirm("Return to all books? Unsaved edits will be discarded."))setParams({});}
  function chooseMode(next){
    if(next===mode||busy)return;
    if((selected||create)&&!window.confirm("Switch studio views? Unsaved edits will be discarded."))return;
    setCreate(false);setMode(next);
  }
  function chooseFilter(status){setFilter(status);setPage(1);}
  function toggleCreate(){
    if(create&&!window.confirm("Discard unsaved draft details?"))return;
    setCreate(v=>!v);
  }
  async function manage(book,action){
    if(busy)return;
    const message=action==="delete"
      ? 'Permanently delete "'+book.title+'", its draft pages and images? This cannot be undone.'
      : 'Archive "'+book.title+'"? It will leave the public store. Verified purchasers retain access.';
    if(!window.confirm(message))return;
    setBusy(book._id);setError("");setNotice("");
    try{
      const result=action==="delete"?await api.remove("/admin/"+book._id):await api.patch("/admin/"+book._id+"/archive",{});
      setNotice(result.message||"Book updated.");
      books.reload();
    }catch(e){setError(errorMessage(e));}finally{setBusy("");}
  }
  return <Shell className={"eb-studio-suite"+(mode==="books"&&!objectId(selected)?" eb-collection-suite":"")}><NavBar back/>
    <header className="eb-studio-hero"><div><p className="eb-kicker">KnockoutCodes publishing</p><h1>eBook Studio</h1><p>Create, manage and publish your premium boxing library.</p></div><div className="eb-actions"><Link className="eb-button eb-outline" to="/ebooks"><Eye size={17}/> View bookstore</Link>{mode==="books"&&!objectId(selected)&&<button className="eb-button eb-primary" type="button" disabled={Boolean(busy)} onClick={toggleCreate}><Plus size={20}/> {create?"Close creation form":"Create eBook"}</button>}</div></header>
    <div className="eb-tabs"><button className={"eb-tab "+(mode==="books"?"active":"")} type="button" onClick={()=>chooseMode("books")}>Collection</button><button className={"eb-tab "+(mode==="comments"?"active":"")} type="button" onClick={()=>chooseMode("comments")}>Comment moderation</button></div>
    {mode==="comments"?<Moderation scope={scope}/>:objectId(selected)?<Editor key={selected} id={selected} scope={scope} onBack={back} onChanged={books.reload}/>:<>
      <div className="eb-studio-metrics" aria-label="Collection overview">
        {[["","Total titles","total",LibraryBig],["published","Published","published",CheckCircle2],["draft","Drafts","draft",FileText],["archived","Archived","archived",Archive]].map(([status,label,key,Icon])=><button key={key} type="button" disabled={Boolean(busy)} className={"eb-metric "+(filter===status?"active":"")} aria-pressed={filter===status} onClick={()=>chooseFilter(status)}><Icon size={24}/><span>{label}<strong>{counts?.[key]??"—"}</strong></span></button>)}
      </div>
      {create&&<section className="eb-panel"><MetadataForm onSaved={book=>{books.reload();setCreate(false);setParams({book:book._id});}} onCancel={toggleCreate}/></section>}
      <section className="eb-studio-collection">
        <div className="eb-section-head"><div><h2>Manage collection</h2><p>{books.result?.meta?.total??"—"} matching titles</p></div><Reload disabled={books.loading||Boolean(busy)} onClick={books.reload}/></div>
        <div className="eb-tools"><form className="eb-search" onSubmit={e=>{e.preventDefault();setQ(search.trim());setPage(1);}}><Search size={18}/><input value={search} maxLength={100} onChange={e=>setSearch(e.target.value)} placeholder="Search books" aria-label="Search admin books"/><button className="eb-button eb-primary" type="submit">Search</button></form><label className="eb-select-label">Status<select value={filter} onChange={e=>chooseFilter(e.target.value)}><option value="">All statuses</option>{["draft","published","archived"].map(s=><option key={s} value={s}>{s}</option>)}</select></label><label className="eb-select-label">Sort<select value={sort} onChange={e=>{setSort(e.target.value);setPage(1);}}><option value="">Recently updated</option><option value="newest">Newest</option><option value="popular">Most read</option><option value="rating">Top rated</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option></select></label></div>
        <Notice error>{error||books.error}</Notice><Notice>{notice}</Notice>
        {books.loading?<Wait label="Refreshing collection…"/>:books.error?<button type="button" className="eb-button eb-outline" onClick={books.reload}>Try again</button>:!rows.length?<Empty title={q||filter?"No matching eBooks":"Create your first eBook"}>{q||filter?<button type="button" className="eb-button eb-ghost" onClick={()=>{setQ("");setSearch("");chooseFilter("");}}>Clear filters</button>:<button type="button" className="eb-button eb-primary" onClick={()=>setCreate(true)}><Plus size={17}/> Create eBook</button>}</Empty>:<div className="eb-card-grid">{rows.map(book=><BookCard key={book._id} book={book} admin={{onDetails:()=>open(book._id),onArchive:book.status!=="archived"?()=>manage(book,"archive"):null,onDelete:mayDelete(book)?()=>manage(book,"delete"):null,busy:Boolean(busy),working:busy===book._id}}/>)}</div>}
        <Pager page={page} pages={maxPages} onChange={setPage} disabled={books.loading||Boolean(busy)}/>
      </section>
      <div className="eb-footer-note"><ShieldCheck size={19}/><span>Only published books appear in the storefront. Archive published books to preserve purchased access.</span></div>
    </>}
  </Shell>;
}
export default function AdminEbooks(){
  const account=useEbookAccount();
  if(account.loading)return <Shell><Wait/></Shell>;
  if(!account.staff)return <Shell><NavBar back/><Notice error>Administrator access required.</Notice></Shell>;
  return <Studio key={account.scope} scope={account.scope}/>;
}
