import { bottles, type Kind } from './catalogue'

export interface Reading {name:string; details:string; kind:Kind; style:string; evidence:string; method:string}
interface Line {text:string; confidence:number; height:number}
const matches: Array<[string,RegExp[]]> = [
  ['hakkaisan',[/hakkaisan|八海山/i,/honjozo|本醸造/i,/tokubetsu|特別/i]],
  ['dassai',[/dassai|獺祭/i,/\b45\b|四割五分/]],
  ['tengumai',[/tengumai|天狗舞/i,/yamahai|山廃/i,/junmai|純米/i]],
  ['cloudy',[/cloudy\s*bay/i,/sauvignon\s*blanc/i]],
  ['drloosen',[/dr\.?\s*l\b/i,/riesling/i]],
  ['guigal',[/guigal/i,/cotes?\s*du\s*rhone/i,/rouge/i]]
]
const grape=/\b(?:cabernet sauvignon|sauvignon blanc|chardonnay|pinot noir|pinot grigio|chenin blanc|merlot|syrah|shiraz|riesling|malbec|tempranillo|grenache|garnacha|zinfandel|pinotage|sangiovese)\b/i
const classification=/junmai(?:\s+daiginjo|\s+ginjo)?|daiginjo|honjozo|純米大吟醸|純米吟醸|純米酒|本醸造|大吟醸/i
const origin=/\b(?:marlborough|mosel|bourgogne|bourgogne aligoté|burgundy|bordeaux|chianti(?: classico)?|côtes du rhône|chablis|rioja|priorat|barossa valley|napa valley|sonoma coast|champagne|new zealand|australia|france|italy|argentina|spain|niigata|yamaguchi|hyogo|kyoto|ishikawa|japan)\b/ig
const modifier=/nigori|sparkling|\bros[ée]\b|nama\b|にごり|発泡/i
function interpret(lines:Line[],hint:Kind):Reading{
  const readable=lines.filter(l=>l.confidence>=46 && /[\p{L}\p{N}]/u.test(l.text)).slice(0,35)
  const text=readable.map(l=>l.text).join('\n')
  const flat=text.normalize('NFD').replace(/\p{M}/gu,'').replace(/\s+/g,' ')
  const item=!modifier.test(text) && matches.find(([,tests])=>tests.every(re=>re.test(flat)))
  const bottle=item?bottles.find(b=>b.id===item[0]):undefined
  const variety=text.match(grape)?.[0], grade=text.match(classification)?.[0]
  const kind=bottle?.kind??(grade?'Sake':variety?'Wine':hint)
  const ignored=/\b(?:contains|sulfites|sulphites|government|warning|imported|bottled|product of|alcohol|vol\.?|estate bottled|750\s*ml|720\s*ml)\b/i
  const names=readable.filter(l=>l.confidence>=60 && l.text.length<=95 && !ignored.test(l.text) && (l.text.match(/\p{L}/gu)?.length??0)>=3 && !/^\W*\d+\W*$/.test(l.text))
  names.sort((a,b)=>b.height*b.confidence-a.height*a.confidence)
  const varietyOnly=(v:string)=>v.toLowerCase()===variety?.toLowerCase() || v===grade
  const title=names.find(l=>!varietyOnly(l.text))?.text
  const name=bottle?.name??(title?[title,variety && !title.toLowerCase().includes(variety.toLowerCase())?variety:''].filter(Boolean).join(' '):'')
  const year=text.match(/\b(?:19\d{2}|20[012]\d)\b/)?.[0]
  const abv=text.match(/\b\d{1,2}(?:[.,]\d)?\s*%/)?.[0],volume=text.match(/\b\d+(?:[.,]\d+)?\s*(?:ml|cl|l)\b/i)?.[0]
  const details=Array.from(new Set([grade,variety,...text.matchAll(origin)].map(v=>Array.isArray(v)?v[0]:v).concat([year,abv,volume]).filter(Boolean))).join(' · ')
  const style=grade?(/ginjo|吟醸/i.test(grade)?'Ginjo / Daiginjo':/honjozo|本醸造/i.test(grade)?'Honjozo':'Junmai'):''
  return {name:name.slice(0,160),details:details.slice(0,250),kind,style,evidence:text.slice(0,1500),method:'Neural text recognition'}
}
export async function readLabel(blob:Blob,kind:Kind,onProgress:(s:string)=>void,signal:AbortSignal):Promise<Reading>{
  const {createWorker,OEM,PSM}=await import('tesseract.js')
  signal.throwIfAborted()
  let worker:Awaited<ReturnType<typeof createWorker>>|undefined
  let rejectFailure:(e:Error)=>void=()=>{}
  const failure=new Promise<never>((_,reject)=>{rejectFailure=reject})
  const cancel=()=>rejectFailure(Error('Reading cancelled.'))
  signal.addEventListener('abort',cancel,{once:true})
  const timer=setTimeout(()=>rejectFailure(Error('The reader timed out. Try a closer crop or enter the label below.')),90000)
  let ended=false
  try{
    const run=async()=>{
      worker=await createWorker(kind==='Sake'?['eng','jpn']:['eng'],OEM.LSTM_ONLY,{
        workerPath:new URL('/reader/worker.min.js',location.origin).href,
        workerBlobURL:false,
        corePath:new URL('/reader/core.wasm.js',location.origin).href,
        langPath:new URL('/reader',location.origin).href,
        cachePath:'second-pour-ocr-v1',
        logger:m=>{if(!ended)onProgress(m.status==='recognizing text'?'Reading the label · '+Math.round(m.progress*100)+'%':'Loading the label reader…')},
        errorHandler:()=>rejectFailure(Error('The label reader could not start. Try again or enter the details below.'))
      })
      if(ended){await worker.terminate();throw Error('Reading cancelled.')}
      await worker.setParameters({tessedit_pageseg_mode:PSM.SPARSE_TEXT})
      const result=await worker.recognize(blob,{}, {blocks:true,text:true})
      const lines=(result.data.blocks??[]).flatMap(b=>b.paragraphs.flatMap(p=>p.lines.map(l=>({text:l.text.trim(),confidence:l.confidence,height:l.bbox.y1-l.bbox.y0}))))
      return interpret(lines,kind)
    }
    return await Promise.race([run(),failure])
  }finally{ended=true;clearTimeout(timer);signal.removeEventListener('abort',cancel);if(worker)await worker.terminate()}
}
