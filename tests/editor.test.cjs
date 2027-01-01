const {test} = require('node:test');
const assert = require('node:assert/strict');
const {editNote, DEFAULT_PROMPT, split, budget, SizeError} = require('../features/editor/edit');
const settings = {protectedSpellings:'Examplee', context:4096, output:450, prompt:DEFAULT_PROMPT};
const signal = new AbortController().signal;

test('frontmatter and fenced code stay outside the model, inline syntax and CRLF round-trip',async () => {
  const source = '\uFEFF---\r\ntitle: teh\r\n---\r\nTeh [[teh|typo]] -- ![[teh.png]] and `teh()` #teh.\r\n````js\r\n```\r\nteh\r\n````\r\nTeh end.\r\n';
  const calls = [];
  const result = await editNote(source, settings, async (_,s) => { calls.push(s); return s.replaceAll('Teh','The'); }, signal);
  assert.equal(result,source.replaceAll('Teh','The'));
  assert.equal(calls.length,2); assert.ok(calls.every(s=>!s.includes('teh')));
});
test('long notes fit input and output budgets, retain original boundaries and Unicode',async () => {
  const text = ('🪶 草稿 one sentence. Another paragraph.\n\n' + 'x'.repeat(625) + '\n').repeat(7);
  const {input,output,prompt} = budget(settings);
  const calls = [];
  assert.equal(await editNote(text,settings,async (sys,s,cap) => {calls.push(s); assert.equal(sys,prompt);assert.equal(cap,output);assert.ok(Buffer.byteLength(s)<=input);return s;},signal),text);
  assert.ok(calls.length>12); assert.equal(split(text,77).join(''),text);
  assert.ok(split('🪶'.repeat(75),15).every(s=>s.isWellFormed()));
});
test('truncated generation retries smaller independent chunks without writing a partial note',async () => {
  const text='Teh note is brief. '.repeat(24); let fails=0;
  const output=await editNote(text,settings,async (_,s)=>{if(s.length>105){fails++;throw new SizeError('limit');}return s.replaceAll('Teh','The');},signal);
  assert.ok(fails>0); assert.equal(output,text.replaceAll('Teh','The'));
});
test('protected syntax corruption, empty results, cancellation and excessive prompt are rejected',async () => {

  await assert.rejects(editNote('Test',settings,async ()=>' ',signal),/empty/);
  await assert.rejects(editNote('Test',settings,async ()=>'---\nadded: true\n---\nTest',signal),/delimiter/);
  assert.throws(()=>budget({...settings,prompt:'x'.repeat(4050)}),/too little/);
  const stop = new AbortController();let calls=0;
  await assert.rejects(editNote('note '.repeat(500),settings,async (_,s)=>{calls++;stop.abort();return s;},stop.signal),{name:'AbortError'});
  assert.equal(calls,1);
});
test('malformed YAML, opaque bodies and single or repeated markers are preserved',async () => {
  for (const source of ['---\ntitle: open\ntext','```dataview\nLIST\n','  \n','[[a]]','⟪K0⟫'])
    assert.equal(await editNote(source,settings,async ()=>{throw Error('unexpected inference');},signal),source);
});
test('short input can recover when actual context is smaller than the requested output reservation',async () => {
  const caps=[];
  const output=await editNote('Teh note.',settings,async (_,s,cap)=>{
    caps.push(cap); if(cap>100) throw new SizeError('context too small');
    return s.replace('Teh','The');
  },signal);
  assert.equal(output,'The note.'); assert.deepEqual(caps,[450,64]);
});

test('commentary about a heading is discarded while a valid callout copyedit is kept', async () => {
  const note = '---\r\ntags: [example]\r\n---\r\n\r\n# Groom Blessing\r\n\r\n> [!NOTE]\r\n> - What do Iadmire about the way he loves?\r\n';
  let retained = 0;
  const respond = async (_, text) => text.startsWith('#')
    ? 'The user has provided a very short message: "' + text + '". This appears to be a heading or title. Let me think about what the user might want.'
    : text.replace('Iadmire', 'I admire');
  const edited = await editNote(note, settings, respond, signal, undefined, () => { retained++; });
  assert.equal(edited, note.replace('Iadmire', 'I admire'));
  assert.equal(retained, 1);
});

test('plain commentary and oversized additions are detected even without a heading or think tags', async () => {
  const note = 'A quiet evening.';
  for (const reply of [
    'Here is the edited version: A quiet evening.',
    'A quiet evening. We decided to gather all our friends and celebrate the changing of the seasons together.'
  ]) {
    let retained = 0;
    assert.equal(await editNote(note, settings, async () => reply, signal, undefined, () => { retained++; }), note);
    assert.equal(retained, 1);
  }
});

