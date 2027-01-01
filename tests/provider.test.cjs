const {test} = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const {client} = require('../features/editor/provider');
const {SizeError} = require('../features/editor/edit');
async function server(t, route) {
  const s = http.createServer(async(req,res) => {const chunks=[]; for await(const c of req)chunks.push(c);const raw=Buffer.concat(chunks).toString(); route(req,res,raw && JSON.parse(raw));});
  await new Promise(r=>s.listen(0,'127.0.0.1',r));
  t.after(()=>{s.closeAllConnections();return new Promise(r=>s.close(r));});
  return 'http://127.0.0.1:'+s.address().port;
}
for(const provider of ['ollama','unsloth','lmstudio','compatible']) test(provider+' discovery, independent requests, auth and unload',async t=>{
  const calls=[];
  const base=await server(t,(req,res,data)=>{
    calls.push({path:req.url,data,auth:req.headers.authorization});
    const reply={
      '/api/tags':{models:[{name:'m'}]},'/v1/models':{data:[{id:'m'}]},
      '/api/chat':{message:{content:'Edited'},done_reason:'stop'},'/v1/chat/completions':{choices:[{message:{content:'Edited'},finish_reason:'stop'}]},
      '/api/generate':{done:true,done_reason:'unload'},'/api/inference/unload':{status:'unloaded'},
      '/api/v1/models':{models:[{key:'m',loaded_instances:[{id:'run-99'}]}]},'/api/v1/models/unload':{instance_id:'run-99'}
    }[req.url];res.end(JSON.stringify(reply));
  });
  const c=client({base:base+(provider==='ollama'?'':'/v1'),provider,model:'m',context:8192,temperature:0.1,topP:0.9,disableThinking:true},'dummy');
  assert.deepEqual(await c.models(),['m']);
  for (const body of ['first','second']) {
    assert.equal(await c.generate('prompt',body,256),'Edited');
    assert.deepEqual(calls.at(-1).data.messages,[{role:'system',content:'prompt'},{role:'user',content:body}]);
  }
  if(provider==='compatible')await assert.rejects(c.unload(),/server controls/);
  else {
    await c.unload(); const expected={ollama:{model:'m',keep_alive:0,stream:false},unsloth:{model_path:'m'},lmstudio:{instance_id:'run-99'}};
    assert.deepEqual(calls.at(-1).data,expected[provider]);
  }
  assert.ok(calls.every(c=>c.auth==='Bearer dummy'));
});
test('provider recognizes context overflow, output limit and in-flight stop',async t=>{
  let n=0;
  const base=await server(t,(req,res)=>{n++; if(n===1){res.statusCode=400;res.end(JSON.stringify({error:{message:'context length exceeded'}}));}else if(n===2)res.end(JSON.stringify({choices:[{finish_reason:'length',message:{content:'partial'}}]}));});
  const api=client({provider:'compatible',base:base+'/v1',model:'m'});
  for(let i=0;i<2;i++)await assert.rejects(api.generate('sys','text',100),SizeError);
  const stop = new AbortController();const pending=api.generate('sys','text',100,stop.signal);setTimeout(()=>stop.abort(),25);await assert.rejects(pending,{name:'AbortError'});
});
