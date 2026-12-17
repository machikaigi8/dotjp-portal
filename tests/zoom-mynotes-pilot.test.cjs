const vm=require('node:vm'), fs=require('fs'), assert=require('node:assert/strict');
class El{constructor(tag='div'){this.tagName=tag;this.children=[];this.dataset={};this.style={};this.value='';this.listeners={};this.disabled=false;}append(...v){this.children.push(...v);}replaceChildren(...v){this.children=v;}querySelector(s){return this.children.find(x=>x.dataset?.pnPilot)||null;}addEventListener(t,h){this.listeners[t]=h;} }
const elements={}, data=new Map(), calls=[];
const store={getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
const ctx={document:{getElementById:k=>elements[k]??=new El(),createElement:t=>new El(t),addEventListener:()=>{}},sessionStorage:store,localStorage:store,Option:class{constructor(text,value){this.textContent=text;this.value=value;}},console,Error,confirm:()=>true,setTimeout};
ctx.window={open:()=>({location:{replace:x=>ctx.opened=x},close(){}})};
vm.createContext(ctx);
vm.runInContext(`
let state={user:{email:'pilot@example.test'},supportMode:false},pnBusy=false,pnCapture=null,pnZoomBusy=false,pnZoomConnected=false,pnPopupMeeting='',confirmCount=0,shown='';
const pnEl=id=>document.getElementById(id);
sessionStorage.setItem('dotjp_access_token','token1');
function portalSupportToken(){return state.supportMode?'support':'';}
function pnZoomOwner(){return !!pnPilotIdentity();}
function pnCaptureCheck(c){if(pnCapture!==c||state.supportMode||sessionStorage.getItem('dotjp_access_token')!==c.token)throw Error('changed');}
function pnCanShowCapture(c){return pnCapture===c&&!!pnPilotIdentity()&&c.token===sessionStorage.getItem('dotjp_access_token');}
function pnClearCreated(){} function pnClearProgress(){} function pnBindPopup(){return true;}
function pnRenderCapture(){pnPilotRender(pnCapture);} function pnShowProgress(step,msg){pnEl('progress').textContent=step+' '+msg;} function pnSyncPopup(){}
function pnResetPopup(){pnCapture=null;pnEl('pnActions').replaceChildren();} function pnZoomButtons(){pnPilotUpdateButtons();}
async function pnLoad(){} function showScreen(){} function showToast(){}
function pnButton(label,handler){const b=document.createElement('button');b.textContent=label;b.onclick=handler;return b;}
async function pnShowCreated(c){pnCaptureCheck(c);shown=c.id;pnEl('pnActions').replaceChildren();}
function confirm(){confirmCount++;return true;}
async function portalFetch(path,options){calls.push({path,body:options.body});if(path.endsWith('/list'))return {notes:[{id:'a',title:'今日のノート'},{id:'b',title:'別のノート'}]};if(path.endsWith('/zoom/import'))return {note:{id:'oauth-saved'}};return {id:'saved1'};}
`,Object.assign(ctx,{calls}));
vm.runInContext((()=>{const html=fs.readFileSync(require('node:path').join(__dirname,'../home.html'),'utf8');const a=html.indexOf('const PN_PILOT_URL=');const b=html.indexOf('function pnText(){',a);if(a<0||b<0)throw Error('Pilot section missing');return html.slice(a,b);})(),ctx);
const run=s=>vm.runInContext(s,ctx);
(async()=>{
run('pnPilotStart()');assert.equal(run('confirmCount'),2);assert.equal(ctx.opened,'https://mynotes.zoom.us/');
run("pnPilotSet(pnCapture,'delivery')");await run('pnPilotSave(pnCapture)');assert.match(elements.progress.textContent,/両方/);
run("pnCapture.draft={title:'',transcript:'test transcript',summary:'test summary'}");
await run('pnPilotSave(pnCapture)');assert.equal(run('shown'),'saved1');
assert.equal(JSON.stringify(calls[0]),JSON.stringify({path:'/api/private-notes/import',body:{title:'',transcript:'test transcript',summary:'test summary'}}));
run('pnPilotStart()');assert.equal(run('confirmCount'),3);run('pnPilotCancel(pnCapture)');
run('state.supportMode=true;pnPilotUpdateButtons()');assert.equal(elements.pnPilotStart.disabled,true);run('pnPilotStart()');assert.equal(run('pnCapture'),null);
run('state.supportMode=false;pnZoomConnected=true;pnPilotStart();pnPilotSet(pnCapture,"delivery")');await run('pnPilotLoad(pnCapture,false)');assert.equal(run('pnCapture.notes.length'),2);
run('pnCapture.zoomNoteId="a"');await run('pnPilotImport(pnCapture)');assert.equal(run('shown'),'oauth-saved');assert.equal(JSON.stringify(calls.at(-1)),JSON.stringify({path:'/api/private-notes/zoom/import',body:{id:'a'}}));
run('pnPilotRevoke()');assert.equal(run('pnPilotApproved(pnPilotIdentity())'),false);
run('pnPilotStart();sessionStorage.setItem("dotjp_access_token","changed");pnCapture.draft={title:"",transcript:"s",summary:"s"}');
const before=calls.length;await run('pnPilotSave(pnCapture)');assert.equal(calls.length,before);
console.log('PASS: initial consent, validation, manual save, selected Zoom import, delegation revocation, proxy and changed-session rejection.');
})().catch(e=>{console.error(e);process.exit(1);});