test('legitimate heading corrections, authored meta language and paragraph breaks still pass', async () => {
  for (const [original, edited] of [
    ['# Groom Blessng', '# Groom Blessing'],
    ['The system prompt says teh same thing.', 'The system prompt says the same thing.'],
    ['It was late. We left.', 'It was late.\n\nWe left.']
  ]) {
    assert.equal(await editNote(original, settings, async () => edited, signal, undefined, () => { throw Error('Unexpected rejection'); }), edited);
  }
});

test('configured exceptions preserve names and dash forms while normal spelling corrections still work', async () => {
  const note = "Examplee's co-op note - teh one -- says EXAMPLEE’s original – and — stays. Example agrees.";
  const edited = await editNote(note, settings, async (_, body) => {
    assert.doesNotMatch(body, /examplee|[-–—]/iu);
    assert.match(body, /Example agrees/);
    return body.replace('teh','the');
  }, signal);
  assert.equal(edited, note.replace('teh','the'));
});

test('custom spellings match literal words and phrases with Unicode boundaries before chunking', async () => {
  const custom = {...settings, protectedSpellings:'Examplee\nExamplee Ann\nC++\nRenée\nA.B'};
  const note = 'Examplee Ann uses C++ with RENÉE and A.B, unlike A0B or Exampleendra. '.repeat(14);
  let calls = 0;
  const result = await editNote(note, custom, async (_, body) => {
    calls++;
    assert.doesNotMatch(body,/\bAnn\b|C\+\+|RENÉE|A\.B/);
    return body.replaceAll('A0B', 'A1B').replaceAll('Exampleendra','Melisandra');
  }, signal);
  assert.ok(calls > 1);
  assert.equal(result,note.replaceAll('A0B','A1B').replaceAll('Exampleendra','Melisandra'));
});

test('a new em dash retains only the offending passage, even when an existing em dash is present', async () => {
  const note = 'Examplee - add this, please — today.\n> [!NOTE]\nTeh next part.';
  let retained = 0;
  const result = await editNote(note, settings, async (_, body) => body.replace(',','—').replace('Teh','The'),
    signal, undefined, () => { retained++; });
  assert.equal(result,note.replace('Teh','The'));
  assert.equal(retained,1);
});

test('an empty spelling list and disabled dash preference honor explicit opt-outs', async () => {
  const prefs = {...settings, protectedSpellings:'', preserveDashes:false};
  const note='Examplee - here.';
  assert.equal(await editNote(note,prefs,async (_,body)=>body.replace('Examplee','Example').replace('-','—'),signal),'Example — here.');
});

test('retries just the damaged passage twice and preserves valid edits on exhaustion', async () => {
  for (const recover of [true, false]) {
    let attempts = 0, retained = 0;
    const source = 'Teh [[Page]].\n> [!NOTE]- Title\n> Teh rest.';
    const result = await editNote(source, settings, async (_, text) => {
      if (text.includes('⟪') && (++attempts < 3 || !recover)) return 'The page.';
      return text.replace('Teh','The');
    }, signal, undefined, () => retained++);
    assert.equal(attempts, 3);
    assert.equal(retained, 0);
    assert.equal(result, source.replace('Teh rest','The rest').replace('Teh [[', 'The [['));
  }
});
test('callout headers, quote nesting, blank lines and new paragraphs retain their prefixes', async () => {
  const note = '> [!NOTE]- Title\r\n> ### Heading\r\n>\r\n> > [!tip]+ Nested\r\n> > Teh sentence. Next.';
  const result = await editNote(note, settings, async (_,text) => {
    assert.equal(text, 'Teh sentence. Next.');
    return 'The sentence.\n\nNext.';
  }, signal);
  assert.equal(result, note.replace('Teh sentence. Next.', 'The sentence.\r\n> > \r\n> > Next.'));
});

test('marker-free recovery keeps adjacent protected values, whitespace and unaffected edits', async () => {
  const source = '> [!NOTE]\r\n> Teh [[Teh|label]]--Examplee and teh end.\r\n';
  const seen = [];
  const result = await editNote(source, settings, async (_, text) => {
    seen.push(text);
    if (text.includes('⟪')) return 'Corrupt.';
    if (text === 'Teh') return '⟪K99⟫';
    return text.replace('teh','the');
  }, signal);
  assert.deepEqual(seen.slice(3), ['Teh', 'and teh end.']);
  assert.equal(result, source.replace('teh end.', 'the end.'));
});
