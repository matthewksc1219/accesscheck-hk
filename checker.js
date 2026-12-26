/* AccessCheck HK — 本機無障礙檢查引擎 (MIT)
   純規則檢查：唔執行被檢 HTML、唔上傳。自動檢查只能捉部分問題，唔係正式 WCAG 認證。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AccessCheck = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var VOID = {area:1,base:1,br:1,col:1,embed:1,hr:1,img:1,input:1,link:1,meta:1,param:1,source:1,track:1,wbr:1};

  function decodeEntities(s){
    return String(s||'').replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g,function(m,e){
      if(e[0]==='#'){var n=e[1]==='x'||e[1]==='X'?parseInt(e.slice(2),16):parseInt(e.slice(1),10);return isNaN(n)?m:String.fromCodePoint(n);}
      return {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '}[e]||m;});
  }
  /* 輕量 HTML 解析器（Node 測試用；瀏覽器優先用 DOMParser 轉樹，見 app.js） */
  function parseHTMLString(html){
    var rootNode={tag:'#root',attrs:{},children:[],text:''};
    var stack=[rootNode]; var i=0; var src=String(html||'');
    function top(){return stack[stack.length-1];}
    while(i<src.length){
      var lt=src.indexOf('<',i);
      if(lt===-1){top().text+=decodeEntities(src.slice(i));break;}
      if(lt>i) top().text+=decodeEntities(src.slice(i,lt));
      if(src.startsWith('<!--',lt)){var e=src.indexOf('-->',lt);i=e===-1?src.length:e+3;continue;}
      var gt=src.indexOf('>',lt); if(gt===-1) break;
      var raw=src.slice(lt+1,gt).trim(); i=gt+1;
      if(!raw||raw[0]==='!'||raw[0]==='?') continue;
      if(raw[0]==='/'){var name=raw.slice(1).trim().split(/\s/)[0].toLowerCase();
        for(var s=stack.length-1;s>0;s--){if(stack[s].tag===name){stack.length=s;break;}} continue;}
      var selfClose=/\/$/.test(raw); if(selfClose) raw=raw.slice(0,-1).trim();
      var sp=raw.search(/\s/); var tag=(sp===-1?raw:raw.slice(0,sp)).toLowerCase();
      var attrStr=sp===-1?'':raw.slice(sp+1); var attrs={};
      var re=/([^\s=\/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g, m;
      while((m=re.exec(attrStr))!==null){attrs[m[1].toLowerCase()]=decodeEntities(m[2]!==undefined?m[2]:(m[3]!==undefined?m[3]:(m[4]!==undefined?m[4]:'')));}
      var node={tag:tag,attrs:attrs,children:[],text:'',_inLabel:stack.some(function(n){return n.tag==='label';})}; top().children.push(node);
      if(tag==='script'||tag==='style'||tag==='textarea'||tag==='title'){
        var close=src.toLowerCase().indexOf('</'+tag,i);
        node.text=close===-1?src.slice(i):src.slice(i,close);
        if(tag==='title'||tag==='textarea') node.text=decodeEntities(node.text);
        if(close===-1){i=src.length;}else{var cg=src.indexOf('>',close);i=cg===-1?src.length:cg+1;}
        continue;
      }
      if(!VOID[tag]&&!selfClose) stack.push(node);
    }
    return rootNode;
  }
  function walk(node,fn,parent){fn(node,parent||null);(node.children||[]).forEach(function(c){walk(c,fn,node);});}
  function all(rootNode,tag){var out=[];walk(rootNode,function(n){if(n.tag===tag)out.push(n);});return out;}
  function textOf(node){var t=node.text||'';(node.children||[]).forEach(function(c){t+=' '+textOf(c);});return t.replace(/\s+/g,' ').trim();}
  function snippet(node){
    var a=Object.keys(node.attrs||{}).slice(0,6).map(function(k){return k+'="'+String(node.attrs[k]).slice(0,60)+'"';}).join(' ');
    var t=textOf(node).slice(0,60);
    return ('<'+node.tag+(a?' '+a:'')+'>'+(t?' '+t:'')).slice(0,180);
  }
  function escapeHTML(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}

  /* ---- 顏色對比 ---- */
  var NAMED={black:[0,0,0],white:[255,255,255],red:[255,0,0],green:[0,128,0],blue:[0,0,255],gray:[128,128,128],grey:[128,128,128],silver:[192,192,192],maroon:[128,0,0],yellow:[255,255,0],orange:[255,165,0],purple:[128,0,128],teal:[0,128,128],navy:[0,0,128],lime:[0,255,0],aqua:[0,255,255],fuchsia:[255,0,255],olive:[128,128,0]};
  function parseColor(v){
    if(!v) return null; v=String(v).trim().toLowerCase();
    if(NAMED[v]) return NAMED[v];
    var m=v.match(/^#([0-9a-f]{3,8})$/);
    if(m){var h=m[1];if(h.length===3||h.length===4)h=h.split('').map(function(c){return c+c;}).join('');
      if(h.length>=6)return [parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16)];return null;}
    m=v.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/);
    if(m)return [+m[1],+m[2],+m[3]];
    m=v.match(/^hsla?\(\s*([\d.]+)(?:deg)?[,\s]+([\d.]+)%[,\s]+([\d.]+)%/);
    if(m){var h2=(+m[1]%360)/360,s2=+m[2]/100,l=+m[3]/100;
      function f(p,q,t){if(t<0)t+=1;if(t>1)t-=1;if(t<1/6)return p+(q-p)*6*t;if(t<1/2)return q;if(t<2/3)return p+(q-p)*(2/3-t)*6;return p;}
      if(s2===0){var g=Math.round(l*255);return[g,g,g];}
      var q=l<0.5?l*(1+s2):l+s2-l*s2,p=2*l-q;
      return [Math.round(f(p,q,h2+1/3)*255),Math.round(f(p,q,h2)*255),Math.round(f(p,q,h2-1/3)*255)];}
    return null;
  }
  function luminance(rgb){function f(c){c/=255;return c<=0.03928?c/12.92:Math.pow((c+0.055)/1.055,2.4);}
    return 0.2126*f(rgb[0])+0.7152*f(rgb[1])+0.0722*f(rgb[2]);}
  function contrastRatio(fg,bg){var a=parseColor(fg),b=parseColor(bg);if(!a||!b)return null;
    var l1=luminance(a),l2=luminance(b);if(l1<l2){var t=l1;l1=l2;l2=t;}
    return Math.round(((l1+0.05)/(l2+0.05))*100)/100;}
  function contrastVerdict(ratio){
    if(ratio==null)return null;
    return {ratio:ratio,aaNormal:ratio>=4.5,aaLarge:ratio>=3,aaaNormal:ratio>=7,aaaLarge:ratio>=4.5};
  }
  function styleProps(node){var out={};String((node.attrs||{}).style||'').split(';').forEach(function(p){
    var i=p.indexOf(':');if(i>0)out[p.slice(0,i).trim().toLowerCase()]=p.slice(i+1).trim().replace(/!important$/,'').trim();});return out;}

  var SEV_WEIGHT={critical:8,major:4,minor:2,info:0.5};
  var RULES=[
    ['lang','critical','3.1.1'],['title','critical','2.4.2'],['viewport','major','1.4.4'],
    ['zoom-lock','major','1.4.4'],['h1','major','1.3.1'],['heading-order','minor','1.3.1'],
    ['heading-empty','major','2.4.6'],['landmark-main','minor','1.3.1'],['skip-link','minor','2.4.1'],
    ['img-alt-missing','critical','1.1.1'],['img-alt-filename','minor','1.1.1'],['img-alt-long','info','1.1.1'],
    ['input-label','critical','3.3.2'],['placeholder-label','major','3.3.2'],['button-name','critical','4.1.2'],
    ['link-name','critical','2.4.4'],['link-vague','minor','2.4.4'],['duplicate-id','major','4.1.1'],
    ['tabindex','major','2.4.3'],['aria-ref','major','4.1.2'],['aria-role','minor','4.1.2'],
    ['iframe-title','major','4.1.2'],['table-header','minor','1.3.1'],['video-captions','major','1.2.2'],
    ['autoplay','major','1.4.2'],['blank-rel','info','3.2.5'],['contrast-inline','major','1.4.3'],['contrast-css','major','1.4.3'],
    ['font-small','minor','1.4.4'],['target-small','minor','2.5.8'],['focus-outline','major','2.4.7'],
    ['motion','info','2.3.1'],['semantic','info','1.3.1'],['autocomplete','info','1.3.5'],
    ['form-error','info','3.3.1']
  ];
  var VAGUE=['click here','here','more','read more','link','this','go','詳情','按此','點擊這裡','點此','更多','連結','這裡','这里','点击这里','详情'];
  var KNOWN_ROLES={alert:1,button:1,checkbox:1,combobox:1,dialog:1,grid:1,heading:1,img:1,link:1,list:1,listbox:1,listitem:1,main:1,menu:1,menubar:1,menuitem:1,navigation:1,option:1,presentation:1,none:1,progressbar:1,radio:1,region:1,row:1,search:1,slider:1,spinbutton:1,status:1,switch:1,tab:1,tablist:1,tabpanel:1,textbox:1,timer:1,toolbar:1,tooltip:1,tree:1,treeitem:1,group:1,banner:1,contentinfo:1,complementary:1,form:1,article:1,figure:1,table:1,cell:1,columnheader:1,rowheader:1};

  function accessibleName(node,byId,labelFor){
    var a=node.attrs||{};
    if(a['aria-label']&&a['aria-label'].trim())return a['aria-label'].trim();
    if(a['aria-labelledby']){var t=a['aria-labelledby'].split(/\s+/).map(function(id){return byId[id]?textOf(byId[id]):'';}).join(' ').trim();if(t)return t;}
    if(node.tag==='input'&&/^(submit|button|reset)$/i.test(a.type||''))return (a.value||'').trim();
    if(node.tag==='img')return (a.alt||'').trim();
    if(a.id&&labelFor[a.id])return labelFor[a.id];
    if(a.title&&a.title.trim())return a.title.trim();
    var inner=textOf(node); if(inner)return inner;
    var imgAlt=''; walk(node,function(n){if(n.tag==='img'&&(n.attrs.alt||'').trim())imgAlt=n.attrs.alt.trim();});
    return imgAlt;
  }

  function check(rootNode,sourceLabel){
    var findings=[]; var applicable={};
    function add(rule,sev,wcag,evidence,detail){findings.push({rule:rule,severity:sev,wcag:wcag,evidence:evidence||'',detail:detail||''});}
    RULES.forEach(function(r){applicable[r[0]]=true;});
    var html=all(rootNode,'html')[0];
    var isFullDoc=!!html;
    if(!html||!(html.attrs.lang||'').trim())add('lang','critical','3.1.1',html?snippet(html):'','');
    var title=all(rootNode,'title')[0];
    if(!title||!textOf(title))add('title','critical','2.4.2',title?snippet(title):'','');
    var metas=all(rootNode,'meta');
    var vp=metas.filter(function(m){return (m.attrs.name||'').toLowerCase()==='viewport';})[0];
    if(isFullDoc&&!vp)add('viewport','major','1.4.4','','');
    if(vp){var c=(vp.attrs.content||'').toLowerCase();
      if(/user-scalable\s*=\s*(no|0)/.test(c)||/maximum-scale\s*=\s*1(\.0)?\b/.test(c))
        add('zoom-lock','major','1.4.4',snippet(vp),'');}
    var headings=[];walk(rootNode,function(n){if(/^h[1-6]$/.test(n.tag))headings.push(n);});
    var h1s=headings.filter(function(h){return h.tag==='h1';});
    if(h1s.length!==1)add('h1','major','1.3.1','','h1 × '+h1s.length);
    var prev=0;headings.forEach(function(h){var lv=+h.tag[1];
      if(prev&&lv>prev+1)add('heading-order','minor','1.3.1',snippet(h),'h'+prev+' → h'+lv);
      if(!textOf(h)&&!(h.attrs['aria-label']||'').trim())add('heading-empty','major','2.4.6',snippet(h),'');
      prev=lv;});
    var mains=all(rootNode,'main');var roleMain=[];walk(rootNode,function(n){if((n.attrs.role||'')==='main')roleMain.push(n);});
    if(isFullDoc&&!mains.length&&!roleMain.length)add('landmark-main','minor','1.3.1','','');
    var links=all(rootNode,'a');
    var skip=links.some(function(a){return /^#/.test(a.attrs.href||'')&&/skip|跳|直達|直达|main|content|內容|内容/i.test(textOf(a)+' '+(a.attrs.class||''));});
    if(isFullDoc&&links.length>3&&!skip)add('skip-link','minor','2.4.1','','');
    /* id / label 索引 */
    var byId={},dup={};walk(rootNode,function(n){var id=(n.attrs||{}).id;if(id){if(byId[id])dup[id]=n;else byId[id]=n;}});
    Object.keys(dup).forEach(function(id){add('duplicate-id','major','4.1.1',snippet(dup[id]),'id="'+id+'"');});
    var labelFor={};all(rootNode,'label').forEach(function(l){if(l.attrs.for)labelFor[l.attrs.for]=textOf(l);});
    /* 圖片 */
    all(rootNode,'img').forEach(function(img){var a=img.attrs;
      if(a.alt===undefined){if((a.role||'')!=='presentation'&&(a['aria-hidden']||'')!=='true')
        add('img-alt-missing','critical','1.1.1',snippet(img),'');}
      else{var alt=a.alt.trim();
        if(alt&&(/\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(alt)||/^(img|image|photo|picture|dsc|pxl)[-_ ]?\d*$/i.test(alt)))
          add('img-alt-filename','minor','1.1.1',snippet(img),'alt="'+alt.slice(0,60)+'"');
        if(alt.length>150)add('img-alt-long','info','1.1.1',snippet(img),alt.length+'');}
    });
    all(rootNode,'input').concat(all(rootNode,'select')).concat(all(rootNode,'textarea')).forEach(function(el){
      var a=el.attrs,type=(a.type||'text').toLowerCase();
      if(el.tag==='input'&&/^(hidden|submit|button|reset|image)$/.test(type))return;
      var name=accessibleName(el,byId,labelFor);
      var wrapped=false; /* 父層 label 由 app 轉樹時保留 parent 標記 */
      if(el._inLabel)wrapped=true;
      if(!name&&!wrapped){
        if((a.placeholder||'').trim())add('placeholder-label','major','3.3.2',snippet(el),'');
        else add('input-label','critical','3.3.2',snippet(el),'');
      }
      if(el.tag==='input'&&/^(email|tel|name|password)$/.test(type)||/email|phone|tel|name|address/i.test((a.name||'')+' '+(a.id||''))){
        if(el.tag==='input'&&!a.autocomplete)add('autocomplete','info','1.3.5',snippet(el),'');
      }
    });
    all(rootNode,'button').forEach(function(b){if(!accessibleName(b,byId,labelFor))add('button-name','critical','4.1.2',snippet(b),'');});
    walk(rootNode,function(n){if((n.attrs.role||'')==='button'&&n.tag!=='button'&&!accessibleName(n,byId,labelFor))
      add('button-name','critical','4.1.2',snippet(n),'role="button"');});
    links.forEach(function(a){if(a.attrs.href===undefined)return;
      var name=accessibleName(a,byId,labelFor);
      if(!name)add('link-name','critical','2.4.4',snippet(a),'');
      else if(VAGUE.indexOf(name.toLowerCase().replace(/[。.!！>»›\s]+$/,''))>-1)
        add('link-vague','minor','2.4.4',snippet(a),'"'+name.slice(0,40)+'"');
      if((a.attrs.target||'')==='_blank'&&!/noopener|noreferrer/.test(a.attrs.rel||''))
        add('blank-rel','info','3.2.5',snippet(a),'');
    });
    walk(rootNode,function(n){var a=n.attrs||{};
      if(a.tabindex!==undefined&&parseInt(a.tabindex,10)>0)add('tabindex','major','2.4.3',snippet(n),'tabindex="'+a.tabindex+'"');
      ['aria-labelledby','aria-describedby','aria-controls','aria-owns'].forEach(function(k){
        if(a[k])a[k].split(/\s+/).forEach(function(id){if(id&&!byId[id])add('aria-ref','major','4.1.2',snippet(n),k+' → #'+id);});});
      if(a.role&&!KNOWN_ROLES[a.role.trim().toLowerCase()])add('aria-role','minor','4.1.2',snippet(n),'role="'+a.role+'"');
      if(a.role==='presentation'&&/^(a|button|input|select|textarea)$/.test(n.tag))
        add('aria-role','minor','4.1.2',snippet(n),'role="presentation"');
      var st=styleProps(n);
      if(st.color&&(st['background-color']||st.background)){
        var bgc=parseColor(st['background-color']||st.background)?(st['background-color']||st.background):null;
        if(bgc){var r=contrastRatio(st.color,bgc);
          if(r!==null&&r<4.5)add('contrast-inline','major','1.4.3',snippet(n),st.color+' / '+bgc+' = '+r+':1');}
      }
      if(st['font-size']){var fm=st['font-size'].match(/^([\d.]+)(px|pt|rem|em)$/);
        if(fm){var px=fm[2]==='px'?+fm[1]:fm[2]==='pt'?+fm[1]*1.333:+fm[1]*16;
          if(px<12)add('font-small','minor','1.4.4',snippet(n),'font-size:'+st['font-size']);}}
      if(/^(a|button|input|select|textarea)$/.test(n.tag)){
        var w=parseFloat(st.width),h=parseFloat(st.height);
        if((/px$/.test(st.width||'')&&w<24)||(/px$/.test(st.height||'')&&h<24))
          add('target-small','minor','2.5.8',snippet(n),(st.width||'')+' × '+(st.height||''));}
    });
    all(rootNode,'iframe').forEach(function(f){if(!(f.attrs.title||'').trim()&&!(f.attrs['aria-label']||'').trim())
      add('iframe-title','major','4.1.2',snippet(f),'');});
    all(rootNode,'table').forEach(function(t){var th=0,cap=0;walk(t,function(n){if(n.tag==='th')th++;if(n.tag==='caption')cap++;});
      if(!th)add('table-header','minor','1.3.1',snippet(t),'th × 0');
      else if(!cap)add('table-header','info','1.3.1',snippet(t),'caption × 0');});
    all(rootNode,'video').forEach(function(v){var tracks=0;walk(v,function(n){if(n.tag==='track'&&/captions|subtitles/i.test(n.attrs.kind||''))tracks++;});
      if(!tracks)add('video-captions','major','1.2.2',snippet(v),'');
      if(v.attrs.autoplay!==undefined)add('autoplay','major','1.4.2',snippet(v),'');});
    all(rootNode,'audio').forEach(function(au){if(au.attrs.autoplay!==undefined)add('autoplay','major','1.4.2',snippet(au),'');});
    var css=all(rootNode,'style').map(function(s){return s.text||'';}).join('\n');
    /* <style> 規則估算：同一規則同時寫明文字色同背景色先配對，唔估繼承/層疊 */
    (function(){
      var clean=css.replace(/\/\*[\s\S]*?\*\//g,'');
      var re=/([^{}]+)\{([^{}]*)\}/g,m;
      while((m=re.exec(clean))!==null){
        var sel=m[1].trim().replace(/\s+/g,' ');
        if(!sel||sel[0]==='@'||sel.length>120)continue;
        var decl={};m[2].split(';').forEach(function(p){var i=p.indexOf(':');
          if(i>0)decl[p.slice(0,i).trim().toLowerCase()]=p.slice(i+1).trim().replace(/!important$/,'').trim();});
        var bgRaw=decl['background-color']||decl.background||'';
        var bg=parseColor(bgRaw)?bgRaw:null;
        if(!bg&&bgRaw){var tok=bgRaw.match(/#[0-9a-fA-F]{3,8}|rgba?\([^)]*\)|hsla?\([^)]*\)/);
          if(tok&&parseColor(tok[0]))bg=tok[0];}
        if(decl.color&&bg){var r=contrastRatio(decl.color,bg);
          if(r!==null&&r<4.5)add('contrast-css','major','1.4.3',sel+' { color:'+decl.color+'; background:'+bg+' }',decl.color+' / '+bg+' = '+r+':1');}
        if(decl['font-size']){var fm=decl['font-size'].match(/^([\d.]+)(px|pt|rem|em)$/);
          if(fm){var px=fm[2]==='px'?+fm[1]:fm[2]==='pt'?+fm[1]*1.333:+fm[1]*16;
            if(px<12)add('font-small','minor','1.4.4',sel+' { font-size:'+decl['font-size']+' }','font-size:'+decl['font-size']);}}
      }
    })();
    if(/outline\s*:\s*(none|0)\b/.test(css)&&!/:focus[^{]*\{[^}]*outline\s*:\s*(?!none|0)/.test(css))
      add('focus-outline','major','2.4.7','outline: none','');
    if(/@keyframes|animation\s*:|transition\s*:/.test(css)&&!/prefers-reduced-motion/.test(css))
      add('motion','info','2.3.1','animation / transition','');
    if(/blink|flash|strobe/i.test(css))add('motion','major','2.3.1','blink / flash','');
    var semanticCount=0;walk(rootNode,function(n){if(/^(header|nav|main|footer|article|section|aside|figure|figcaption|address|time)$/.test(n.tag))semanticCount++;});
    var divCount=all(rootNode,'div').length;
    if(isFullDoc&&semanticCount===0&&divCount>5)add('semantic','info','1.3.1','div × '+divCount,'');
    var forms=all(rootNode,'form');
    forms.forEach(function(f){var hasErr=false;walk(f,function(n){
      if(n.attrs['aria-describedby']||n.attrs['aria-invalid']!==undefined||/error|錯誤|错误/i.test(n.attrs.class||''))hasErr=true;});
      if(!hasErr)add('form-error','info','3.3.1',snippet(f),'');});
    /* 計分：每項扣分、同一規則上限 16 分，透明公式，唔係合規百分比 */
    var perRule={},deduction=0,counts={critical:0,major:0,minor:0,info:0};
    findings.forEach(function(f){counts[f.severity]++;
      perRule[f.rule]=Math.min(16,(perRule[f.rule]||0)+SEV_WEIGHT[f.severity]);});
    Object.keys(perRule).forEach(function(k){deduction+=perRule[k];});
    var score=Math.max(0,Math.round(100-deduction));
    var failedRules={};findings.forEach(function(f){failedRules[f.rule]=true;});
    var passes=RULES.map(function(r){return r[0];}).filter(function(id){return !failedRules[id];});
    var order={critical:0,major:1,minor:2,info:3};
    findings.sort(function(a,b){return order[a.severity]-order[b.severity]||a.rule.localeCompare(b.rule);});
    return {version:'1.1.0',source:sourceLabel||'',checkedAt:new Date().toISOString(),
      score:score,counts:counts,findings:findings,passes:passes,
      formula:'100 − Σ min(16, Σ severity weights per rule); critical=8, major=4, minor=2, info=0.5'};
  }
  function checkHTML(html,sourceLabel){return check(parseHTMLString(html),sourceLabel);}

  function reportMarkdown(result,t,manual){
    var L=['# '+(t.reportTitle||'AccessCheck HK'),'',
      '- '+(t.score||'Score')+': '+result.score+' / 100',
      '- '+(t.source||'Source')+': '+(result.source||'-'),
      '- '+(t.checkedAt||'Checked')+': '+result.checkedAt,
      '- '+(t.formula||'Formula')+': '+result.formula,'',
      '> '+(t.disclaimer||''),'','## '+(t.findings||'Findings'),''];
    if(!result.findings.length)L.push('- '+(t.noFindings||''));
    result.findings.forEach(function(f,i){
      L.push((i+1)+'. ['+(t['sev_'+f.severity]||f.severity)+'] '+(t['rule_'+f.rule+'_title']||f.rule)+
        ' (WCAG '+f.wcag+')');
      if(f.detail)L.push('   - '+f.detail);
      if(f.evidence)L.push('   - `'+f.evidence.replace(/`/g,"'")+'`');
      L.push('   - '+(t.fix||'Fix')+': '+(t['rule_'+f.rule+'_fix']||''));});
    L.push('','## '+(t.passes||'Passes'),'');
    result.passes.forEach(function(p){L.push('- '+(t['rule_'+p+'_title']||p));});
    if(manual&&manual.length){L.push('','## '+(t.manual||'Manual checklist'),'');
      manual.forEach(function(m){L.push('- ['+(m.done?'x':' ')+'] '+(t['manual_'+m.id]||m.id));});}
    return L.join('\n');
  }
  function reportCSV(result,t){
    function q(s){return '"'+String(s==null?'':s).replace(/"/g,'""')+'"';}
    var rows=[['severity','rule','wcag','title','detail','evidence','fix'].join(',')];
    result.findings.forEach(function(f){rows.push([f.severity,f.rule,f.wcag,
      t['rule_'+f.rule+'_title']||f.rule,f.detail,f.evidence,t['rule_'+f.rule+'_fix']||''].map(q).join(','));});
    return rows.join('\n');
  }
  var SAMPLE_BAD='<!DOCTYPE html>\n<html>\n<head><meta name="viewport" content="width=device-width, user-scalable=no">\n<style>*{outline:none} .tiny{font-size:10px;color:#999;background-color:#fff} @keyframes blink{}</style></head>\n<body>\n<div><div><h2>歡迎</h2><h4>跳級標題</h4>\n<img src="team.jpg"><img src="x.png" alt="IMG_2041.png">\n<p class="tiny">淺灰細字好難睇</p>\n<form><input type="email" placeholder="電郵"><button></button></form>\n<a href="/more">按此</a> <a href="https://example.com" target="_blank">外站</a>\n<iframe src="map.html"></iframe>\n<table><tr><td>甲</td><td>乙</td></tr></table>\n<video src="v.mp4" autoplay></video>\n<div id="a"></div><div id="a" tabindex="3" role="banana" aria-labelledby="missing"></div>\n</div></div>\n</body></html>';
  var SAMPLE_GOOD='<!DOCTYPE html>\n<html lang="zh-Hant-HK">\n<head><title>社區中心 — 活動報名</title>\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<style>:focus-visible{outline:3px solid #b45309;outline-offset:2px} body{color:#123;background-color:#fff} @media (prefers-reduced-motion: reduce){*{animation:none;transition:none}}</style></head>\n<body>\n<a href="#main">跳到主要內容</a>\n<header><nav aria-label="主選單"><a href="/">主頁</a></nav></header>\n<main id="main"><h1>活動報名</h1><h2>長者太極班</h2>\n<img src="taichi.jpg" alt="導師喺公園帶領長者做太極">\n<form><label for="email">電郵地址</label>\n<input id="email" type="email" autocomplete="email" aria-describedby="email-hint">\n<p id="email-hint">只用作確認報名。</p>\n<button type="submit">提交報名</button></form>\n<table><caption>課程時間</caption><tr><th scope="col">課程</th><th scope="col">時間</th></tr><tr><td>太極</td><td>星期六</td></tr></table>\n<video src="intro.mp4" controls><track kind="captions" src="intro.vtt" srclang="zh-Hant" label="繁體字幕"></video>\n</main><footer><p>社區中心</p></footer>\n</body></html>';
  return {parseHTMLString:parseHTMLString,check:check,checkHTML:checkHTML,
    contrastRatio:contrastRatio,contrastVerdict:contrastVerdict,parseColor:parseColor,
    escapeHTML:escapeHTML,reportMarkdown:reportMarkdown,reportCSV:reportCSV,
    RULES:RULES,SAMPLE_BAD:SAMPLE_BAD,SAMPLE_GOOD:SAMPLE_GOOD,VERSION:'1.1.0'};
});
