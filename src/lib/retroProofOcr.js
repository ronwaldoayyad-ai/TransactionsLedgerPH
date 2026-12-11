const months='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const monthName='(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
const datePattern='(?:\\d{4}[-/]\\d{1,2}[-/]\\d{1,2}|'+monthName+'[ .-]+\\d{1,2},?[ .-]+\\d{4}|\\d{1,2}[ .-]+'+monthName+'[ .-]+\\d{4}|\\d{1,2}[/-]\\d{1,2}[/-]\\d{4})';
const timePattern='\\d{1,2}\\s*:\\s*\\d{2}(?:\\s*:\\s*\\d{2})?(?:[ \\t]*[AP]\\.?[ \\t]*M\\.?)?';
const dateTimeSeparator='[\\s,T;·•∙⋅–|/-]*(?:(?:at|on|time|date)[ \\t]*:?[ \\t]*)?';
const pad=value=>String(value).padStart(2,'0');

function dateISO(value,knownDate){
 if(/^\d{4}[-/]/.test(value)){const [year,month,day]=value.split(/[-/]/);return year+'-'+pad(month)+'-'+pad(day);}
 const parts=value.replace(',', '').split(/[\s./-]+/);
 const named=parts.findIndex(part=>/^[a-z]/i.test(part));
 let month,day;
 if(named>=0){month=months.indexOf(parts[named].slice(0,3).toLowerCase())+1;day=Number(parts[1-named]);}
 else{
  const [first,second]=parts.map(Number);
  if(first<=12&&second<=12&&first!==second){
   const choices=[parts[2]+'-'+pad(first)+'-'+pad(second),parts[2]+'-'+pad(second)+'-'+pad(first)];
   return choices.includes(knownDate)?knownDate:'';
  }
  [month,day]=first>12?[second,first]:[first,second];
 }
 return parts[2]+'-'+pad(month)+'-'+pad(day);
}

export function validReceiptTimestamp(value){
 if(!/^(?!0000)\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(value))return false;
 const date=new Date(value+'Z');
 return Number.isFinite(+date)&&date.toISOString().startsWith(value);
}

function receiptClock(value){
 const clock=value.replace(/[.\s]/g,'').match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?([AP]M)?$/i);
 if(!clock)return '';
 const [,hours,minutes,seconds,meridiem]=clock,hour=Number(hours);
 if(meridiem&&(hour<1||hour>12))return '';
 const result=pad(meridiem?hour%12+(meridiem.toUpperCase()==='PM'?12:0):hour)+':'+minutes+(seconds?':'+seconds:'');
 return validReceiptTimestamp('2000-01-01T'+result)?result:'';
}

