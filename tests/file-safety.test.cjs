const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildSync } = require('esbuild');
const vm = require('node:vm');
const path = require('node:path');
class TFile { constructor(path) { this.path = path; this.name = path.split('/').pop(); this.basename = this.name.replace(/\.[^.]+$/, ''); this.extension = 'md'; this.stat = { ctime: 1 }; } }
class TFolder { constructor(path) { this.path = path; this.name = path.split('/').pop(); this.children = []; } }
function load(name) {
 const code = buildSync({ entryPoints: [path.join(__dirname, `../src/modules/${name}.ts`)], bundle: true, write: false, platform: 'node', format: 'cjs', external: ['obsidian'] }).outputFiles[0].text;
 const exports = {};
 const context = { URL, AbortController, Buffer, module: { exports }, exports, require: id => { if (id === 'http' || id === 'https') return require(id); assert.equal(id, 'obsidian'); return { Platform:{isDesktop:true}, TFile, TFolder,
 getAllTags: cache => [...(cache.tags || []), ...(cache.frontmatter?.tags || [])],
 getFrontMatterInfo: text => ({contentStart: text.match(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/)?.[0].length || 0}),
 normalizePath: p => p.replace(/^\/+|\/+$/g, ''), Notice: class {} }; } };
 vm.runInNewContext(code, context);
 return context.module.exports;
}
function fixture() {
 const source = new TFolder('source'), target = new TFolder('target');
 const entries = new Map([[source.path, source], [target.path, target]]), moves = [], trashed = [];
 function add(parent, name) { const f = new TFile(`${parent.path}/${name}`); f.parent = parent; parent.children.push(f); entries.set(f.path, f); return f; }
 const app = { vault: { getAbstractFileByPath: p => entries.get(p), createFolder: async p => entries.set(p, new TFolder(p)) }, fileManager: { renameFile: async (f,p) => { assert.ok(!entries.has(p)); entries.delete(f.path); f.parent.children.splice(f.parent.children.indexOf(f),1); f.path=p; entries.set(p,f); moves.push(p); }, trashFile: async f => { trashed.push(f.path); entries.delete(f.path); } } };
 return {source,target,entries,moves,trashed,add,app};
}
test('smart move preserves collisions and moves every member of a live children array', async () => {
 const f=fixture(); f.add(f.source,'one.md'); f.add(f.source,'two.md'); const original=f.add(f.target,'one.md');
 await new (load('smart-move').SmartMoveService)(f.app).moveFiles(f.source,'target');
 assert.deepEqual(f.moves,['target/one 1.md','target/two.md']); assert.equal(f.entries.get('target/one.md'),original); assert.equal(f.trashed.length,0);
});
test('smart move rejects self and nested destinations before mutations', async () => {
 for (const dest of ['source','source/subfolder']) { const f=fixture(); await assert.rejects(new (load('smart-move').SmartMoveService)(f.app).moveFiles(f.source,dest),/outside/); assert.equal(f.moves.length,0); }
});
test('failed merged output leaves all source notes untrashed', async () => {
 const f=fixture(), files=[f.add(f.source,'one.md'),f.add(f.source,'two.md')];
 f.app.vault.create=async()=>{throw new Error('disk full');};
 await assert.rejects(new (load('chrono-merge').ChronoMergeService)(f.app).mergeGroup(files,'merged',true,'content'),/disk full/); assert.deepEqual(f.trashed,[]);
});
test('successful merge saves output before trashing source notes', async () => {
 const f=fixture(), files=[f.add(f.source,'one.md'),f.add(f.source,'two.md')], events=[];
 f.app.vault.create=async()=>{events.push('save');}; f.app.fileManager.trashFile=async()=>{events.push('trash');};
 await new (load('chrono-merge').ChronoMergeService)(f.app).mergeGroup(files,'merged',true,'content');
 assert.deepEqual(events,['save','trash','trash']);
});

