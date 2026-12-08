const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const context=vm.createContext({window:{}});
vm.runInContext(fs.readFileSync('public/payment-fan-core.js','utf8'),context);
const {actions,motion}=context.window.PaymentFanCore;

test('Quick Access retains all nine destinations',()=>{
 assert.deepEqual(Array.from(actions,action=>action.page),['recent-payments','lender','installment','straight','finder','payment','invoices','loanProfile','assistant']);
});

test('Quick Access slides in and out, with reduced motion and multiple dismissal gestures',()=>{
 const script=fs.readFileSync('public/v41224-payment-fan.js','utf8');
 const css=fs.readFileSync('public/v41224-payment-fan.css','utf8');
 assert.ok(motion.enter>motion.reduced&&motion.exit>motion.reduced);
 assert.match(script,/touchmove/);
 assert.match(script,/event.target===dialog/);
 assert.match(script,/dialog.addEventListener\('cancel'/);
 assert.doesNotMatch(script,/payment-fan-close/);
 assert.match(css,/translateY\(105%\)/);
 assert.match(css,/backdrop-filter:blur/);
 assert.match(css,/prefers-reduced-motion:reduce/);
});
