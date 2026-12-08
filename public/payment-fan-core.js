// Shared Quick Access menu actions and transition durations.
const PaymentFanCore=(()=>{
 const motion=Object.freeze({enter:320,exit:240,reduced:100});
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
 return Object.freeze({actions,motion});
})();
if(typeof window!=='undefined')window.PaymentFanCore=PaymentFanCore;
