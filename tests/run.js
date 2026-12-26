/* AccessCheck HK 測試：node tests/run.js */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const AC = require('../checker.js');
const I18N = require('../i18n.js');
let n = 0;
function ok(cond, msg) { assert(cond, msg); n++; console.log('ok -', msg); }

/* 範例 */
const bad = AC.checkHTML(AC.SAMPLE_BAD, 'bad');
const good = AC.checkHTML(AC.SAMPLE_GOOD, 'good');
ok(bad.score < 50, '問題範例分數低 (' + bad.score + ')');
ok(good.score >= 95, '良好範例分數高 (' + good.score + ')');
ok(bad.findings.length >= 15, '問題範例發現 >=15 項 (' + bad.findings.length + ')');
const badRules = new Set(bad.findings.map(f => f.rule));
['lang','title','zoom-lock','h1','heading-order','img-alt-missing','img-alt-filename',
 'placeholder-label','button-name','link-vague','duplicate-id','tabindex','aria-ref',
 'aria-role','iframe-title','table-header','video-captions','autoplay','blank-rel',
 'focus-outline','motion'].forEach(r => ok(badRules.has(r), '問題範例捉到 ' + r));
ok(good.findings.filter(f => f.severity === 'critical' || f.severity === 'major').length === 0,
  '良好範例冇嚴重/主要問題');
ok(bad.passes.length + new Set(bad.findings.map(f => f.rule)).size === AC.RULES.length,
  '通過+失敗規則數 = 全部規則');

/* 個別規則 */
function rules(html) { return new Set(AC.checkHTML(html).findings.map(f => f.rule)); }
ok(rules('<html lang="en"><head><title>t</title></head><body><main><h1>x</h1>' +
  '<label for="a">名</label><input id="a"></main></body></html>').has('input-label') === false,
  '有 label 唔誤報');
ok(rules('<html lang="en"><head><title>t</title></head><body><main><h1>x</h1>' +
  '<img src="a.jpg" alt=""></main></body></html>').has('img-alt-missing') === false,
  '裝飾圖 alt="" 唔誤報');
ok(rules('<p style="color:#999;background-color:#fff">x</p>').has('contrast-inline'),
  'inline 低對比被捉');
ok(!rules('<p style="color:#000;background-color:#fff">x</p>').has('contrast-inline'),
  'inline 高對比唔誤報');
ok(rules('<button style="width:16px;height:16px">x</button>').has('target-small'), '細目標被捉');
ok(rules('<p style="font-size:10px">x</p>').has('font-small'), '細字被捉');
ok(rules('<style>.a{color:#999;background-color:#fff}</style><p class="a">x</p>').has('contrast-css'),
  'CSS 規則低對比被捉');
ok(!rules('<style>.a{color:#000;background:#fff}</style><p class="a">x</p>').has('contrast-css'),
  'CSS 規則高對比唔誤報');
ok(!rules('<style>.a{color:#999}</style><p class="a">x</p>').has('contrast-css'),
  'CSS 只有文字色唔估背景、唔誤報');
ok(rules('<style>.a{font-size:10px}</style><p class="a">x</p>').has('font-small'),
  'CSS 細字被捉');
ok(badRules.has('contrast-css') && badRules.has('font-small'), '問題範例捉到 CSS 對比同細字');
ok(!rules(AC.SAMPLE_GOOD).has('contrast-css'), '良好範例 CSS 對比唔誤報');

/* 安全：script 唔執行、證據 escape */
global.__pwned = false;
const evil = AC.checkHTML('<html><body><script>global.__pwned=true</' + 'script>' +
  '<img src=x onerror="global.__pwned=true"></body></html>');
ok(global.__pwned === false, '被檢 script/onerror 冇執行');
ok(AC.escapeHTML('<img src=x onerror="a">') === '&lt;img src=x onerror=&quot;a&quot;&gt;',
  'escapeHTML 正確');
ok(evil.findings.every(f => !/<script/.test(f.evidence)), '證據唔含可執行 script 標籤原文以外內容');

