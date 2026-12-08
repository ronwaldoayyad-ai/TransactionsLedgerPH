// Only incoming, unread lender messages for the signed-in borrower count.
function dashboardOrbitUnreadCount(messages,ownerId){return ownerId&&Array.isArray(messages)?messages.filter(message=>message&&message.borrowerId===ownerId&&message.fromAdmin===true&&!message.readAt).length:0;}
function dashboardOrbitBadgeText(count){return count>99?'99+':String(count);}
const dashboardOrbitIcons={
 finder:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
 assistant:'<path d="M8 4V2m8 2V2M5 6h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z"/><path d="M8 15c2 2 6 2 8 0"/><path d="M8 10h.01M16 10h.01"/>',
 lender:'<path d="M21 11a8 8 0 0 1-8 8H6l-4 3V11a8 8 0 0 1 8-8h3a8 8 0 0 1 8 8Z"/><path d="M7 10h10M7 14h6"/>'
};
function dashboardOrbitSvg(kind){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+dashboardOrbitIcons[kind]+'</svg>';}

function quickAccessTrigger(){
 return matchMedia('(min-width:1024px)').matches
  ? $('[data-desktop-page="payment"]') : $('#nav [data-page="payment"]');
}

function openBorrowerShortcut(destination){
 if(!borrowerShortcutsVisible())return;
 if(destination==='finder'){
  if(chatWidgetOpen)toggleChatWidget();
  setFinderCompact(false);return;
 }
 if(!finderCompact)setFinderCompact(true);
 stopPawProactive();pawMode=destination==='lender'?'lender':'assistant';
 // Reuse the full conversation here so composer IDs remain unique.
 if(page==='messages'||page==='faq'){pawMessagesMode=pawMode;if(page!=='messages')go('messages');else render();return;}
 chatWidgetOpen=true;render();setChatMascotState('thinking');
 if(pawMode==='lender'&&stagingData.messages.some(message=>message.fromAdmin&&!message.readAt))mobileCall('message-read').catch(error=>toast(error.message));
 requestAnimationFrame(()=>$(pawMode==='assistant'?'#pawQuestion':'#chatDraft')?.focus({preventScroll:true}));
}

positionChatWidget=()=>{
 const root=$('#chatWidgetMount .chat-widget');
 if(root&&chatWidgetOpen)positionChatPanel(root);
};
const renderBorrowerFinder=renderFinder;
renderFinder=()=>{
 renderBorrowerFinder();
 if(finderCompact)$('#accountFinder')?.remove();
};
const closeBorrowerFinder=setFinderCompact;
setFinderCompact=compact=>{
 const wasOpen=!finderCompact;
 closeBorrowerFinder(compact);
 if(compact&&wasOpen)quickAccessTrigger()?.focus({preventScroll:true});
};
const closeBorrowerChat=toggleChatWidget;
toggleChatWidget=()=>{
 closeBorrowerChat();
 if(!chatWidgetOpen)quickAccessTrigger()?.focus({preventScroll:true});
};
const goBeforeBorrowerShortcuts=go;
go=destination=>{
 if(destination!==page){chatWidgetOpen=false;finderCompact=true;}
 goBeforeBorrowerShortcuts(destination);
};