test('smart move leaves nested folders untouched by default and includes them only on opt-in', async () => {
 for (const recursive of [undefined, true]) {
  const f = fixture(); f.add(f.source, 'top.md');
  const nested = new TFolder('source/nested'); nested.parent = f.source;
  f.source.children.push(nested); f.entries.set(nested.path, nested); f.add(nested, 'deep.md');
  await new (load('smart-move').SmartMoveService)(f.app).moveFiles(f.source, 'target', recursive);
  assert.deepEqual(f.moves, recursive ? ['target/top.md', 'target/nested'] : ['target/top.md']);
  assert.equal(f.source.children.includes(nested), !recursive);
 }
});

test('distill processes immediate notes by default and nested notes only on opt-in', async () => {
 for (const recursive of [undefined, true]) {
  const f = fixture(); const top = f.add(f.source, 'top.md');
  const nested = new TFolder('source/nested'); f.source.children.push(nested); f.entries.set(nested.path, nested);
  const deep = f.add(nested, 'deep.md'); const processed = [];
  const service = new (load('distill').DistillService)(f.app, {});
  service.processFile = async file => { processed.push(file.path); return 'Created'; };
  const result = await service.run(f.source, {mode:'copy', suffix:'_safe', recursive});
  assert.deepEqual(processed, recursive ? [top.path, deep.path] : [top.path]);
  assert.equal(result.processed, recursive ? 2 : 1);
 }
});

test('combine respects tag boundaries, one/any/all, optional subtags, sorting and recursion', async () => {
 const f=fixture(), sub=new TFolder('source/sub');
 f.source.children.push(sub);
 const a=f.add(f.source,'A.md'), b=f.add(f.source,'B.md'), c=f.add(sub,'C.md'), d=f.add(f.source,'D.md');
 const metadata=new Map([
  [a,{tags:['#Book/part'],frontmatter:{tags:['draft'],date:'2026-05-20',chapter:12}}],
  [b,{tags:['#book'],frontmatter:{date:'2026-04-01',chapter:2}}],
  [c,{tags:['#book/part/one','#draft']}],
  [d,{tags:['#bookcase']}]
 ]);
 f.app.metadataCache={getFileCache:file=>metadata.get(file)};
 const s=new (load('concatonizer').ConcatonizerService)(f.app);
 const defaults={mode:'one',tags:'#book',nested:true,sort:'name',descending:false,property:'date'};
 const paths=(opts,recursive=true)=>Array.from(s.plan(f.source,'new',recursive,{...defaults,...opts}).rows,r=>r.file.basename).join('');
 assert.equal(paths({}),'ABC');
 assert.equal(paths({nested:false}),'B');
 assert.equal(paths({mode:'all',tags:'book, #Draft'}),'AC');
 assert.equal(paths({mode:'any',tags:'draft bookcase'}),'ACD');
 assert.equal(paths({sort:'property'}),'BAC');
 assert.equal(paths({sort:'property',descending:true}),'ABC');
 assert.equal(paths({sort:'property',property:'chapter'}),'BAC');
 assert.equal(paths({mode:'off',descending:true},false),'DBA');
 assert.throws(()=>paths({tags:''}),/at least one/);
 const writes=[];
 f.app.vault.adapter={exists:async p=>f.entries.has(p)};
 f.app.vault.read=async file=>'---\ntags: [book]\n---\n'+file.basename;
 f.app.vault.create=async (p,text)=>writes.push([p,text]);
 await s.combine(f.source,'new',true,true,false,{...defaults,sort:'property'});
 assert.deepEqual(writes,[['source/new.md','B\n\nA\n\nC\n']]);
 await assert.rejects(s.combine(f.source,'A.md',true,true,false,defaults),/already exists/);
 assert.equal(writes.length,1);
});

