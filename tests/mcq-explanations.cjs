const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../src/raid.js'),'utf8');
const start=source.indexOf('function mcqTeaching(item){'),end=source.indexOf('function mixQueue(items){',start);
const context={esc:s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),noteHTML:lines=>(lines||[]).map(x=>'<p>'+String(x)+'</p>').join('')};
vm.createContext(context);vm.runInContext(source.slice(start,end),context);

test('failed MCQ explanation prefers the question teaching rationale and source label',()=>{
 const result=context.mcqTeaching({note:['Lithium toxicity becomes more likely above the therapeutic range.'],sourceLabel:'PQ2023 · WACP'});
 assert.equal(result.label,'Why this is the correct answer');
 assert.equal(result.lines[0],'Lithium toxicity becomes more likely above the therapeutic range.');
 assert.equal(result.source,'PQ2023 · WACP');
});
test('answer-key-only past questions fall back to concept teaching instead of boilerplate',()=>{
 const result=context.mcqTeaching({note:['WACP recall answer key supplied; this import did not include a separate rationale.'],sourceLabel:'PQ2020',concept:{note:['CAGE is a four-item alcohol screening questionnaire.']}});
 assert.equal(result.label,'Relevant teaching notes');
 assert.equal(result.lines[0],'CAGE is a four-item alcohol screening questionnaire.');
 assert.equal(result.source,'PQ2020');
});
test('missing rationale is stated plainly instead of showing generic filler',()=>{
 const result=context.mcqTeaching({note:[],concept:{note:[]},room:{note:[]}});
 assert.equal(result.label,'Explanation unavailable in the supplied source');
 assert.match(result.lines.join(' '),/does not include a teaching rationale/);
});
test('failed-MCQ card renders a prominent explanation and only authored distractor reasons',()=>{
 assert.match(source,/body\+=mcqTeachingHTML\(it\)/);
 assert.match(source,/opts\.filter\(o=>o!==it\.answer&&o!==picked&&it\.why&&it\.why\[o\]\)/);
});
