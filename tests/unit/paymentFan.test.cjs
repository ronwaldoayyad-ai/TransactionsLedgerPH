const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');const c=vm.createContext({window:{}});vm.runInContext(fs.readFileSync('public/payment-fan-core.js','utf8'),c);const core=c.window.PaymentFanCore;
const intersects=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
test('all nine destinations occupy equal angles around Close',()=>{
 const pages=Array.from(core.actions,a=>a.page);
 assert.deepEqual(pages,['recent-payments','lender','installment','straight','finder','payment','invoices','loanProfile','assistant']);
 for(const width of [280,320,360,390,430,768,1280])for(const height of [280,320,360,480,844]){
  const g=core.layout({width,height});
  assert.equal(g.anchorX,width/2);
  assert.equal(g.anchorY,height/2);
  const radius=Math.hypot(g.items[0].x,g.items[0].y);
  const boxes=[];
  for(const [index,item] of g.items.entries()){
   const next=g.items[(index+1)%g.items.length];
   assert.ok(Math.abs(Math.hypot(item.x,item.y)-radius)<.001);
   assert.ok(Math.abs(Math.hypot(item.x-next.x,item.y-next.y)-2*radius*Math.sin(Math.PI/9))<.001);
   const x=g.anchorX+item.x,y=g.anchorY+item.y;
   const labelHeight=g.tiny?22:g.compact?24:28;
   const icon={left:x-g.icon/2,right:x+g.icon/2,top:y-g.icon/2,bottom:y+g.icon/2};
   const label={left:x-g.labelWidth/2,right:x+g.labelWidth/2,top:icon.bottom+g.labelGap,bottom:icon.bottom+g.labelGap+labelHeight};
   for(const box of [icon,label]){
    assert.ok(box.left>=0&&box.right<=width&&box.top>=0&&box.bottom<=height);
    assert.ok(!boxes.some(other=>intersects(box,other)),width+'x'+height+' '+item.page);
   }
   boxes.push(icon,label);
  }
 }
});
test('motion retains the existing spring, duration, stagger and quick exit',()=>{
 assert.equal(core.motion.enter,360);
 assert.equal(core.motion.exit,200);
 assert.equal(core.motion.stagger,30);
 assert.equal(core.motion.easing,'cubic-bezier(0.34, 1.56, 0.64, 1)');
});
test('fan is integrated after the existing navigation, with an explicit dismiss control and reduced-motion CSS',()=>{const html=fs.readFileSync('public/borrower-v4.12.24.html','utf8'),script=fs.readFileSync('public/v41224-payment-fan.js','utf8'),css=fs.readFileSync('public/v41224-payment-fan.css','utf8');assert.ok(html.indexOf('/v41224-payment-fan.js')>html.indexOf('/v41224-navigation-polish.js'));assert.match(script,/dialog\.addEventListener\('cancel',event=>event\.preventDefault\(\)\)/);assert.match(script,/aria-label="Close Quick Access"/);assert.match(script,/\(min-width:1024px\)/);assert.doesNotMatch(script,/\bfetch\s*\(|mobileCall\s*\(|history\.pushState/);assert.match(css,/rgba\(10,15,30,\.7\)/);assert.match(css,/backdrop-filter:blur\(16px\)/);assert.match(css,/prefers-reduced-motion:reduce/);});
