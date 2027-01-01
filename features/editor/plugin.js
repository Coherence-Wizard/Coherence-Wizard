const {Plugin, PluginSettingTab, ItemView, Modal, Notice, Setting, SecretComponent, TFolder, MarkdownView} = require('obsidian');
const {diffWordsWithSpace} = require('diff');
const {DEFAULT_PROMPT, DEFAULT_SPELLINGS, budget, editNote} = require('./edit');
const {PROVIDERS, client} = require('./provider');
const VIEW = 'coherence-local-note-editor-review';
const DEFAULTS = {provider:'ollama', base:PROVIDERS.ollama.base, model:'', secret:'', prompt:DEFAULT_PROMPT, protectedSpellings:DEFAULT_SPELLINGS, preserveDashes:true, context:8192, output:2048, temperature:0.15, topP:0.9, recursive:false, disableThinking:true};
const names = {review:'Review', unchanged:'Unchanged', accepted:'Applied', skipped:'Dismissed', error:'Failed', conflict:'Changed since review', saving:'Saving'};
function button(parent, label, action, cls) {
  const b = parent.createEl('button', {text:label, cls});
  b.addEventListener('click', () => Promise.resolve().then(action).catch(e => new Notice(e.message)));
  return b;
}
function markdownFiles(folder, recursive) {
  const files = [];
  const pending = [folder];
  while (pending.length) for (const f of pending.pop().children) {
    if (f instanceof TFolder) { if (recursive) pending.push(f); }
    else if (f.extension?.toLowerCase() === 'md') files.push(f);
  }
  return files.sort((a,b) => a.path.localeCompare(b.path));
}
class LocalNoteEditor extends require('../storage').FeatureStorage {
  constructor(host) { super(host, 'local-note-editor'); }
  async onload() {
    this.settings = {...DEFAULTS, ...await this.loadData()};
    this.rows = []; this.phase = 'Ready'; this.total = 0; this.detail = ''; this.folder = '';
    this.host.registerView(VIEW, leaf => new ReviewView(leaf, this));

    this.host.addCommand({id:'show-review', name:'Open batch review', callback:() => this.show()});
    this.host.addCommand({id:'review-next', name:'Review next proposed edit', checkCallback:checking => {
      const row = this.rows.find(r => r.state === 'review');
      if (!row || this.bulk) return false;
      if (!checking) new ReviewDiff(this.app,this,row).open();
      return true;
    }});
  }
  display(root) { new Options(this.app, this, root).display(); }
  edit(folder) { this.start(folder).catch(e => new Notice(e.message)); }
  onunload() { this.run?.abort(); this.unloader?.abort(); }
  redraw() { for (const leaf of this.app.workspace.getLeavesOfType(VIEW)) leaf.view.render?.(); }
  async show() {
    let leaf = this.app.workspace.getLeavesOfType(VIEW)[0];
    if (!leaf) {
      leaf = this.app.workspace.getRightLeaf(false);
      if (!leaf) throw Error('Could not open the right sidebar.');
      await leaf.setViewState({type:VIEW, active:true});
    }
    await this.app.workspace.revealLeaf(leaf);
    return leaf;
  }
  connect(settings) {
    const key = settings.secret && this.app.secretStorage.getSecret(settings.secret);
    if (settings.secret && !key) throw Error('The selected API key is missing in Obsidian Secret storage.');
    return client(settings, key);
  }
  async start(folder) {
    await this.show();
    if (this.run || this.unloader || this.bulk) throw Error('Wait for the current operation to finish.');
    if (this.rows.some(r => r.state === 'review' || r.state === 'saving')) throw Error('Apply or dismiss the pending proposals before starting another folder.');
    const settings = {...this.settings};
    if (!settings.model.trim()) throw Error('Choose a model in Settings → Coherence Wizard → Local Note Editor first.');
    if (!settings.prompt.trim()) throw Error('Enter an editing prompt in settings.');
    budget(settings);
    const api = this.connect(settings);
    const files = markdownFiles(folder, settings.recursive);
    this.rows = []; this.total = files.length; this.folder = folder.path || this.app.vault.getName();
    this.phase = files.length ? 'Editing' : 'No Markdown notes'; this.detail = ''; this.unloadStatus = '';
    if (!files.length) { this.redraw(); return; }
    this.last = settings;
    const run = this.run = new AbortController();
    this.redraw();
    try {
      for (const file of files) {
        if (run.signal.aborted) break;
        this.current = file.path; this.detail = 'Reading note'; this.redraw();
        const row = {file, path:file.path};
        try {
          const original = await this.app.vault.read(file);
          let retained = 0;
          const edited = await editNote(original, settings, api.generate, run.signal, (n,total,retry) => {
            this.detail = 'Chunk ' + n + ' of ' + total + (retry ? ' · Marker retry ' + retry + ' of 2' : ''); this.redraw();
          }, () => { retained++; });
          run.signal.throwIfAborted();
          if (retained) row.warning = 'Kept the original wording in ' + retained + (retained === 1 ? ' passage' : ' passages') + ' after validation.';
          if (original === edited) row.state = 'unchanged';
          else Object.assign(row, {state:'review', original, edited});
        } catch (error) {
          if (run.signal.aborted) break;
          Object.assign(row, {state:'error', message:error.message});
        }
        this.rows.push(row); this.redraw();
      }
    } finally {
      this.phase = run.signal.aborted ? 'Stopped' : 'Finished';
      this.run = null; this.current = this.detail = ''; this.redraw();
    }
  }
  stop() { if (this.run) { this.run.abort(); this.phase = 'Stopping'; this.redraw(); } }
  async unloadModel() {
    if (this.unloader) return;
    this.stop();
    const settings = this.last || {...this.settings};
    const ctrl = this.unloader = new AbortController();
    this.unloadStatus = 'Unloading ' + settings.model + '…'; this.redraw();
    try {
      await this.connect(settings).unload(ctrl.signal);
      this.unloadStatus = 'Unloaded ' + settings.model;
    } catch (e) { this.unloadStatus = e.message; }
    finally { this.unloader = null; this.redraw(); }
  }
  finish(row, state) {
    row.state = state; delete row.original; delete row.edited; this.redraw();
  }
  async apply(row) {
    if (row.state !== 'review') return;
    row.state = 'saving'; this.redraw();
    const stale = 'The note changed after generation. Run it again to get a fresh diff.';
    try {
      await this.app.vault.process(row.file, current => {
        if (this.app.vault.getAbstractFileByPath(row.path) !== row.file || current !== row.original) throw Error(stale);
        for (const leaf of this.app.workspace.getLeavesOfType('markdown')) {
          const v = leaf.view;
          if (v instanceof MarkdownView && v.file === row.file && v.editor && v.editor.getValue().replace(/\r\n/g,'\n') !== current.replace(/\r\n/g,'\n')) throw Error(stale);
        }
        return row.edited;
      });
      this.finish(row,'accepted');
    } catch (e) {
      row.message = e.message;
      this.finish(row, e.message === stale ? 'conflict' : 'error');
      new Notice(row.message);
    }
  }
  dismiss(row) { if (row.state === 'review') this.finish(row,'skipped'); }
  async all(action) {
    if (this.bulk) return;
    const pending = this.rows.filter(r => r.state === 'review');
    this.bulk = true; this.redraw();
    try { for (const r of pending) await this[action](r); }
    finally { this.bulk = false; this.redraw(); }
  }
}
class ReviewView extends ItemView {
  constructor(leaf, plugin) { super(leaf); this.plugin = plugin; this.page = 0; }
  getViewType() { return VIEW; }
  getDisplayText() { return 'Batch review'; }
  getIcon() { return 'list-checks'; }
  async onOpen() { this.render(); }
  render() {
    const p = this.plugin, root = this.contentEl;
    const scroll = root.scrollTop;
    root.empty(); root.addClass('lne-sidebar');
    root.createEl('h3',{text:'Batch review'});
    if (!p.folder) {
      root.createEl('p',{text:'Right-click a folder and choose “Batch edit notes with local AI” to start.'}); return;
    }
    const head = root.createDiv({cls:'lne-heading'});
    head.createEl('strong',{text:p.folder});
    head.createSpan({text:p.phase, cls:'lne-status'});
    root.createEl('progress',{attr:{value:String(p.rows.length), max:String(p.total || 1), 'aria-label':'Notes processed'}});
    root.createDiv({text:p.rows.length + ' of ' + p.total + ' notes processed', cls:'lne-muted'});
    if (p.current) {
      root.createDiv({text:p.current, cls:'lne-current'});
      root.createDiv({text:p.detail, cls:'lne-muted'});
    }
    const bar = root.createDiv({cls:'lne-actions'});
    button(bar,'Stop',() => p.stop()).disabled = !p.run || p.run.signal.aborted;
    button(bar,p.run ? 'Stop and unload' : 'Unload model',() => p.unloadModel()).disabled = !!p.unloader || !p.last;
    if (p.unloadStatus) root.createEl('p',{text:p.unloadStatus, cls:'lne-muted'});
    if (!p.rows.length) return;
    const count = p.rows.filter(r => r.state === 'review').length;
    root.createEl('h4',{text:count + (count === 1 ? ' proposal' : ' proposals') + ' to review'});
    if (count) {
      const actions = root.createDiv({cls:'lne-actions'});
      for (const [label, action] of [['Apply all','apply'], ['Dismiss all','dismiss']]) {
        button(actions,label,() => new Confirm(p.app,label,count,() => p.all(action)).open()).disabled = !!p.bulk || !!p.run;
      }
    }
    const pages = Math.ceil(p.rows.length / 30);
    this.page = Math.min(this.page, pages - 1);
    for (const row of p.rows.slice(this.page * 30, (this.page + 1) * 30)) {
      const line = root.createDiv({cls:'lne-row'});
      line.createDiv({text:row.path, cls:'lne-path'});
      if (row.state === 'review') button(line,'Review diff',() => new ReviewDiff(p.app,p,row).open());
      else line.createDiv({text:names[row.state],cls:'lne-muted'});
      if (row.message) line.createDiv({text:row.message, cls:'lne-error'});
      if (row.warning) line.createDiv({text:row.warning, cls:'lne-muted'});
    }
    if (pages > 1) {
      const nav = root.createDiv({cls:'lne-actions'});
      button(nav,'Previous',() => {this.page--; this.render();}).disabled = !this.page;
      nav.createSpan({text:(this.page+1) + ' / ' + pages});
      button(nav,'Next',() => {this.page++; this.render();}).disabled = this.page === pages-1;
    }
    root.scrollTop = scroll;
  }
}
class Confirm extends Modal {
  constructor(app,label,count,action) { super(app); Object.assign(this,{label,count,action}); }
  onOpen() {
    this.setTitle(this.label + ' ' + this.count + ' proposals?');
    const bar = this.contentEl.createDiv({cls:'lne-actions'});
    button(bar,'Cancel',() => this.close());
    button(bar,this.label,() => {this.close(); return this.action();},'mod-cta');
  }
}
class ReviewDiff extends Modal {
  constructor(app,plugin,row) {
    super(app);
    this.plugin = plugin;
    this.row = row;
    for (const [key, action] of [['a','apply'], ['d','dismiss']]) {
      this.scope.register([], key, event => {
        if (!event.repeat && !event.isComposing) this.decide(action).catch(e => new Notice(e.message));
        return false;
      });
    }
    for (const [key, distance] of [['ArrowDown',64], ['ArrowUp',-64]]) {
      this.scope.register([], key, () => {
        this.panel?.scrollBy(0, distance);
        return false;
      });
    }
  }
  async decide(action) {
    if (this.busy || this.row.state !== 'review') return;
    this.busy = true;
    try {
      const rows = this.plugin.rows;
      const index = rows.indexOf(this.row);
      await this.plugin[action](this.row);
      if (!this.modalEl.isConnected) return;
      const next = rows.slice(index + 1).find(r => r.state === 'review') || rows.find(r => r.state === 'review');
      if (!next) { this.close(); return; }
      this.row = next;
      this.render();
    } finally { this.busy = false; }
  }
  onOpen() { this.render(); }
  render() {
    this.contentEl.empty();
    const r = this.row;
    this.modalEl.addClass('lne-modal'); this.setTitle(r.path);
    if (r.state !== 'review') { this.contentEl.createEl('p',{text:names[r.state]}); return; }
    if (r.warning) this.contentEl.createEl('p',{text:r.warning, cls:'lne-muted'});
    const actions = this.contentEl.createDiv({cls:'lne-actions'});
    button(actions,'Apply (A)',() => this.decide('apply'),'mod-cta');
    button(actions,'Dismiss (D)',() => this.decide('dismiss'));
    const panel = this.panel = this.contentEl.createDiv({cls:'lne-diff', attr:{tabindex:'0', 'aria-label':'Proposed changes'}});
    panel.focus();
    const changes = diffWordsWithSpace(r.original, r.edited, {timeout:160, maxEditLength:4000});
    if (!changes) {
      for (const [title, body] of [['Original',r.original], ['Proposed',r.edited]]) {
        panel.createEl('h4',{text:title}); panel.createEl('pre',{text:body});
      }
    } else for (const c of changes) panel.createEl(c.added ? 'ins' : c.removed ? 'del' : 'span',{text:c.value});
  }
}
class Options {
  constructor(app, plugin, root) { this.app=app; this.plugin=plugin; this.containerEl=root; }
  display() {
    const root = this.containerEl, p = this.plugin, s = p.settings;
    root.empty(); root.addClass('lne-settings');
    const save = () => p.saveData(s);
    const field = (name, desc) => new Setting(root).setName(name).setDesc(desc);
    field('Provider','Each provider has its own connection settings.').addDropdown(d => {
      for (const [id,v] of Object.entries(PROVIDERS)) d.addOption(id,v.name);
      d.setValue(s.provider).onChange(async id => {
        s.profiles ??= {};
        s.profiles[s.provider] = {base:s.base, model:s.model, secret:s.secret};
        Object.assign(s,{provider:id,base:PROVIDERS[id].base,model:'',secret:''},s.profiles[id]);
        this.models = null; await save(); this.display();
      });
    });
    field('API base URL','Note text is sent to this address. Use the Ollama server root or the OpenAI-compatible API base (usually ending in /v1).')
      .addText(t => t.setValue(s.base).onChange(v => {s.base = v.trim(); this.models = null; return save();}));
    const auth = field('API key','Optional. Select a key from Obsidian Secret storage for this endpoint.');
    new SecretComponent(this.app, auth.controlEl).setValue(s.secret).onChange(id => {s.secret = id || ''; return save();});
    const model = field('Model','Use the exact served model ID, including any quantization suffix.');
    model.addText(t => t.setValue(s.model).setPlaceholder('Model ID').onChange(v => {s.model=v.trim(); return save();}));
    model.addButton(b => b.setButtonText('Fetch models').onClick(async () => {
      const provider = s.provider, base = s.base;
      b.setDisabled(true).setButtonText('Fetching…');
      try {
        const models = await p.connect(s).models(AbortSignal.timeout(20000));
        if (provider !== s.provider || base !== s.base) return;
        this.models = models;
        if (!models.length) new Notice('The server returned an empty model list.');
        this.display();
      } catch (e) { new Notice(e.message,8000); }
      finally { b.setDisabled(false).setButtonText('Fetch models'); }
    }));
    if (this.models?.length) field('Available models','Select a model to use for the next batch.').addDropdown(d => {
      d.addOption('','Choose a model…'); for (const id of this.models) d.addOption(id,id);
      d.setValue(this.models.includes(s.model) ? s.model : '').onChange(async id => {if (id) {s.model=id; await save(); this.display();}});
    });
    field('Editing prompt','Applied separately to every note or chunk.').addTextArea(t => {
      t.inputEl.rows = 5; t.setValue(s.prompt).onChange(v => {s.prompt=v; return save();});
    });
    field('Protected spellings','Enter one word or phrase per line. Matching ignores case and keeps the spelling and capitalization found in each note.').addTextArea(t => {
      t.inputEl.rows = 4; t.setValue(s.protectedSpellings).onChange(v => {s.protectedSpellings = v; return save();});
    });
    field('Preserve dashes','Keep existing hyphens and dashes, including --. If the model adds an em dash, keep the original passage.').addToggle(t =>
      t.setValue(s.preserveDashes).onChange(v => {s.preserveDashes = v; return save();}));
    const number = (name, desc, key, min, max, step) => field(name,desc).addText(t => {
      const el = t.inputEl;
      el.type='number'; el.min=String(min); el.max=String(max); el.step=String(step); t.setValue(String(s[key]));
      el.addEventListener('change', () => {
        if (!el.value || !el.validity.valid || !Number.isFinite(el.valueAsNumber)) {
          new Notice(name + ' must be between ' + min + ' and ' + max + '.'); el.value=String(s[key]); return;
        }
        s[key] = el.valueAsNumber; void save();
      });
    });
    number('Context window','Tokens. Match the loaded context on your server. Ollama also receives this value as num_ctx.','context',512,2097152,1);
    number('Maximum output','Token ceiling per chunk. Input space is reserved for the prompt and the rewritten text.','output',64,262144,1);
    number('Temperature','Lower values favor consistent copyedits.','temperature',0,2,0.01);
    number('Top P','Probability mass used for token sampling.','topP',0.01,1,0.01);
    if (['ollama','unsloth'].includes(s.provider)) field('Disable thinking','Request direct answers on models that support this option. Turn off if your server rejects it.').addToggle(t => t.setValue(s.disableThinking).onChange(v => {s.disableThinking=v; return save();}));
    field('Include subfolders','Include Markdown notes in folders beneath the one you right-click.').addToggle(t => t.setValue(s.recursive).onChange(v => {s.recursive=v; return save();}));
  }
}
module.exports = LocalNoteEditor;
