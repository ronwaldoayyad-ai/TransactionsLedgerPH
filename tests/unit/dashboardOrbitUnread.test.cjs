const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('public/v41224-dashboard-orbit.js','utf8');
function helpers(){const context={};vm.createContext(context);vm.runInContext(source.slice(0,source.indexOf('const dashboardOrbitIcons')),context);return context;}

test('orb counts only unread incoming lender messages for its current borrower',()=>{
 const {dashboardOrbitUnreadCount:count}=helpers();
 const messages=[{borrowerId:'a',fromAdmin:true,readAt:null},{borrowerId:'a',fromAdmin:true},{borrowerId:'a',fromAdmin:true,readAt:'2026-10-19'},{borrowerId:'a',fromAdmin:false},{borrowerId:'b',fromAdmin:true},{sender:'assistant'},null];
 assert.equal(count(messages,'a'),2);assert.equal(count(messages,'b'),1);
 assert.equal(count(messages,null),0);assert.equal(count(null,'a'),0);assert.equal(count([], 'a'),0);
 messages[0].readAt='2026-10-19';messages[1].readAt='2026-10-19';assert.equal(count(messages,'a'),0);
});

test('badge caps its visible width while retaining the full accessible count',()=>{
 const {dashboardOrbitBadgeText:label}=helpers();assert.equal(label(1),'1');assert.equal(label(99),'99');assert.equal(label(100),'99+');
});

test('Quick Access badge sync is borrower-scoped, clears unread state and does not mark reads',()=>{
 const fan=fs.readFileSync('public/v41224-payment-fan.js','utf8');
 const badge={hidden:true,textContent:'',closest:()=>button},button={setAttribute(key,value){this[key]=value}};
 const c={...helpers(),badge,stagingData:{user:{id:'a'},messages:[{borrowerId:'a',fromAdmin:true,readAt:null},{borrowerId:'b',fromAdmin:true,readAt:null}]}};
 vm.createContext(c);
 const start=fan.indexOf('  if(badge){',fan.indexOf(' function sync(){')),end=fan.indexOf('\n  }',start)+4;
 assert.ok(start>=0&&end>start);
 const sync=()=>vm.runInContext(fan.slice(start,end),c);
 sync();assert.equal(badge.hidden,false);assert.equal(badge.textContent,'1');assert.match(button['aria-label'],/1 unread/);assert.equal(c.stagingData.messages[0].readAt,null);
 c.stagingData.messages[0].readAt='2026-10-19';sync();assert.equal(badge.hidden,true);assert.equal(badge.textContent,'');
 c.stagingData=null;sync();assert.equal(badge.hidden,true);assert.equal(button['aria-label'],'Message Lender');
});
test('sheet refreshes from borrower render events and opening does not mark messages read',()=>{
 const fan=fs.readFileSync('public/v41224-payment-fan.js','utf8');
 assert.match(fan,/loanledger-screen-rendered',sync/);
 assert.doesNotMatch(fan.slice(fan.indexOf(' function open(){'),fan.indexOf(' function sync(){')),/message-read/);
 assert.match(fan,/quick-access-unread" hidden aria-hidden="true"/);
 const css=fs.readFileSync('public/v41224-payment-fan.css','utf8');assert.match(css,/quick-access-unread/);
});
