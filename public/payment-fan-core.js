// Geometry and motion are shared by the presentation and regression checks.
const PaymentFanCore=(()=>{
 const motion=Object.freeze({enter:360,exit:200,stagger:30,easing:'cubic-bezier(0.34, 1.56, 0.64, 1)',exitEasing:'ease-in',reduced:120});
 const actions=Object.freeze([{page:'installment',label:'Installment Transactions',icon:'calendar'},{page:'straight',label:'Straight Transactions',icon:'arrows'},{page:'payment',label:'Submit Payment',icon:'qr'},{page:'invoices',label:'My Invoices',icon:'document'},{page:'loanProfile',label:'Loan Profile',icon:'card'}]);
 function layout({width,height,anchorX,anchorY}){
  const compact=height<430,tiny=height<340,fanWidth=Math.min(460,width),icon=tiny?34:compact||width<320?44:54,labelHeight=tiny?22:compact?24:28,labelGap=compact?5:8;
  const x=Math.max(fanWidth/2,Math.min(width-fanWidth/2,anchorX)),y=Math.min(height-38,tiny?Math.max(214,anchorY):anchorY),radius=(fanWidth-92)/2;
  const base=tiny?94:compact?121:158,rise=Math.max(34,Math.min(tiny?100:152,y-base-icon/2-14));
  const logoWidth=Math.min(width<340?132:166,fanWidth-172),logoHeight=tiny?38:compact?44:56,logoY=tiny?-62:-78;
  const items=actions.map((action,i)=>{const angle=Math.PI-i*Math.PI/4;return {...action,x:tiny?(i===2?0:i<2?-radius:radius):Math.cos(angle)*radius,y:tiny?(i===0||i===4?-108:-192):-base-Math.sin(angle)*rise,labelWidth:i===2&&width<300?68:i===0||i===4?72:88,delay:i*motion.stagger}});
  return {anchorX:x,anchorY:y,icon,labelHeight,labelGap,compact,tiny,logoWidth,logoHeight,logoY,finderY:tiny?-124:logoY-icon-labelGap-26,sideX:Math.min(118,width/2-52),items};
 }
 return Object.freeze({actions,motion,layout});
})();
if(typeof window!=='undefined')window.PaymentFanCore=PaymentFanCore;