export function receiptTimestamp(text,knownDate=''){
 const patterns=[
  new RegExp('(?<day>'+datePattern+')'+dateTimeSeparator+'(?<time>'+timePattern+')(?![\\w:])','gi'),
  new RegExp('(?<time>'+timePattern+')'+dateTimeSeparator+'(?<day>'+datePattern+')(?!\\d)','gi'),
 ];
 const candidates=new Set(),labelled=new Set();
 const body=String(text).normalize('NFKC');
 for(const pattern of patterns)for(const match of body.matchAll(pattern)){
  const date=dateISO(match.groups.day,knownDate),time=receiptClock(match.groups.time);
  const value=date+'T'+time;
  if(!validReceiptTimestamp(value))continue;
  candidates.add(value);
  const label=body.slice(Math.max(0,match.index-34),match.index);
  if(/(?:transaction|transfer|payment|sent|completed)\s*(?:date\s*(?:and|&)\s*)?(?:date|time|on|timestamp)?[\s:#-]*$/i.test(label))labelled.add(value);
 }
 if(labelled.size===1)return [...labelled][0];
 if(candidates.size===1)return [...candidates][0];
 const matching=[...candidates].filter(value=>value.startsWith(knownDate+'T'));
 return knownDate&&matching.length===1?matching[0]:'';
}

export function receiptTimeOnly(text){
 const pattern=new RegExp('(?:transaction|transfer|payment|sent|completed)\\s*(?:time|at)\\s*[:–-]?\\s*(?<time>'+timePattern+')(?![\\w:])','gi');
 const clocks=new Set([...String(text).matchAll(pattern)].map(match=>receiptClock(match.groups.time)).filter(Boolean));
 return clocks.size===1?[...clocks][0]:'';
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
async function recognize(canvas,signal,pageSegmentation='11'){
 const engine=await receiptEngine();signal.throwIfAborted();
 const worker=await engine.createWorker('eng',1,{
  workerPath:location.origin+'/assets/ocr/worker.min.js',
  langPath:location.origin+'/assets/ocr',corePath:location.origin+'/assets/ocr'
 });
 const terminate=()=>worker.terminate().catch(()=>{});
 signal.addEventListener('abort',terminate,{once:true});
 const aborted=new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));
 try{
  signal.throwIfAborted();
  await Promise.race([worker.setParameters({tessedit_pageseg_mode:pageSegmentation}),aborted]);
  return (await Promise.race([worker.recognize(canvas),aborted])).data.text;
 }finally{signal.removeEventListener('abort',terminate);await terminate();}
}

export function receiptDetails(text,knownDate=''){
 text=String(text).normalize('NFKC');
 const amountPattern=/(?:amount\s*(?:paid|sent|transferred)|(?:transfer|payment)\s+amount|total\s*(?:amount\s*)?(?:paid|sent|transferred))\s*[:-]?\s*(?:PHP|₱)?\s*([\d,]+\.\d{2})/gi;
 const referencePattern=/(?:confirmation|reference|ref\.?|transaction)\s*(?:number|no\.?|id|#)?\s*[:#-]?\s*([A-Z0-9][A-Z0-9-]{4,79})/gi;
 const amounts=new Set([...text.matchAll(amountPattern)].map(match=>match[1].replaceAll(',','')));
 const references=new Set([...text.matchAll(referencePattern)].map(match=>match[1]).filter(ref=>/\d/.test(ref)));
 const timestamp=receiptTimestamp(text,knownDate),time=receiptTimeOnly(text);
 const transfer=/\b(?:funds transfer|bank transfer|money sent|send money|payment (?:successful|complete|received|confirmation)|transfer (?:completed|successful)|transaction (?:completed|successful)|amount (?:paid|sent|transferred)|proof of payment)\b/i.test(text);
 const failed=/\b(?:transaction|transfer|payment)\s*(?:status\s*[:–-]?\s*)?(?:failed|declined|cancelled|canceled|unsuccessful|pending|scheduled)\b|\bstatus\s*[:–-]?\s*(?:failed|declined|cancelled|canceled|pending|scheduled)\b/i.test(text);
 const unrelated=/\b(?:tax invoice|statement of account|billing statement|quotation|payment request|bank statement)\b/i.test(text);
 const classification=failed||(!transfer&&unrelated)?'invalid':transfer&&(timestamp||time||amounts.size||references.size)?'receipt':'inconclusive';
 return {timestamp,time,amount:amounts.size===1?[...amounts][0]:'',reference:references.size===1?[...references][0]:'',classification};
}

export async function readReceiptDetails(file,signal,{knownDate='',timestampOnly=false}={}){
 const parse=text=>receiptDetails(text,knownDate);
 if(file.type==='application/pdf'){
  const pdfjs=await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc='/assets/ocr/pdf.worker.min.mjs';
  const task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false});
  const abort=()=>task.destroy().catch(()=>{});
  signal.addEventListener('abort',abort,{once:true});
  try{
   const pdf=await task.promise,textLayers=[];
   const pages=Math.min(pdf.numPages,5);
   for(let n=1;n<=pages;n++){
    signal.throwIfAborted();
    const page=await pdf.getPage(n);
    const content=await page.getTextContent();
    textLayers.push(content.items.map(item=>(item.str??'')+(item.hasEOL?'\n':' ')).join(''));
   }
   const text=textLayers.join('\n'),value=parse(text);
   if(timestampOnly?(value.timestamp||value.time):(value.timestamp&&value.amount&&value.reference&&value.classification==='receipt'))return value;
   if(value.classification==='invalid')return value;
   let scanned='';
   // Review the first pages when the PDF is an image or the text layer lacks receipt data.
   for(let n=1;n<=Math.min(pages,2);n++){
    signal.throwIfAborted();
    const page=await pdf.getPage(n),natural=page.getViewport({scale:1});
    const viewport=page.getViewport({scale:1800/Math.max(natural.width,natural.height)});
    const canvas=document.createElement('canvas');
    canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
    await page.render({canvas,viewport}).promise;
    scanned+='\n'+await recognize(canvas,signal);
    const result=parse(text+scanned);
    if(timestampOnly?(result.timestamp||result.time):(result.classification!=='inconclusive'&&result.timestamp&&result.amount&&result.reference))return result;
   }
   return parse(text+scanned);
  }finally{signal.removeEventListener('abort',abort);await task.destroy();}
 }
 const image=await createImageBitmap(file);
 try{
  signal.throwIfAborted();
  const scale=Math.min(1,2000/Math.max(image.width,image.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
  canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
  const result=parse(await recognize(canvas,signal));
  if(result.timestamp||result.time||result.classification==='invalid')return result;
  // Bank screenshots often place small receipt text in the upper half.
  const header=document.createElement('canvas');
  const cropHeight=Math.ceil(image.height*.48);
  header.width=Math.max(canvas.width,Math.min(1600,image.width*3));
  header.height=Math.max(1,Math.round(cropHeight*header.width/image.width));
  header.getContext('2d').drawImage(image,0,0,image.width,cropHeight,0,0,header.width,header.height);
  const retry=parse(await recognize(header,signal,'6'));
  if(retry.classification==='invalid'||(!retry.timestamp&&!retry.time))return result;
  return {...result,timestamp:retry.timestamp,time:retry.time};
 }finally{image.close();}
}

export async function readReceiptTimestamp(file,signal){
 return (await readReceiptDetails(file,signal)).timestamp;
}
