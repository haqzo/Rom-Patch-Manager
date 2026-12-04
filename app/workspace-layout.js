/* Compact workspace navigation; no patching logic and no new persisted data. */
export function initWorkspaceLayout({getLang}) {
 const body=document.body,button=document.getElementById('workspaceToggle'),shade=document.getElementById('workspaceShade');
 const compact=matchMedia('(max-width:900px), (max-height:540px) and (orientation:landscape)');
 const label=document.getElementById('workspaceLabel'),count=document.getElementById('workspaceCount');
 const strings={en:['ROM & changes','Close ROM workspace'],es:['ROM y cambios','Cerrar espacio de ROM'],zh:['ROM 与更改','关闭 ROM 工作区']};
 let open=false;
 const activeSide=()=>body.classList.contains('rpm-regional')?document.querySelector('.regional-side'):document.getElementById('romSidebar');
 const activeContent=()=>body.classList.contains('rpm-regional')?document.querySelector('.regional-content'):document.querySelector('.app>.content');
 function sync(){
  const regional=body.classList.contains('rpm-regional'),words=strings[getLang()]||strings.en;
  label.textContent=words[0];shade.setAttribute('aria-label',words[1]);
  const side=activeSide();if(side&&!side.id)side.id='regionalSidebar';
  if(side)button.setAttribute('aria-controls',side.id);
  const expanded=compact.matches&&open;
  body.classList.toggle('rpm-workspace-open',expanded);
  button.setAttribute('aria-expanded',String(expanded));shade.hidden=!expanded;
  const n=regional?0:document.querySelectorAll('#changeList .chg').length;
  count.textContent=String(n);count.hidden=!n;
  for(const node of document.querySelectorAll('.app>.content,.regional-content'))node.inert=expanded&&node===activeContent();
 }
 function setOpen(next,{focus=true}={}){
  open=compact.matches&&next;sync();
  if(focus){if(open){const node=activeSide();node?.querySelector('button:not(:disabled),[tabindex="0"],input:not([type=hidden])')?.focus({preventScroll:true});}else if(compact.matches)button.focus({preventScroll:true});}
 }
 button.addEventListener('click',()=>setOpen(!open));
 shade.addEventListener('click',()=>setOpen(false));
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&open&&!document.querySelector('.modal:not([hidden]),dialog[open]')){e.preventDefault();setOpen(false);}});
 compact.addEventListener('change',()=>{open=false;sync();});
 document.getElementById('lang').addEventListener('change',sync);
 new MutationObserver(sync).observe(document.getElementById('changeList'),{childList:true});
 // Regional render replaces its sidebar. Reapply drawer state to the new DOM.
 const regional=document.getElementById('regionalPane');
 if(regional)new MutationObserver(sync).observe(regional,{childList:true,attributes:true,attributeFilter:['hidden']});
 // Keep a selected category visible in the compact horizontally scrolling strip.
 function reveal(nav){
  if(!compact.matches||!nav)return;
  const active=nav.querySelector('[aria-current="page"]');if(!active)return;
  const a=active.getBoundingClientRect(),n=nav.getBoundingClientRect();
  if(a.left<n.left)nav.scrollLeft+=a.left-n.left-8;
  else if(a.right>n.right)nav.scrollLeft+=a.right-n.right+8;
 }
 const tabs=document.getElementById('tabs');
 new MutationObserver(()=>reveal(tabs)).observe(tabs,{childList:true});
 if(regional)new MutationObserver(()=>reveal(regional.querySelector('.category-nav'))).observe(regional,{childList:true});
 sync();
 return {open:()=>setOpen(true,{focus:false}),close:()=>setOpen(false,{focus:false}),compact:()=>compact.matches};
}
