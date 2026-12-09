// Optional arrow navigation supplements native Tab and activation behavior.
// Recompute controls on every key press so hidden/disabled/dynamic actions are skipped.
export function installArrowNavigation(doc=document) {
  const selector='a[href],button,input,select,textarea,summary,[tabindex]';
  const next=new Set(['ArrowRight','ArrowDown']),previous=new Set(['ArrowLeft','ArrowUp']);
  doc.addEventListener('keydown',event=>{
    if(event.defaultPrevented||event.isComposing||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
    if(!next.has(event.key)&&!previous.has(event.key))return;
    const active=doc.activeElement;
    if(active?.isContentEditable||active?.tagName==='TEXTAREA')return;
    if(active?.tagName==='SELECT'&&['ArrowUp','ArrowDown'].includes(event.key))return;
    if(active?.tagName==='INPUT') {
      if(!['text','search','url','tel','password'].includes(active.type))return;
      if(['ArrowLeft','ArrowRight'].includes(event.key)) {
        // Preserve character navigation and text selections until the caret reaches an edge.
        if(active.selectionStart!==active.selectionEnd)return;
        const edge=event.key==='ArrowLeft'?0:active.value.length;
        if(active.selectionStart!==edge)return;
      }
    }
    const modal=active?.closest('dialog[open]')??[...doc.querySelectorAll('dialog[open]')].at(-1);
    const scope=modal??doc.body;
    const controls=[...scope.querySelectorAll(selector)].filter(node=>{
      if(node.disabled||node.tabIndex<0||node.matches('.skip')||node.closest('[hidden],[inert]'))return false;
      const style=doc.defaultView.getComputedStyle(node);
      return style.visibility!=='hidden'&&style.display!=='none'&&node.getClientRects().length>0;
    });
    if(!controls.length)return;
    const direction=next.has(event.key)?1:-1,index=controls.indexOf(active);
    const target=index<0?(direction>0?controls[0]:controls.at(-1)):controls[(index+direction+controls.length)%controls.length];
    event.preventDefault();target.focus();
  });
}
