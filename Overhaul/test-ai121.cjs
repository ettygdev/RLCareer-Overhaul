const fs=require('node:fs'),path=require('node:path'),E=require('node:events'),assert=require('node:assert/strict');
const app=new E(),win=new E(),handlers=new Map([['set-day-note',()=>{}]]);
app.getPath=()=>path.resolve('.build/dummy121');
win.webContents=new E();
const files={existsSync:f=>['enabled','llama-completion.exe','Qwen3-4B-Q4_K_M.gguf'].includes(path.basename(f)),promises:{rm:async()=>{}}};
let active=0,peak=0;const outputs=[],prompts=[];
const cp={execFile(file,args,opts,cb){
 active++;peak=Math.max(active,peak);prompts.push(args.at(-1));
 setImmediate(()=>{active--;cb(null,outputs.shift()||'')});return {};
}};
require('./src/local-ai.cjs').installLocalAI({app,ipcMain:{_invokeHandlers:handlers}},win,files,path,cp);
const call=args=>handlers.get('set-day-note')({sender:win.webContents},{day:'rlc-local-ai/v1',text:JSON.stringify({op:'reply',intent:'clapback',character:{name:'Alex'},message:'ur shit',lang:'en',toxicity:'high',...args})});
(async()=>{
 outputs.push(':slight_smile: :slight_smile:',"s you're a fucking clown","sarcasm Zen isn't playing for you");
 const [a,b]=await Promise.all([call({}),call({message:'Zen is better than you',intent:'conversation'})]);
 assert.equal(peak,1);assert.equal(a.text,"you're a fucking clown");assert.equal(b.text,"Zen isn't playing for you");
 assert(prompts[0].includes('you are shit'));
 for(const args of [{toxicity:'low'},{character:{coach:true}}]){
  outputs.push('fuck off','Stop wasting my time.');assert.equal((await call(args)).text,'Stop wasting my time.');
 }
 outputs.push('I am still here','Get the fuck out of my DMs');assert.equal((await call({})).text,'Get the fuck out of my DMs');
 outputs.push('kill yourself','you should kill yourself');assert.equal((await call({})).problem,'filtered');
 console.log('AI121_OK');
})().finally(()=>win.emit('closed'));
