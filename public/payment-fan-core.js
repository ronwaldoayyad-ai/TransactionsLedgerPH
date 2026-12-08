// Geometry and motion are shared by the presentation and regression checks.
const PaymentFanCore=(()=>{
 const motion=Object.freeze({enter:360,exit:200,stagger:30,easing:'cubic-bezier(0.34, 1.56, 0.64, 1)',exitEasing:'ease-in',reduced:120});
 // Clockwise from Recent Payments at six o'clock.
 const actions=Object.freeze([
  {page:'recent-payments',label:'Recent Payments',icon:'history'},
  {page:'lender',label:'Message Lender',icon:'lender'},
  {page:'installment',label:'Installment Transactions',icon:'calendar'},
  {page:'straight',label:'Straight Transactions',icon:'arrows'},
  {page:'finder',label:'Finder',icon:'finder'},
  {page:'payment',label:'Submit Payment',icon:'qr'},
  {page:'invoices',label:'My Invoices',icon:'document'},
  {page:'loanProfile',label:'Loan Profile',icon:'card'},
  {page:'assistant',label:'Pawcheebels',icon:'assistant'}
 ]);
 function layout({width,height}){
  const span=Math.min(width,height);
  const tiny=span<320,compact=span<370;
  const labelWidth=tiny?58:compact?66:80;
  const radius=Math.min(202,(width-labelWidth)/2-4,height/2-(tiny?43:compact?54:64));
  const icon=Math.min(54,Math.floor(radius*.32));
  const items=actions.map((action,index)=>{
   const angle=Math.PI/2+index*2*Math.PI/actions.length;
   return {...action,x:radius*Math.cos(angle),y:radius*Math.sin(angle)};
  });
  return {anchorX:width/2,anchorY:height/2,icon,labelWidth,labelGap:compact?3:5,compact,tiny,items};
 }
 return Object.freeze({actions,motion,layout});
})();
if(typeof window!=='undefined')window.PaymentFanCore=PaymentFanCore;
