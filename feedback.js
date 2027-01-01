(() => {
"use strict";
if(window.__toolzFeedbackLoaded)return;window.__toolzFeedbackLoaded=true;
const API="https://toolz-admin-api.lakninduk.workers.dev/api/feedback";
const path=location.pathname.replace(/\/+$/,"")||"/";
let slug=path.startsWith("/tools/")?(path.split("/")[2]||""):(path.split("/").filter(Boolean).pop()||"").replace(/\.html$/i,"");
slug=slug.toLowerCase().replace(/[^a-z0-9-]/g,"").slice(0,70);
if(!slug||slug==="admin"||slug==="index")return;
const toolName=(document.querySelector("h1")?.textContent||document.title||slug).replace(/\s*\|\s*Toolz.*$/i,"").replace(/\s+/g," ").trim().slice(0,90);
const visitorKey="toolz_feedback_visitor_v1";let visitorId="";
try{visitorId=localStorage.getItem(visitorKey)||"";if(!/^[a-f0-9-]{16,80}$/i.test(visitorId)){visitorId=crypto.randomUUID?crypto.randomUUID():Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,"0")).join("");localStorage.setItem(visitorKey,visitorId);}}catch{visitorId=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,"0")).join("");}
const cooldown="toolz_feedback_done_"+slug,sessionKey="toolz_feedback_dismissed_"+slug;let ratingCooldownActive=false;try{ratingCooldownActive=Number(localStorage.getItem(cooldown)||0)>Date.now();}catch{}
const css=document.createElement("style");css.textContent=`
#tz-feedback-trigger{position:fixed;z-index:2147483000;left:16px;bottom:16px;border:1px solid #493653;border-radius:999px;padding:11px 15px;background:#17121f;color:#fff;font:700 12px Inter,system-ui,sans-serif;box-shadow:0 8px 28px #0008;cursor:pointer}#tz-feedback-trigger span{color:#f59e0b;margin-right:5px}
#tz-feedback-overlay{position:fixed;inset:0;z-index:2147483001;display:none;align-items:center;justify-content:center;padding:18px;background:#05040bd9;backdrop-filter:blur(9px);font-family:Inter,system-ui,sans-serif}#tz-feedback-overlay.open{display:flex}
#tz-feedback-card{width:min(100%,420px);position:relative;border:1px solid #403348;border-radius:22px;padding:25px;background:radial-gradient(circle at 100% 0%,#a855f71b,transparent 38%),linear-gradient(145deg,#17131e,#0d0d13);color:#f8f5fb;box-shadow:0 24px 80px #000b}
#tz-feedback-close{position:absolute;right:13px;top:13px;width:32px;height:32px;border:1px solid #403348;border-radius:50%;background:#211a28;color:#bdb2c8;font-size:19px;cursor:pointer}
#tz-feedback-kicker{font-size:10px;letter-spacing:1.7px;text-transform:uppercase;color:#c084fc;font-weight:900}#tz-feedback-title{font-size:22px;margin:9px 36px 6px 0}#tz-feedback-sub{font-size:12px;color:#aaa0b2;line-height:1.6;margin:0 0 18px}
#tz-feedback-stars{display:flex;gap:8px;justify-content:center;margin:18px 0 9px}.tz-star{width:48px;height:48px;border:1px solid #493653;border-radius:13px;background:#17121f;color:#61566b;font-size:27px;cursor:pointer}.tz-star[aria-pressed=true]{background:#3a2810;border-color:#f59e0b;color:#fbbf24}
#tz-feedback-rating-label{text-align:center;color:#b7a9c3;font-size:11px;min-height:17px;margin-bottom:15px}#tz-feedback-comment{width:100%;min-height:86px;resize:vertical;border:1px solid #403348;border-radius:12px;background:#09090f;color:#fff;padding:12px;font:12px/1.5 Inter,system-ui,sans-serif}
#tz-feedback-count{display:block;text-align:right;color:#817788;font-size:10px;margin-top:5px}#tz-feedback-send{width:100%;border:0;border-radius:11px;background:linear-gradient(100deg,#f59e0b,#fbbf24);color:#211506;font-weight:900;font-size:12px;padding:13px;margin-top:15px;cursor:pointer}#tz-feedback-send:disabled{opacity:.45;cursor:not-allowed}
#tz-feedback-later{display:block;margin:11px auto 0;border:0;background:transparent;color:#93889d;font-size:11px;cursor:pointer;padding:7px}#tz-feedback-message{font-size:11px;text-align:center;color:#fca5a5;min-height:16px;margin-top:8px}
#tz-feedback-success{text-align:center;padding:24px 5px 8px}#tz-feedback-success strong{display:block;font-size:19px;margin:10px 0 6px}#tz-feedback-success p{color:#aaa0b2;font-size:12px;line-height:1.6}
@media(max-width:480px){#tz-feedback-card{padding:22px 18px;border-radius:18px}.tz-star{width:44px;height:44px}}
`;document.head.appendChild(css);
const trigger=document.createElement("button");trigger.id="tz-feedback-trigger";trigger.innerHTML='<span>★</span> Rate this tool';trigger.type="button";
const overlay=document.createElement("div");overlay.id="tz-feedback-overlay";overlay.innerHTML='<section id="tz-feedback-card" role="dialog" aria-modal="true" aria-labelledby="tz-feedback-title"><button id="tz-feedback-close" type="button" aria-label="Close">×</button><div id="tz-feedback-form"><div id="tz-feedback-kicker">A tiny rating helps</div><h2 id="tz-feedback-title">How was your experience?</h2><p id="tz-feedback-sub">Your quick feedback helps us make Toolz better. No account or personal details needed.</p><div id="tz-feedback-stars"><button class="tz-star" data-rating="1" type="button" aria-pressed="false">★</button><button class="tz-star" data-rating="2" type="button" aria-pressed="false">★</button><button class="tz-star" data-rating="3" type="button" aria-pressed="false">★</button><button class="tz-star" data-rating="4" type="button" aria-pressed="false">★</button><button class="tz-star" data-rating="5" type="button" aria-pressed="false">★</button></div><div id="tz-feedback-rating-label">Tap a star to rate</div><textarea id="tz-feedback-comment" maxlength="300" placeholder="Anything we could improve? (optional)"></textarea><span id="tz-feedback-count">0 / 300</span><button id="tz-feedback-send" type="button" disabled>Send feedback</button><div id="tz-feedback-message" role="status"></div><button id="tz-feedback-later" type="button">Maybe later</button></div><div id="tz-feedback-success" hidden><strong>Thank you!</strong><p>Your feedback has been sent. It helps us improve this tool.</p><button id="tz-feedback-done" type="button">Close</button></div></section>';
document.body.append(trigger,overlay);if(ratingCooldownActive)trigger.hidden=true;let rating=0;const labels=["","Needs improvement","Could be better","It's okay","Really good","Excellent!"],stars=[...overlay.querySelectorAll(".tz-star")],send=overlay.querySelector("#tz-feedback-send"),comment=overlay.querySelector("#tz-feedback-comment");
const close=()=>{overlay.classList.remove("open");try{sessionStorage.setItem(sessionKey,"1");}catch{}},open=()=>{overlay.classList.add("open");overlay.querySelector("#tz-feedback-close").focus();};
trigger.onclick=open;overlay.querySelector("#tz-feedback-close").onclick=close;overlay.querySelector("#tz-feedback-later").onclick=close;overlay.querySelector("#tz-feedback-done").onclick=close;overlay.onclick=e=>{if(e.target===overlay)close();};document.addEventListener("keydown",e=>{if(e.key==="Escape"&&overlay.classList.contains("open"))close();});
stars.forEach(b=>b.onclick=()=>{rating=Number(b.dataset.rating);stars.forEach(s=>s.setAttribute("aria-pressed",String(Number(s.dataset.rating)<=rating)));overlay.querySelector("#tz-feedback-rating-label").textContent=labels[rating];send.disabled=false;});
comment.oninput=()=>overlay.querySelector("#tz-feedback-count").textContent=comment.value.length+" / 300";
send.onclick=async()=>{if(!rating||send.disabled)return;send.disabled=true;overlay.querySelector("#tz-feedback-message").textContent="Sending…";try{const r=await fetch(API,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({toolSlug:slug,toolName,rating,comment:comment.value.trim(),visitorId})});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||"Could not send feedback.");localStorage.setItem(cooldown,String(Date.now()+30*86400000));overlay.querySelector("#tz-feedback-form").hidden=true;overlay.querySelector("#tz-feedback-success").hidden=false;trigger.hidden=true;}catch(e){overlay.querySelector("#tz-feedback-message").textContent=e.message;send.disabled=false;}};
// Visitor reply inbox. Replies are tied to this browser anonymous ID, not an email address.
const replyStyle=document.createElement("style");
replyStyle.textContent="#tz-reply-trigger{position:fixed;z-index:2147483000;right:16px;bottom:16px;border:1px solid #62408a;border-radius:999px;padding:11px 15px;background:#21152d;color:#fff;font:800 12px Inter,system-ui,sans-serif;box-shadow:0 8px 28px #0008;cursor:pointer}#tz-reply-overlay{position:fixed;inset:0;z-index:2147483002;display:none;align-items:center;justify-content:center;padding:18px;background:#05040bd9;backdrop-filter:blur(9px);font-family:Inter,system-ui,sans-serif}#tz-reply-overlay.open{display:flex}#tz-reply-card{width:min(100%,480px);max-height:min(80vh,680px);overflow:auto;border:1px solid #493653;border-radius:20px;padding:22px;background:linear-gradient(145deg,#17131e,#0d0d13);color:#f8f5fb;box-shadow:0 24px 80px #000b}.tz-reply-item{padding:13px;margin-top:10px;border:1px solid #403348;border-radius:12px;background:#100d16}.tz-reply-item strong{font-size:12px}.tz-reply-item small{display:block;color:#a99db1;font-size:10px;margin-top:5px}.tz-reply-item blockquote{margin:10px 0 0;padding:10px;border-left:3px solid #a855f7;background:#21182a;border-radius:7px;font-size:12px;line-height:1.65;white-space:pre-wrap;overflow-wrap:anywhere}#tz-reply-close{float:right;border:1px solid #493653;border-radius:9px;background:#211a28;color:#fff;padding:7px 10px;cursor:pointer}";
document.head.appendChild(replyStyle);
const replyTrigger=document.createElement("button");replyTrigger.id="tz-reply-trigger";replyTrigger.type="button";replyTrigger.hidden=true;replyTrigger.textContent="✉ Toolz replied";
const replyOverlay=document.createElement("div");replyOverlay.id="tz-reply-overlay";
replyOverlay.innerHTML='<section id="tz-reply-card" role="dialog" aria-modal="true"><button id="tz-reply-close" type="button">Close</button><h2>Replies from Toolz</h2><p style="color:#aaa0b2;font-size:12px;line-height:1.6">Responses to your feedback appear here. This inbox is linked to this browser only.</p><div id="tz-reply-list"><p>Loading replies…</p></div></section>';
document.body.append(replyTrigger,replyOverlay);
const escReply=value=>String(value||"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const showReplies=async()=>{replyOverlay.classList.add("open");const list=replyOverlay.querySelector("#tz-reply-list");list.innerHTML="<p>Loading replies…</p>";try{const r=await fetch(API+"/replies?visitorId="+encodeURIComponent(visitorId),{cache:"no-store"});const d=await r.json();if(!r.ok)throw Error(d.error||"Could not load replies.");const rows=d.replies||[];list.innerHTML=rows.length?rows.map(x=>'<article class="tz-reply-item"><strong>'+escReply(x.tool_name)+' · '+("★".repeat(Number(x.rating)||0))+'</strong><small>Feedback #'+Number(x.id)+' · '+(x.replied_at?new Date(Number(x.replied_at)*1000).toLocaleString():"")+'</small><blockquote>'+escReply(x.reply)+'</blockquote></article>').join(""):"<p>No replies yet. When Toolz responds, the message will appear here.</p>";}catch(e){list.textContent=e.message;}};
replyTrigger.onclick=showReplies;replyOverlay.querySelector("#tz-reply-close").onclick=()=>replyOverlay.classList.remove("open");replyOverlay.onclick=e=>{if(e.target===replyOverlay)replyOverlay.classList.remove("open");};
window.addEventListener("message",event=>{if(event.data?.type==="toolz-open-feedback-replies")showReplies();});
if(new URLSearchParams(location.search).get("feedback")==="replies")setTimeout(showReplies,500);
const checkReplies=async()=>{try{const r=await fetch(API+"/replies?visitorId="+encodeURIComponent(visitorId),{cache:"no-store"});if(!r.ok)return;const d=await r.json();if((d.replies||[]).length){replyTrigger.hidden=false;replyTrigger.textContent="✉ Toolz replied ("+d.replies.length+")";}}catch{}};
checkReplies();setInterval(checkReplies,60000);

// Optional browser push notifications for replies. Requires an explicit visitor opt-in.
const VAPID_PUBLIC_KEY = "BF73EIAvlNOBpMXN2df9Vfw9hXTSuaKXutT33j4Us27LCTpzCxLxfGPGrCHhirzYHqkHJfpqzeP9ZVSY0xBrfCA";
const pushButton = document.createElement("button");
pushButton.type = "button";
pushButton.id = "tz-push-enable";
pushButton.textContent = "🔔 Enable reply notifications";
pushButton.style.cssText = "position:fixed;z-index:2147482999;right:16px;bottom:68px;border:1px solid #493653;border-radius:999px;padding:10px 14px;background:#17121f;color:#e9d8ff;font:700 11px Inter,system-ui,sans-serif;box-shadow:0 8px 28px #0008;cursor:pointer";
document.body.append(pushButton);
function pushApplicationKey(value) {
  const padding = "=".repeat((4 - value.length % 4) % 4);
  const raw = atob((value + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}
async function updatePushButton() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    pushButton.hidden = true; return;
  }
  if (Notification.permission === "denied") { pushButton.hidden = true; return; }
  try {
    const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    const subscription = await registration.pushManager.getSubscription();
    if (subscription) { pushButton.hidden = true; return; }
    pushButton.hidden = false;
  } catch {
    // A sandboxed embedded tool cannot register a service worker. Keep the existing reply inbox available.
    pushButton.hidden = true;
  }
}
pushButton.onclick = async () => {
  pushButton.disabled = true;
  const original = pushButton.textContent;
  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") throw new Error("Notifications were not enabled.");
    const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: pushApplicationKey(VAPID_PUBLIC_KEY)
    });
    const response = await fetch(API + "/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ visitorId, subscription: subscription.toJSON() })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Could not save notification settings.");
    pushButton.textContent = "✓ Notifications enabled";
    pushButton.hidden = true;
  } catch (error) {
    pushButton.textContent = error.message || "Could not enable notifications";
    pushButton.disabled = false;
    setTimeout(() => { pushButton.textContent = original; }, 3500);
  }
};
updatePushButton();

try{if(!ratingCooldownActive&&!sessionStorage.getItem(sessionKey))setTimeout(()=>{if(!document.hidden)open();},25000);}catch{}
})();