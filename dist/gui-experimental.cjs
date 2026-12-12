Object.defineProperties(exports,{__esModule:{value:!0},[Symbol.toStringTag]:{value:`Module`}});let e=require("solid-js/web"),t=require("@opencode/plugin/gui"),n=require("solid-js");var r=(0,e.template)(`<div class=session-toc-empty>正在加载历史…`),i=(0,e.template)(`<div class=session-toc><div class=session-toc-head><div class=session-toc-tools><input class=session-toc-search type=search placeholder=搜索目录… aria-label=搜索目录></div><div class=session-toc-count></div></div><div class=session-toc-list>`),a=(0,e.template)(`<div class=session-toc-empty>目录加载失败：`),o=(0,e.template)(`<div class=session-toc-empty>没有匹配的提问`),s=(0,e.template)(`<button type=button class=session-toc-row><span class=session-toc-num>#</span><span class=session-toc-main><span class=session-toc-text></span><span class=session-toc-meta>`),c=`outline`,l=`session-toc:outline`,u=`
.session-toc {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  color: var(--text-base);
  font-family: var(--font-family-sans);
  font-size: var(--font-size-small);
}
.session-toc-head {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 10px 8px;
  border-bottom: 1px solid var(--border-weaker-base);
  flex: none;
}
.session-toc-tools {
  display: flex;
  align-items: center;
  gap: 6px;
}
.session-toc-search {
  flex: 1;
  min-width: 0;
  height: 28px;
  padding: 0 9px;
  border: 1px solid var(--border-weak-base);
  border-radius: var(--radius-md);
  background: var(--background-weak);
  color: var(--text-strong);
  font: inherit;
  outline: none;
}
.session-toc-search:focus {
  border-color: var(--border-selected);
  box-shadow: 0 0 0 2px var(--border-weak-selected);
}
.session-toc-count {
  color: var(--text-weak);
  font-size: 11px;
  padding: 0 2px;
  white-space: nowrap;
}
.session-toc-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 6px;
}
.session-toc-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  width: 100%;
  padding: 7px 8px;
  margin: 0 0 2px;
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
  font: inherit;
}
.session-toc-row:hover {
  background: var(--background-weak);
  border-color: var(--border-weaker-base);
}
.session-toc-row:focus-visible {
  outline: none;
  border-color: var(--border-selected);
  box-shadow: 0 0 0 2px var(--border-weak-selected);
}
.session-toc-num {
  flex: none;
  min-width: 24px;
  color: var(--text-base);
  font-weight: var(--font-weight-medium);
  font-variant-numeric: tabular-nums;
  font-size: 11px;
  padding-top: 2px;
}
.session-toc-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}
.session-toc-text {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  color: var(--text-strong);
  line-height: 1.35;
  word-break: break-word;
}
.session-toc-meta {
  color: var(--text-weak);
  font-size: 11px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.session-toc-empty {
  color: var(--text-weak);
  padding: 18px 12px;
  text-align: center;
  line-height: 1.6;
}
.session-toc-mark {
  background: color-mix(in srgb, var(--icon-interactive-base) 22%, transparent);
  color: var(--text-strong);
  border-radius: 2px;
}
.session-toc-flash {
  animation: session-toc-flash 1.1s ease-out;
}
@keyframes session-toc-flash {
  0% { box-shadow: 0 0 0 2px var(--border-selected), 0 0 0 8px var(--border-weak-selected); }
  100% { box-shadow: 0 0 0 0 transparent, 0 0 0 0 transparent; }
}
`;function d(e){return typeof e==`string`?e.replace(/\s+/g,` `).trim():``}function f(e){return d(e?.metadata?.displayText)||d(e?.text)||`(无文字内容)`}function p(e){let t=d(e);return t.length>90?t.slice(0,90)+`…`:t}function m(e){let t=new Date(e),n=new Date;if(t.getFullYear()===n.getFullYear()&&t.getMonth()===n.getMonth()&&t.getDate()===n.getDate())return new Intl.DateTimeFormat(void 0,{hour:`2-digit`,minute:`2-digit`}).format(t);let r=t.getFullYear()===n.getFullYear();return new Intl.DateTimeFormat(void 0,{...r?{}:{year:`numeric`},month:`2-digit`,day:`2-digit`,hour:`2-digit`,minute:`2-digit`}).format(t)}function h(t){let c=t.ctx,l=()=>c.servers.get(t.session.server.id),u=()=>l()?.data,h=()=>l()?.client,[g,_]=(0,n.createSignal)([]),[v,y]=(0,n.createSignal)(!1),[b,x]=(0,n.createSignal)(),[S,C]=(0,n.createSignal)(``),[w,T]=(0,n.createSignal)(!1),[E,D]=(0,n.createSignal)(),O,k=0,A=()=>u()?.session.message.list(t.session.id)??[],j=(0,n.createMemo)(()=>A().filter(e=>e?.type===`user`).map(e=>({id:e.id,text:f(e),created:e.time?.created??0})));async function M(e){O?.abort();let t=new AbortController;O=t;let n=++k,r=h();if(r){y(!0),x(void 0);try{let i=[],a;do{let n=await r.message.list({sessionID:e,type:`user`,limit:200,cursor:a},{signal:t.signal});for(let e of n.data)e?.type===`user`&&i.push({id:e.id,text:f(e),created:e.time?.created??0});a=n.cursor?.next??void 0}while(a);if(n!==k||t.signal.aborted)return;_(i),D((u()?.session.get(e))?.revert?.messageID)}catch(e){if(n!==k||t.signal.aborted)return;x(e instanceof Error?e.message:String(e))}finally{n===k&&y(!1)}}}let N=``;(0,n.createEffect)(()=>{let e=t.session.id;l()?.client&&(e!==N&&(N=e,_([]),C(``),D(void 0)),M(e))}),(0,n.createEffect)(()=>{let e=u();if(!e)return;let r=t.session.id,i=(e,t)=>{e===r&&(D(t),M(r))},a=[e.on(`session.revert.staged`,e=>i(e.data.sessionID,e.data.revert?.messageID)),e.on(`session.revert.cleared`,e=>i(e.data.sessionID,void 0)),e.on(`session.revert.committed`,e=>i(e.data.sessionID,void 0))];(0,n.onCleanup)(()=>a.forEach(e=>e()))}),(0,n.onCleanup)(()=>O?.abort());let P=(0,n.createMemo)(()=>{let e=new Map;for(let t of g())e.set(t.id,t);for(let t of j())e.set(t.id,t);let n=E()??(u()?.session.get(t.session.id))?.revert?.messageID,r=new Set(u()?.session.input.list(t.session.id)??[]),i=[...e.values()].filter(e=>e.text.trim()&&!r.has(e.id)&&(!n||e.id<n));return i.sort((e,t)=>e.created-t.created),i}),F=(0,n.createMemo)(()=>P().map((e,t)=>({...e,number:t+1}))),I=(0,n.createMemo)(()=>{let e=S().trim().toLowerCase(),t=e?F().filter(t=>t.text.toLowerCase().includes(e)):F();return w()?[...t].reverse():t}),L=e=>{let t=A(),n=t.findIndex(t=>t?.id===e);if(n<0)return``;for(let e=n+1;e<t.length;e++){let n=t[e];if(n?.type===`user`)break;if(n?.type===`assistant`&&d(n.text))return p(n.text)}return``};function R(e){e.classList.remove(`session-toc-flash`),e.offsetWidth,e.classList.add(`session-toc-flash`),setTimeout(()=>e.classList.remove(`session-toc-flash`),1200)}let z=e=>new Promise(t=>window.setTimeout(t,e));function B(){let e=document.querySelector(`.scroll-view__viewport`);if(e)return e;let t=document.querySelector(`[data-message-id]`)?.parentElement??null;for(;t;){let e=getComputedStyle(t);if(/(auto|scroll)/.test(e.overflowY)&&t.scrollHeight>t.clientHeight+4)return t;t=t.parentElement}}function V(){let e=B();if(!e)return-1;let t=e.getBoundingClientRect(),n=t.top+Math.min(120,t.height*.25),r=[...e.querySelectorAll(`[data-message-id]`)].map(e=>({element:e,rect:e.getBoundingClientRect()})),i=(r.find(({rect:e})=>e.top<=n&&e.bottom>=t.top)??r.find(({rect:e})=>e.bottom>t.top&&e.top<t.bottom))?.element.dataset.messageId;if(!i)return-1;let a=A(),o=a.findIndex(e=>e?.id===i),s=i;if(o>=0){for(let e=o;e>=0;e--)if(a[e]?.type===`user`){s=a[e].id;break}}return P().findIndex(e=>e.id===s)}function H(e){let t=document.getElementById(`message-${e}`);if(!t)return!1;let n=B();if(!n)return!0;let r=t.getBoundingClientRect(),i=n.getBoundingClientRect();return r.bottom>i.top+8&&r.top<i.bottom-8}async function U(e){let n=u();if(!n)return!1;let r=t.session.id,i=0;for(;!n.session.message.get(r,e)&&n.session.message.more(r)&&i++<500;)await n.session.message.loadMore(r);return!!n.session.message.get(r,e)}function W(e){let t=document.getElementById(`message-${e}`);return t?(t.scrollIntoView({block:`center`,behavior:`smooth`}),R(t),!0):!1}async function G(e){let t=P(),n=t.findIndex(t=>t.id===e);if(n<0){W(e)||c.toast.show({title:`目录`,description:`没有定位到这条消息，可以试试 Ctrl+Alt+G`});return}let r,i=window.setTimeout(()=>{r=c.toast.show({title:`目录`,description:`正在加载历史…`,variant:`loading`,persistent:!0})},300),a=await U(e);if(window.clearTimeout(i),r?.dismiss(),!a){W(e)||c.toast.show({title:`目录`,description:`没有定位到这条消息，可以试试 Ctrl+Alt+G`});return}await z(0);let o=V();if(o<0&&(o=t.length-1),o===n){W(e);return}let s=n>o?`message.next`:`message.previous`,l=Math.abs(n-o);for(let e=0;e<l&&c.commands.run(s);e++);if(await z(80),H(e)){let t=document.getElementById(`message-${e}`);t&&R(t)}else{for(let t=0;t<300;t++){if(H(e)){let t=document.getElementById(`message-${e}`);t&&R(t);return}let t=V();if(t<0)break;if(t===n){if(W(e))return;break}let r=n>t?`message.next`:`message.previous`;if(!c.commands.run(r))break;await z(80)}W(e)||c.toast.show({title:`目录`,description:`没有定位到这条消息，可以试试 Ctrl+Alt+G`})}}return(()=>{var l=i(),u=l.firstChild,d=u.firstChild,f=d.firstChild,p=d.nextSibling,h=u.nextSibling;return f.$$input=e=>C(e.currentTarget.value),(0,e.insert)(d,(0,e.createComponent)(c.ui.IconButton,{get icon(){return w()?`arrow-down-to-line`:`arrow-up`},get label(){return w()?`当前倒序（新→旧），点击切换正序`:`当前正序（旧→新），点击切换倒序`},size:`small`,variant:`ghost-muted`,onClick:()=>T(e=>!e)}),null),(0,e.insert)(d,(0,e.createComponent)(c.ui.IconButton,{icon:`refresh`,label:`刷新目录`,size:`small`,variant:`ghost-muted`,get busy(){return v()},onClick:()=>void M(t.session.id)}),null),(0,e.insert)(p,(()=>{var t=(0,e.memo)(()=>!(!v()||P().length));return()=>t()?`正在加载历史…`:(0,e.memo)(()=>!!S().trim())()?`匹配 ${I().length} / ${P().length} 条提问`:`共 ${P().length} 条提问`})()),(0,e.insert)(h,(0,e.createComponent)(n.Show,{get when(){return!v()||P().length},get children(){return(0,e.createComponent)(n.Show,{get when(){return!b()},get fallback(){return(()=>{var t=a();return t.firstChild,(0,e.insert)(t,b,null),t})()},get children(){return(0,e.createComponent)(n.Show,{get when(){return I().length},get fallback(){return o()},get children(){return I().map(t=>(()=>{var n=s(),r=n.firstChild;r.firstChild;var i=r.nextSibling.firstChild,a=i.nextSibling;return n.$$click=()=>void G(t.id),(0,e.insert)(r,()=>t.number,null),(0,e.insert)(i,()=>t.text),(0,e.insert)(a,()=>m(t.created),null),(0,e.insert)(a,(()=>{var n=(0,e.memo)(()=>!!L(t.id));return()=>n()?` · ${L(t.id)}`:``})(),null),(0,e.effect)(()=>(0,e.setAttribute)(n,`title`,t.text)),n})())}})}})}}),null),(0,e.insert)(h,(0,e.createComponent)(n.Show,{get when(){return(0,e.memo)(()=>!!v())()&&!P().length},get children(){return r()}}),null),(0,e.effect)(()=>f.value=S()),l})()}var g={id:c,get title(){return`目录`},closable:`compact`},_=t.Plugin.define({setup(n){n.add(t.Style,u),n.add(t.Panel,{id:c,region:`side`,width:340,mobile:{get title(){return`目录`},order:24,kind:`menu`,icon:`bullet-list`},list:e=>e.open.includes(c)?[g]:[],render:t=>(0,e.createComponent)(h,(0,e.mergeProps)({ctx:n},t))}),n.add(t.MenuItem,()=>({menu:`session.panel`,id:c,title:`目录`,order:24,icon:`bullet-list`,keybind:`${n.id}.toggle`,run:()=>{let e=n.sessions.current();e&&n.layout.open(l,e)}})),n.add(t.Command,()=>({id:`toggle`,title:`目录`,description:`在侧边栏显示本会话的提问目录（TOC）`,keywords:`toc outline index timeline 目录 索引 大纲`,group:`目录`,section:`navigation`,bind:`mod+alt+i`,slash:{name:`toc`},suggested:!0,run:()=>{let e=n.sessions.current();e?n.layout.toggle(l,e):n.toast.show({title:`目录`,description:`请先打开一个会话`})}})),n.add(t.Slot,{at:`session.header`,order:24,render:t=>(0,e.createComponent)(n.ui.IconButton,{icon:`bullet-list`,label:`目录`,size:`small`,variant:`ghost-muted`,onClick:()=>n.layout.open(l,t.session)})})}});(0,e.delegateEvents)([`input`,`click`]),exports.default=_;