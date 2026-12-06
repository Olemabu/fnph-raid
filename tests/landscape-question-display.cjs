const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');

test('landscape flight shows the stem without repeated instructions or the timetable banner',()=>{
 const shell=read('src/shell.html'),raid=read('src/raid.js');
 assert.match(raid,/flightQuestionOnly',!!\(R\.flight&&R\.flight\.enabled\(\)\)/);
 const flightOnly= shell.slice(shell.indexOf('#play.sideControls.flightQuestionOnly #qbar'),shell.indexOf('#play.sideControls .gbar'));
 for(const id of ['qChip','qSource','qRunTopic','qChain'])assert.ok(flightOnly.includes('#'+id),id+' is hidden in flight-only question view');
 assert.match(flightOnly,/display:none!important/);
 assert.match(shell,/#play\.sideControls\.flightQuestionOnly \.eta\{display:none!important\}/);
});

test('landscape flight background draws a moving perspective grid and fast near-field streaks',()=>{
 const flight=read('src/flight.js');
 assert.match(flight,/const vanishX=.*phase=\(travel\/1850\)%1/);
 assert.match(flight,/for\(let band=0;band<14;band\+\+\)/);
 assert.match(flight,/for\(let streak=0;streak<24;streak\+\+\)/);
});

test('Burton MCQ parses a specific historical explanation for every distractor',()=>{
 const source=read('src/raid.js'),context={window:{FNPH_DECK:''}};
 vm.createContext(context);
 vm.runInContext(source.slice(source.indexOf('function hash('),source.indexOf('{const bh=hash(window.FNPH_DECK)')),context);
 const parsed=context.parseDeck(read('src/deck.txt'));
 const item=parsed.rooms.flatMap(r=>r.items).find(x=>x.prompt.includes("'The Anatomy of Melancholy' (1621)"));
 assert.ok(item);assert.equal(item.answer,'Robert Burton');
 for(const option of ['Thomas Willis','William Harvey','Thomas Sydenham','John Locke'])assert.match(item.why[option],/.{20,}/);
 assert.equal(Object.keys(item.why).length,4);
});