/* 對比計算 */
ok(AC.contrastRatio('#000000', '#ffffff') === 21, '黑白對比 21:1');
ok(AC.contrastRatio('#ffffff', '#ffffff') === 1, '白白對比 1:1');
ok(Math.abs(AC.contrastRatio('#767676', '#ffffff') - 4.54) < 0.05, '#767676 對白約 4.54:1');
ok(AC.contrastVerdict(4.5).aaNormal === true && AC.contrastVerdict(4.49).aaNormal === false,
  'AA 正文門檻 4.5');
ok(AC.contrastRatio('rgb(0,0,0)', 'white') === 21, 'rgb()/命名色可解析');
ok(AC.contrastRatio('not-a-color', '#fff') === null, '無效顏色回 null 唔亂估');

/* 三語 keys 對齊 + 每條規則三語齊全 */
const langs = I18N.LANGS;
const base = Object.keys(I18N.dict['zh-Hant']).sort();
langs.forEach(l => {
  assert.deepStrictEqual(Object.keys(I18N.dict[l]).sort(), base, l + ' keys 對齊');
  n++; console.log('ok -', l, 'keys 對齊 (' + base.length + ')');
});
AC.RULES.forEach(([id]) => langs.forEach(l => {
  assert(I18N.dict[l]['rule_' + id + '_title'], l + ' ' + id + ' title');
  assert(I18N.dict[l]['rule_' + id + '_fix'], l + ' ' + id + ' fix');
}));
n++; console.log('ok - 全部', AC.RULES.length, '條規則三語標題+建議齊全');
I18N.MANUAL.forEach(id => langs.forEach(l =>
  assert(I18N.dict[l]['manual_' + id], l + ' manual ' + id)));
n++; console.log('ok - 人手清單三語齊全');

/* 匯出格式 */
const t = I18N.dict['zh-Hant'];
const md = AC.reportMarkdown(bad, t, [{ id: 'keyboard', done: true }]);
ok(md.includes('# ') && md.includes('WCAG') && md.includes('[x]'), 'Markdown 報告格式');
ok(md.includes('唔係正式 WCAG 認證') || md.includes(t.disclaimer.slice(0, 10)), '報告含非認證聲明');
const csv = AC.reportCSV(bad, t);
ok(csv.split('\n').length === bad.findings.length + 1, 'CSV 行數正確');
ok(csv.startsWith('severity,rule,wcag'), 'CSV 表頭正確');
const json = JSON.stringify({ result: bad });
ok(JSON.parse(json).result.score === bad.score, 'JSON 可序列化');

/* 計分透明 + 上限 */
const many = AC.checkHTML('<html><body>' + '<img src="x.png">'.repeat(50) + '</body></html>');
ok(many.score > 0, '同一規則扣分有上限，唔會一項扣爆 (' + many.score + ')');
ok(/critical=8/.test(bad.formula), '計分公式公開');

/* 檔案齊全 + 冇廣告/追蹤器/密鑰 */
const root = path.join(__dirname, '..');
['index.html','styles.css','app.js','checker.js','i18n.js','manifest.webmanifest','sw.js',
 'version.json','icon.svg','LICENSE','README.md','README.zh-CN.md','README.en.md',
 'CHANGELOG.md','docs/產品比較.md'].forEach(f =>
  ok(fs.existsSync(path.join(root, f)), '檔案存在 ' + f));
const allCode = ['index.html','app.js','checker.js','i18n.js','styles.css','sw.js']
  .map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('\n');
ok(!/googletagmanager|google-analytics|adsbygoogle|facebook\.net|hotjar|mixpanel/i.test(allCode),
  '冇廣告/追蹤器');
ok(!/(api[_-]?key|secret|password)\s*[:=]\s*['"][^'"]{8,}['"]/i.test(allCode), '冇硬編碼密鑰');
ok(JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8')).version === AC.VERSION,
  'version.json 與引擎版本一致');
ok(fs.readFileSync(path.join(root, 'LICENSE'), 'utf8').includes('MIT License'), 'MIT LICENSE');

console.log('\n全部 ' + n + ' 項測試通過 ✅');