test('linked dictionaries reread Markdown, validate syntax and exclude libraries', async () => {
 const f=fixture(), file=f.add(f.source,'Library.md');
 const {loadLibrary,libraryPaths}=load('dictionary');
 let text='---\ntags: [notes]\n---\n# Heading\n- Travel; Trips\nWork';
 f.app.vault.read=async()=>text;
 const dict={notePath:file.path,content:'unused'};
 assert.equal((await loadLibrary(f.app,dict,'categories')).categories.get('Travel'),'Trips');
 text='First, Second = Alias';
 const result=await loadLibrary(f.app,dict,'aliases');
 assert.equal(result.aliases[0].variants.join('/'),'First/Second');
 text='missing equals';
 await assert.rejects(loadLibrary(f.app,dict,'aliases'),/line 1/);
 text='../unsafe';
 await assert.rejects(loadLibrary(f.app,dict,'categories'),/line 1/);
 const excluded=libraryPaths({categorizerDictionaries:[dict],censorDictionaries:[]});
 const service=new (load('categorizer').CategorizerService)(f.app,{});
 assert.equal((await service.processFolder('source',{excluded},false)).processed,0);
 f.entries.delete(file.path);
 await assert.rejects(loadLibrary(f.app,dict,'categories'),/missing/);
});

test('local rewrite rejects remote endpoints and cloud models, removes metadata and preserves existing copies', async t => {
 const {localRewrite}=load('local-censor');
 const f=fixture(), file=f.add(f.source,'Private title.md');
 assert.throws(()=>localRewrite(f.app,{aiProvider:'ollama',ollamaUrl:'https://example.org'},'test','edit'),/loopback/);
 assert.throws(()=>localRewrite(f.app,{aiProvider:'ollama',ollamaUrl:'http://localhost:11434'},'model:cloud','edit'),/locally/);
 const http=require('node:http');let request;
 const server=http.createServer((req,res)=>{
   let data=''; req.on('data',chunk=>data+=chunk);req.on('end',()=>{
    request=JSON.parse(data);
    res.end(JSON.stringify({response:'<think>private</think>\n---\nsource: old\n---\nA person took a walk.'}));
   });
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>server.close());
 const writes=[];
 f.app.vault.adapter={exists:async p=>p==='source/Censored'||p.endsWith('Rewrite 1.md')};
 f.app.vault.read=async()=>'---\nprivate: metadata\n---\nExample took a walk.';
 f.app.vault.create=async(p,body)=>writes.push([p,body]);
 const run=localRewrite(f.app,{aiProvider:'ollama',ollamaUrl:'http://127.0.0.1:'+server.address().port},'local-model','custom instructions');
 await run(file,new AbortController().signal);
 assert.equal(request.system,'custom instructions');assert.equal(request.model,'local-model');
 assert.equal(request.prompt,'Example took a walk.');
 assert.deepEqual(writes,[['source/Censored/Rewrite 2.md','A person took a walk.\n']]);
});

test('distill runs shared wisdom prompt, generalize and copy on the same output path rules', async()=>{
 const f=fixture(), file=f.add(f.source,'test.md'), calls=[],writes=[];
 f.app.vault.adapter={exists:async p=>p.endsWith('Generalized') || writes.some(w=>w.path===p)};
 f.app.vault.read=async()=>'---\nyear: 2026\n---\nMy original body';
 f.app.vault.create=async(path,text)=>writes.push({path,text});
 const service=new (load('distill').DistillService)(f.app,{summarizerModel:'shared',generalizerWisdomPrompt:'Wisdom {text}',generalizerPrompt:'General {text}'});
 service.ollama.generate=async (model,prompt)=>{calls.push([model,prompt]);return 'Result';};
 for(const mode of ['wisdom','generalize','copy'])await service.run(file,{mode,suffix:'_output',output:'folder'});
 assert.deepEqual(calls,[['shared','Wisdom My original body'],['shared','General My original body']]);
 assert.equal(writes.length,3);
 assert.equal(writes[2].path,'source/Generalized/test_output-3.md');
 assert.equal(writes[2].text,await f.app.vault.read(file));
});
