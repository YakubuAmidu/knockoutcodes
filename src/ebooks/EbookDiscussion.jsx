import { useState } from "react";
import { MessageCircle, Pencil, Trash2 } from "lucide-react";
import { api, errorMessage } from "./ebookApi.js";
import { useEbookAccount, useEbookQuery, Wait, Notice, Empty, Pager, Reload } from "./ebookComponents.jsx";

function CommentRow({ item, ebookId, canPost, scope, onChanged, onReply, nested = false }) {
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [body, setBody] = useState(item.body || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [replyPage,setReplyPage] = useState(1);
  const replies = useEbookQuery("/" + ebookId + "/comments", { parentId:item._id, page:replyPage, limit:15 }, {enabled:expanded && !nested, scope});
  async function edit(event) {
    event.preventDefault();setError("");setBusy(true);
    try { await api.patch("/" + ebookId + "/comments/" + item._id, {body:body.trim()});setEditing(false);onChanged(); }
    catch(e){setError(errorMessage(e));}finally{setBusy(false);}
  }
  async function remove() {
    if (!window.confirm("Delete this comment?")) return;
    setBusy(true);setError("");
    try {await api.remove("/" + ebookId + "/comments/" + item._id);onChanged();}
    catch(e){setError(errorMessage(e));}finally{setBusy(false);}
  }
  return <article className={"eb-comment " + (nested?"eb-reply":"")}>
    <div className="eb-comment-head"><div className="eb-avatar">{(item.author?.name || "?")[0].toUpperCase()}</div><div><strong>{item.author?.name || "Former member"}</strong>{item.author?.isStaff && <span className="eb-tag">Staff</span>}<small>{item.createdAt ? new Date(item.createdAt).toLocaleDateString() : ""}{item.editedAt ? " · Edited" : ""}</small></div>{item.status !== "approved" && <span className="eb-tag">{item.status}</span>}</div>
    {editing ? <form onSubmit={edit}><textarea value={body} onChange={e=>setBody(e.target.value)} maxLength={1200} minLength={2} required rows={3}/><div className="eb-actions"><button className="eb-button eb-primary" disabled={busy} type="submit">Save</button><button className="eb-button eb-ghost" type="button" onClick={()=>setEditing(false)}>Cancel</button></div></form> : <p>{item.body}</p>}
    <Notice error>{error}</Notice>
    <div className="eb-actions">
      {!nested && !item.parent && item.status==="approved" && canPost && <button className="eb-button eb-ghost eb-small" onClick={()=>onReply(item)} type="button"><MessageCircle size={15}/> Reply</button>}
      {!nested && !item.parent && item.replyCount>0 && <button className="eb-button eb-ghost eb-small" onClick={()=>setExpanded(!expanded)} type="button" aria-expanded={expanded}>{expanded?"Hide replies":item.replyCount+" replies"}</button>}
      {item.canEdit && <button className="eb-button eb-ghost eb-small" onClick={()=>{setBody(item.body);setEditing(true);}} type="button" disabled={busy}><Pencil size={14}/> Edit</button>}
      {item.canDelete && <button className="eb-button eb-ghost eb-small" onClick={remove} type="button" disabled={busy}><Trash2 size={14}/> Delete</button>}
    </div>
    {expanded && <div className="eb-replies">{replies.loading?<Wait label="Loading replies…"/>:<>{replies.result?.data?.map(reply=><CommentRow key={reply._id} item={reply} ebookId={ebookId} nested canPost={false} scope={scope} onChanged={()=>{replies.reload();onChanged();}} onReply={onReply}/>)}<Notice error>{replies.error}</Notice><Pager page={replyPage} pages={replies.result?.pagination?.totalPages || 1} onChange={setReplyPage}/></>}</div>}
  </article>;
}

export default function EbookDiscussion({ ebookId, canPost }) {
  const account = useEbookAccount();
  const [scope,setScope] = useState("public");
  const [page,setPage] = useState(1);
  const [body,setBody] = useState("");
  const [parent,setParent] = useState(null);
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState("");
  const [error,setError] = useState("");
  const comments = useEbookQuery("/" + ebookId + "/comments", {scope,page,limit:15}, {enabled:!account.loading,scope:account.scope});
  async function submit(event) {
    event.preventDefault();setBusy(true);setError("");setNotice("");
    try{
      const result=await api.post("/"+ebookId+"/comments",{body:body.trim(), ...(parent ? {parentId:parent._id}: {})});
      setBody("");setParent(null);setNotice(result.message || "Comment saved.");comments.reload();
    }catch(e){setError(errorMessage(e));}finally{setBusy(false);}
  }
  return <section className="eb-panel eb-discussion"><div className="eb-section-head"><div><h2>Reader discussion</h2><p>Discuss the book with other readers.</p></div><Reload onClick={comments.reload} disabled={comments.loading}/></div>
    {account.signedIn && <div className="eb-tabs">{[["public","Public discussion"],["mine","My comments"]].map(([id,label])=><button className={"eb-tab "+(scope===id?"active":"")} type="button" key={id} onClick={()=>{setScope(id);setPage(1);}} aria-pressed={scope===id}>{label}</button>)}</div>}
    {canPost ? <form className="eb-comment-form" onSubmit={submit}>{parent && <div className="eb-actions"><span>Replying to {parent.author?.name}</span><button type="button" className="eb-button eb-ghost" onClick={()=>setParent(null)}>Cancel reply</button></div>}<label>Your comment<textarea rows={3} required minLength={2} maxLength={1200} value={body} onChange={e=>setBody(e.target.value)} placeholder="Share a question or observation…"/></label><button className="eb-button eb-primary" type="submit" disabled={busy || body.trim().length<2}>{busy?"Submitting…":"Submit comment"}</button></form> : <p className="eb-muted">Purchased readers can participate in the discussion.</p>}
    <Notice error>{error || comments.error}</Notice><Notice>{notice}</Notice>
    {comments.loading ? <Wait label="Loading discussions…"/> : !comments.error && ((comments.result?.data || []).length ? comments.result.data.map(item=><CommentRow key={item._id} item={item} ebookId={ebookId} scope={account.scope} canPost={canPost} onChanged={comments.reload} onReply={setParent}/>) : <Empty title="No comments yet"/>)}
    <Pager page={page} pages={comments.result?.pagination?.totalPages||1} onChange={setPage}/>
  </section>;
}
