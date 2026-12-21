/* 易用自檢通 AccessCheck HK v1.0.0 — 本機運作，唔上傳被檢內容 */
(function(){
'use strict';
var VERSION='1.0.0', MAX_BYTES=2*1024*1024;
var $=function(id){return document.getElementById(id);};
var state={lang:localStorage.getItem('ac-lang')||'zh-Hant',
  mode:localStorage.getItem('ac-mode')||'simple',
  font:localStorage.getItem('ac-font')||'normal',
  tab:'paste',result:null,sourceLabel:'',fileText:'',fileName:''};
if(['zh-Hant','zh-Hans','en'].indexOf(state.lang)<0)state.lang='zh-Hant';
function t(){return AccessCheckI18n.dict[state.lang];}
function esc(s){return AccessCheck.escapeHTML(s);}

function applyI18n(){
  var d=t();
  document.documentElement.lang=state.lang==='zh-Hant'?'zh-Hant-HK':state.lang;
  document.title=d.appName+' AccessCheck HK';
  document.querySelectorAll('[data-i18n]').forEach(function(el){
    var k=el.getAttribute('data-i18n'); if(d[k]!==undefined)el.textContent=d[k];});
  $('langSel').value=state.lang; $('fontSel').value=state.font;
  if(state.result)renderResult(false);
  renderManual(); renderHistory(); updateContrast();
}
function applyMode(){
  document.body.classList.toggle('mode-simple',state.mode==='simple');
  document.body.classList.toggle('mode-advanced',state.mode==='advanced');
  $('modeSimple').setAttribute('aria-pressed',state.mode==='simple');
  $('modeAdvanced').setAttribute('aria-pressed',state.mode==='advanced');
  localStorage.setItem('ac-mode',state.mode);
}
function applyFont(){
  document.body.classList.toggle('font-large',state.font==='large');
  document.body.classList.toggle('font-xlarge',state.font==='xlarge');
  localStorage.setItem('ac-font',state.font);
}
function bindToggle(id,key,cls){
  var el=$(id); el.checked=localStorage.getItem(key)==='1';
  document.body.classList.toggle(cls,el.checked);
  el.addEventListener('change',function(){
    document.body.classList.toggle(cls,el.checked);
    localStorage.setItem(key,el.checked?'1':'0');});
}
function setTab(tab){
  state.tab=tab;
  document.querySelectorAll('[data-tab]').forEach(function(b){
    b.setAttribute('aria-selected',b.getAttribute('data-tab')===tab);});
  ['paste','upload','url'].forEach(function(k){$('panel-'+k).hidden=k!==tab;});
  $('runBtn').textContent=tab==='url'?t().fetchBtn:t().runBtn;
}
function showError(msg){var e=$('errorBox');e.textContent=msg;e.hidden=!msg;}
function setStatus(msg){$('status').textContent=msg||'';}

/* DOMParser 轉樹：解析但唔插入 live DOM、唔執行 script */
function domToTree(node,inLabel){
  var out={tag:node.tagName?node.tagName.toLowerCase():'#root',attrs:{},children:[],text:'',_inLabel:!!inLabel};
  if(node.attributes)for(var i=0;i<node.attributes.length;i++)
    out.attrs[node.attributes[i].name.toLowerCase()]=node.attributes[i].value;
  var childInLabel=inLabel||out.tag==='label';
  node.childNodes.forEach(function(c){
    if(c.nodeType===3)out.text+=c.textContent;
    else if(c.nodeType===1)out.children.push(domToTree(c,childInLabel));
  });
  return out;
}
function runCheck(html,sourceLabel){
  showError('');
  if(!html||!html.trim()){showError(t().errEmpty);return;}
  if(new Blob([html]).size>MAX_BYTES){showError(t().errTooBig);return;}
  setStatus(t().checking);
  var result;
  try{
    var doc=new DOMParser().parseFromString(html,'text/html');
    /* DOMParser 會自動補 html/head/body；用原始碼補判 lang/title/viewport 係咪真係寫咗 */
    var tree=domToTree(doc.documentElement,false);
    var root={tag:'#root',attrs:{},children:[tree],text:''};
    if(!/<html[^>]*\blang\s*=/i.test(html)&&tree.attrs)delete tree.attrs.lang;
    result=AccessCheck.check(root,sourceLabel);
    if(!/<title[\s>]/i.test(html)&&!result.findings.some(function(f){return f.rule==='title';})){
      result.findings.unshift({rule:'title',severity:'critical',wcag:'2.4.2',evidence:'',detail:''});
      result.counts.critical++; result.score=Math.max(0,result.score-8);
      result.passes=result.passes.filter(function(p){return p!=='title';});
    }
  }catch(e){ result=AccessCheck.checkHTML(html,sourceLabel); }
  state.result=result; state.sourceLabel=sourceLabel;
  renderResult(true); saveHistory(result);
  setStatus(t().done);
  $('resultCard').scrollIntoView({behavior:document.body.classList.contains('reduce-motion')?'auto':'smooth',block:'start'});
}
function findingHTML(f){
  var d=t();
  return '<span class="chip sev-'+f.severity+'">'+esc(d['sev_'+f.severity])+'</span> '+
    '<span class="finding-title">'+esc(d['rule_'+f.rule+'_title']||f.rule)+'</span> '+
    '<span class="finding-meta">WCAG '+esc(f.wcag)+(f.detail?' · '+esc(f.detail):'')+'</span>'+
    (f.evidence?'<code class="finding-evidence">'+esc(f.evidence)+'</code>':'')+
    '<span><strong>'+esc(d.fix)+'：</strong>'+esc(d['rule_'+f.rule+'_fix']||'')+'</span>';
}
function renderResult(scroll){
  var r=state.result; if(!r)return; var d=t();
  $('resultCard').hidden=false;
  $('scoreNum').textContent=r.score;
  $('formulaText').textContent=r.formula;
  $('sourceText').textContent=r.source||'—';
  $('checkedText').textContent=new Date(r.checkedAt).toLocaleString(
    state.lang==='en'?'en-GB':state.lang==='zh-Hans'?'zh-CN':'zh-HK');
  $('sevCounts').innerHTML=['critical','major','minor','info'].map(function(s){
    return '<span class="chip sev-'+s+'">'+esc(d['sev_'+s])+' '+r.counts[s]+'</span>';}).join('');
  $('noFindings').hidden=r.findings.length>0;
  $('top3List').innerHTML=r.findings.slice(0,3).map(function(f){
    return '<li>'+findingHTML(f)+'</li>';}).join('');
  var sevF=$('sevFilter').value, wcagF=$('wcagFilter').value;
  var list=r.findings.filter(function(f){
    return (!sevF||f.severity===sevF)&&(!wcagF||f.wcag===wcagF);});
  $('findingsList').innerHTML=list.map(function(f){
    return '<li>'+findingHTML(f)+'</li>';}).join('');
  $('passesList').innerHTML=r.passes.map(function(p){
    return '<li>'+esc(d['rule_'+p+'_title']||p)+'</li>';}).join('');
  var wcags=[...new Set(r.findings.map(function(f){return f.wcag;}))].sort();
  var cur=$('wcagFilter').value;
  $('wcagFilter').innerHTML='<option value="">'+esc(d.allWcag)+'</option>'+
    wcags.map(function(w){return '<option value="'+esc(w)+'"'+(w===cur?' selected':'')+'>'+esc(w)+'</option>';}).join('');
}
/* 人手清單 */
function manualState(){
  try{return JSON.parse(localStorage.getItem('ac-manual')||'{}');}catch(e){return {};}
}
function renderManual(){
  var d=t(),saved=manualState();
  $('manualList').innerHTML=AccessCheckI18n.MANUAL.map(function(id){
    return '<li><label><input type="checkbox" data-manual="'+id+'"'+(saved[id]?' checked':'')+
      '> <span>'+esc(d['manual_'+id])+'</span></label></li>';}).join('');
  document.querySelectorAll('[data-manual]').forEach(function(cb){
    cb.addEventListener('change',function(){
      var s=manualState(); s[cb.getAttribute('data-manual')]=cb.checked;
      localStorage.setItem('ac-manual',JSON.stringify(s));});});
}
function manualForReport(){
  var s=manualState();
  return AccessCheckI18n.MANUAL.map(function(id){return {id:id,done:!!s[id]};});
}
/* 對比工具 */
function updateContrast(){
  var fg=$('fgHex').value.trim(),bg=$('bgHex').value.trim(),d=t();
  var v=AccessCheck.contrastVerdict(AccessCheck.contrastRatio(fg,bg));
  var prev=$('contrastPreview');
  if(AccessCheck.parseColor(fg))prev.style.color=fg;
  if(AccessCheck.parseColor(bg))prev.style.background=bg;
  if(!v){$('ratioNum').textContent='—';$('contrastVerdicts').innerHTML='';return;}
  $('ratioNum').textContent=v.ratio.toFixed(2)+' : 1';
  $('contrastVerdicts').innerHTML=[['aaNormal',v.aaNormal],['aaLarge',v.aaLarge],
    ['aaaNormal',v.aaaNormal],['aaaLarge',v.aaaLarge]].map(function(x){
    return '<li>'+(x[1]?'✅':'❌')+' '+esc(d[x[0]])+' — '+esc(x[1]?d.pass:d.fail)+'</li>';}).join('');
}
/* 歷史：只存摘要 */
function history(){try{return JSON.parse(localStorage.getItem('ac-history')||'[]');}catch(e){return [];}}
function saveHistory(r){
  var h=history();
  h.unshift({at:r.checkedAt,source:r.source,score:r.score,counts:r.counts,total:r.findings.length});
  localStorage.setItem('ac-history',JSON.stringify(h.slice(0,30))); renderHistory();
}
function renderHistory(){
  var h=history(),d=t();
  $('historyEmpty').hidden=h.length>0;
  $('historyList').innerHTML=h.map(function(x,i){
    return '<li><span>'+esc(new Date(x.at).toLocaleString())+' · '+esc(x.source||'—')+
      ' · '+esc(d.score)+' '+x.score+' · '+x.total+' '+esc(d.findings)+'</span>'+
      '<button type="button" class="btn small ghost" data-del="'+i+'">'+esc(d.delete)+'</button></li>';}).join('');
  document.querySelectorAll('[data-del]').forEach(function(b){
    b.addEventListener('click',function(){
      var hh=history(); hh.splice(+b.getAttribute('data-del'),1);
      localStorage.setItem('ac-history',JSON.stringify(hh)); renderHistory();});});
}
/* 匯出 */
function download(name,content,type){
  var a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([content],{type:type}));
  a.download=name; document.body.appendChild(a); a.click();
  setTimeout(function(){URL.revokeObjectURL(a.href);a.remove();},400);
}
function summaryText(){
  var r=state.result,d=t(); if(!r)return '';
  return d.reportTitle+'\n'+d.score+': '+r.score+'/100 · '+
    ['critical','major','minor','info'].map(function(s){return d['sev_'+s]+' '+r.counts[s];}).join(' · ')+
    '\n'+d.top3+': '+r.findings.slice(0,3).map(function(f){
      return d['rule_'+f.rule+'_title']+' (WCAG '+f.wcag+')';}).join('；')+
    '\n'+d.disclaimer;
}
/* 事件 */
document.querySelectorAll('[data-tab]').forEach(function(b){
  b.addEventListener('click',function(){setTab(b.getAttribute('data-tab'));});});
$('modeSimple').addEventListener('click',function(){state.mode='simple';applyMode();});
$('modeAdvanced').addEventListener('click',function(){state.mode='advanced';applyMode();});
$('showAllBtn').addEventListener('click',function(){state.mode='advanced';applyMode();
  $('findingsList').scrollIntoView({block:'start'});});
$('langSel').addEventListener('change',function(){
  state.lang=this.value;localStorage.setItem('ac-lang',state.lang);applyI18n();setTab(state.tab);});
$('fontSel').addEventListener('change',function(){state.font=this.value;applyFont();});
bindToggle('tglContrast','ac-contrast','high-contrast');
bindToggle('tglMotion','ac-motion','reduce-motion');
bindToggle('tglLowStim','ac-lowstim','low-stim');
$('sampleBad').addEventListener('click',function(){
  setTab('paste');$('htmlInput').value=AccessCheck.SAMPLE_BAD;
  runCheck(AccessCheck.SAMPLE_BAD,state.lang==='en'?'Problem sample':'問題範例');});
$('sampleGood').addEventListener('click',function(){
  setTab('paste');$('htmlInput').value=AccessCheck.SAMPLE_GOOD;
  runCheck(AccessCheck.SAMPLE_GOOD,state.lang==='en'?'Good sample':'良好範例');});
$('clearBtn').addEventListener('click',function(){
  $('htmlInput').value='';$('urlInput').value='';state.fileText='';state.fileName='';
  $('fileName').textContent='';showError('');setStatus('');});
$('fileInput').addEventListener('change',function(){
  var f=this.files[0]; if(!f)return;
  if(!/\.(html?|txt)$/i.test(f.name)){showError(t().errFileType);return;}
  if(f.size>MAX_BYTES){showError(t().errTooBig);return;}
  f.text().then(function(txt){
    state.fileText=txt;state.fileName=f.name;$('fileName').textContent=f.name;
    runCheck(txt,f.name);
  }).catch(function(){showError(t().errFetch);});
});
$('runBtn').addEventListener('click',function(){
  if(state.tab==='paste')runCheck($('htmlInput').value,state.lang==='en'?'Pasted HTML':'貼上 HTML');
  else if(state.tab==='upload'){
    if(state.fileText)runCheck(state.fileText,state.fileName);else showError(t().errEmpty);
  }else{
    var url=$('urlInput').value.trim();
    var parsed; try{parsed=new URL(url);}catch(e){showError(t().errUrl);return;}
    if(parsed.protocol!=='http:'&&parsed.protocol!=='https:'){showError(t().errUrl);return;}
    showError('');setStatus(t().fetching);
    fetch(parsed.href,{credentials:'omit',redirect:'follow'})
      .then(function(res){if(!res.ok)throw new Error(res.status);return res.text();})
      .then(function(txt){$('htmlInput').value=txt;runCheck(txt,parsed.href);})
      .catch(function(){setStatus('');showError(t().errFetch);});
  }
});
$('sevFilter').addEventListener('change',function(){renderResult(false);});
$('wcagFilter').addEventListener('change',function(){renderResult(false);});
['fgColor','bgColor'].forEach(function(id){
  $(id).addEventListener('input',function(){
    $(id==='fgColor'?'fgHex':'bgHex').value=this.value;updateContrast();});});
['fgHex','bgHex'].forEach(function(id){
  $(id).addEventListener('input',function(){
    var c=AccessCheck.parseColor(this.value);
    if(c&&/^#[0-9a-f]{6}$/i.test(this.value.trim()))
      $(id==='fgHex'?'fgColor':'bgColor').value=this.value.trim();
    updateContrast();});});
$('expMd').addEventListener('click',function(){if(state.result)
  download('accesscheck-report.md',AccessCheck.reportMarkdown(state.result,t(),manualForReport()),'text/markdown');});
$('expJson').addEventListener('click',function(){if(state.result)
  download('accesscheck-report.json',JSON.stringify({result:state.result,manual:manualForReport(),
    disclaimer:t().disclaimer},null,2),'application/json');});
$('expCsv').addEventListener('click',function(){if(state.result)
  download('accesscheck-report.csv','\ufeff'+AccessCheck.reportCSV(state.result,t()),'text/csv');});
$('printBtn').addEventListener('click',function(){window.print();});
$('copyBtn').addEventListener('click',function(){
  if(!state.result)return;
  if(navigator.clipboard)navigator.clipboard.writeText(summaryText())
    .then(function(){setStatus(t().copied);});
});
$('clearHistory').addEventListener('click',function(){
  localStorage.removeItem('ac-history');renderHistory();});
/* 廣東話朗讀 */
var speaking=false;
$('readBtn').addEventListener('click',function(){
  if(!('speechSynthesis' in window)){showError(t().readUnsupported);return;}
  if(speaking){speechSynthesis.cancel();speaking=false;this.textContent=t().readSummary;return;}
  var text=state.result?summaryText():t().tagline+' '+t().limits;
  var u=new SpeechSynthesisUtterance(text);
  u.lang=state.lang==='en'?'en-GB':state.lang==='zh-Hans'?'zh-CN':'zh-HK';
  u.rate=0.95; speaking=true; this.textContent=t().stopRead;
  var btn=this;
  u.onend=u.onerror=function(){speaking=false;btn.textContent=t().readSummary;};
  speechSynthesis.speak(u);
});
/* 版本提示：每日最多查一次同源 version.json */
function checkUpdate(){
  var today=new Date().toISOString().slice(0,10);
  if(localStorage.getItem('ac-update-checked')===today)return;
  var snooze=+localStorage.getItem('ac-update-snooze')||0;
  if(Date.now()<snooze)return;
  localStorage.setItem('ac-update-checked',today);
  fetch('version.json',{cache:'no-store'}).then(function(r){return r.json();})
    .then(function(v){
      if(v.version&&v.version!==VERSION&&
         localStorage.getItem('ac-update-skip')!==v.version){
        $('updateVer').textContent='v'+v.version;$('updateBar').hidden=false;
        $('updateBar').dataset.version=v.version;}
    }).catch(function(){/* 離線靜默 */});
}
$('updateNow').addEventListener('click',function(){location.reload();});
$('updateLater').addEventListener('click',function(){
  localStorage.setItem('ac-update-snooze',String(Date.now()+7*864e5));
  $('updateBar').hidden=true;});
$('updateSkip').addEventListener('click',function(){
  localStorage.setItem('ac-update-skip',$('updateBar').dataset.version||'');
  $('updateBar').hidden=true;});
/* 初始化 */
$('verText').textContent=VERSION;
applyMode();applyFont();applyI18n();setTab('paste');checkUpdate();
if('serviceWorker' in navigator&&location.protocol.indexOf('http')===0)
  navigator.serviceWorker.register('sw.js').catch(function(){});
})();
