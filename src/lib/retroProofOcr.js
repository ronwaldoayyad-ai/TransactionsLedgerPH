const months='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const monthName='(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
const datePattern='(?:\\d{4}-\\d{2}-\\d{2}|'+monthName+'\\s+\\d{1,2},?\\s+\\d{4}|\\d{1,2}\\s+'+monthName+'\\s+\\d{4}|\\d{1,2}/\\d{1,2}/\\d{4})';
const pad=value=>String(value).padStart(2,'0');

function dateISO(value){
 if(/^\d{4}-/.test(value))return value;
 const parts=value.replace(',', '').split(/[\s/]+/);
 const named=parts.findIndex(part=>/^[a-z]/i.test(part));
 let month,day;
 if(named>=0){month=months.indexOf(parts[named].slice(0,3).toLowerCase())+1;day=Number(parts[1-named]);}
 else{
  const [first,second]=parts.map(Number);
  if(first<=12&&second<=12&&first!==second)return '';
  [month,day]=first>12?[second,first]:[first,second];
 }
 return parts[2]+'-'+pad(month)+'-'+pad(day);
}

export function validReceiptTimestamp(value){
 if(!/^(?!0000)\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(value))return false;
 const date=new Date(value+'Z');
 return Number.isFinite(+date)&&date.toISOString().startsWith(value);
}

export function receiptTimestamp(text){
 const time='(\\d{1,2}):(\\d{2})(?::(\\d{2}))?(?:[ \\t]*([AP]M))?';
 const pattern=new RegExp('(?<day>'+datePattern+')[\\s,T·–-]*(?:at[ \\t]+)?(?<time>'+time+')\\b','gi');
 const candidates=new Set();
 for(const match of String(text).matchAll(pattern)){
  const clock=match.groups.time.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*([AP]M))?$/i);
  const [,hours,minutes,seconds,meridiem]=clock;
  const hour=Number(hours);
  if(meridiem&&(hour<1||hour>12))continue;
  const value=dateISO(match.groups.day)+'T'+pad(meridiem?hour%12+(meridiem.toUpperCase()==='PM'?12:0):hour)+':'+minutes+(seconds?':'+seconds:'');
  if(validReceiptTimestamp(value))candidates.add(value);
 }
 return candidates.size===1?[...candidates][0]:'';
}

let enginePromise;
function receiptEngine(){
 if(window.Tesseract)return Promise.resolve(window.Tesseract);
 enginePromise??=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='/assets/ocr/tesseract.min.js';
  script.onload=()=>resolve(window.Tesseract);
  script.onerror=()=>{enginePromise=null;script.remove();reject(Error('Receipt recognition could not load.'));};
  document.head.append(script);
 });
 return enginePromise;
}
async function recognize(canvas,signal){
 const engine=await receiptEngine();signal.throwIfAborted();
 const worker=await engine.createWorker('eng',1,{
  workerPath:location.origin+'/assets/ocr/worker.min.js',
  langPath:location.origin+'/assets/ocr',corePath:location.origin+'/assets/ocr',cacheMethod:'none'
 });
 const terminate=()=>worker.terminate().catch(()=>{});
 signal.addEventListener('abort',terminate,{once:true});
 const aborted=new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));
 try{
  signal.throwIfAborted();
  await Promise.race([worker.setParameters({tessedit_pageseg_mode:'11'}),aborted]);
  return (await Promise.race([worker.recognize(canvas),aborted])).data.text;
 }finally{signal.removeEventListener('abort',terminate);await terminate();}
}

export function receiptDetails(text){
 const amountPattern=/(?:amount\s*(?:paid|sent|transferred)|(?:transfer|payment)\s+amount)\s*[:-]?\s*(?:PHP|₱)?\s*([\d,]+\.\d{2})/gi;
 const referencePattern=/(?:reference|ref\.?)\s*(?:number|no\.?|#)?\s*[:#-]?\s*([A-Z0-9][A-Z0-9-]{4,79})/gi;
 const amounts=new Set([...text.matchAll(amountPattern)].map(match=>match[1].replaceAll(',','')));
 const references=new Set([...text.matchAll(referencePattern)].map(match=>match[1]).filter(ref=>/\d/.test(ref)));
 return {timestamp:receiptTimestamp(text),amount:amounts.size===1?[...amounts][0]:'',reference:references.size===1?[...references][0]:''};
}

export async function readReceiptDetails(file,signal){
 if(file.type==='application/pdf'){
  const pdfjs=await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc='/assets/ocr/pdf.worker.min.mjs';
  const task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false});
  try{
   const pdf=await task.promise;
   if(pdf.numPages>5)return receiptDetails('');
   let text='';
   for(let n=1;n<=pdf.numPages;n++){
    signal.throwIfAborted();
    const page=await pdf.getPage(n);
    const content=await page.getTextContent();
    text+=content.items.map(item=>item.str??'').join(' ')+'\n';
   }
   const value=receiptDetails(text);
   if(Object.values(value).every(Boolean)||pdf.numPages!==1)return value;
   signal.throwIfAborted();
   const page=await pdf.getPage(1),natural=page.getViewport({scale:1});
   const viewport=page.getViewport({scale:1600/Math.max(natural.width,natural.height)});
   const canvas=document.createElement('canvas');
   canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
   await page.render({canvas,viewport}).promise;
   const scanned=receiptDetails(await recognize(canvas,signal));
   return {timestamp:value.timestamp||scanned.timestamp,amount:value.amount||scanned.amount,reference:value.reference||scanned.reference};
  }finally{await task.destroy();}
 }
 const image=await createImageBitmap(file);
 try{
  signal.throwIfAborted();
  const scale=Math.min(1,1600/Math.max(image.width,image.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
  canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
  return receiptDetails(await recognize(canvas,signal));
 }finally{image.close();}
}

export async function readReceiptTimestamp(file,signal){
 return (await readReceiptDetails(file,signal)).timestamp;
}
