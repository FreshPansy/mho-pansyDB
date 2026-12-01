const MHOStatusOCR=(()=>{
  let loading=null,worker=null,workerUrl=null,generation=0,progressHandler=()=>{};
  function workerSource(assets){
    const guard=`;const __mhoModels=${JSON.stringify(assets.languages)};self.fetch=async function(input){const url=String(input&&input.url||input);const match=url.match(/(?:^|\\/)(jpn|eng)\\.traineddata(?:\\.gz)?(?:$|[?#])/);if(!match)throw Error('OCRは外部通信を使用しません: '+url);const bytes=Uint8Array.from(atob(__mhoModels[match[1]]),c=>c.charCodeAt(0));return{ok:true,arrayBuffer:async()=>bytes.buffer};};\n`;
    return assets.coreSource+'\n'+guard+assets.workerSource;
  }
  async function loadAssets(){
    if(globalThis.Tesseract&&globalThis.MHO_OCR_ASSETS)return;
    if(!loading)loading=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='vendor/ocr-bundle.js';script.onload=resolve;script.onerror=()=>{loading=null;script.remove();reject(Error('OCRファイルが見つかりません。ZIPをフォルダごと展開してください。'));};document.head.append(script);});
    await loading;
  }
  async function recognize(image,progress=()=>{}){
    const run=++generation;progressHandler=progress;await loadAssets();if(run!==generation)throw Error('読取を中止しました。');
    if(!worker){workerUrl=URL.createObjectURL(new Blob([workerSource(globalThis.MHO_OCR_ASSETS)],{type:'application/javascript'}));
      const created=await Tesseract.createWorker('jpn+eng',1,{workerPath:workerUrl,workerBlobURL:false,langPath:'mho-ocr-models',gzip:true,cacheMethod:'none',logger:m=>progressHandler(m)});
      if(run!==generation){await created.terminate();throw Error('読取を中止しました。');}worker=created;
      await worker.setParameters({tessedit_pageseg_mode:'11',preserve_interword_spaces:'1'});
    }
    const result=await worker.recognize(image,{}, {text:true,blocks:true});if(run!==generation)throw Error('読取を中止しました。');return result.data;
  }
  async function cancel(){generation++;const previous=worker;worker=null;if(previous)await previous.terminate();if(workerUrl)URL.revokeObjectURL(workerUrl);workerUrl=null;}
  function cropRect(width,height,full=false){if(!full&&width/height>1.65)return{left:Math.round(width*.465),top:Math.round(height*.075),width:Math.round(width*.46),height:Math.round(height*.88)};return{left:0,top:0,width,height};}
  async function prepare(blob,full=false){
    if(!blob.type.startsWith('image/')||blob.size>25*1024*1024)throw Error('25MB以下の画像を選択してください。');
    const sourceUrl=URL.createObjectURL(blob);try{
      const img=await new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(Error('この画像を開けません。PNGまたはJPEGを使ってください。'));image.src=sourceUrl;});
      if(img.naturalWidth*img.naturalHeight>60e6)throw Error('画像が大きすぎます。ステータス部分を切り取ってください。');
      const rect=cropRect(img.naturalWidth,img.naturalHeight,full),scale=Math.min(1,1600/rect.width);
      const canvas=document.createElement('canvas');canvas.width=Math.round(rect.width*scale);canvas.height=Math.round(rect.height*scale);const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,rect.left,rect.top,rect.width,rect.height,0,0,canvas.width,canvas.height);
      return{image:canvas.toDataURL('image/png'),width:canvas.width,height:canvas.height};
    }finally{URL.revokeObjectURL(sourceUrl);}
  }
  return{recognize,cancel,prepare,cropRect,workerSource};
})();
if(typeof module!=='undefined'&&module.exports)module.exports={MHOStatusOCR};
