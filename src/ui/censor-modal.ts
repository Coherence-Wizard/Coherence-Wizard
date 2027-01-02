import { App, Modal, Setting, TFile, TFolder, Notice } from 'obsidian';
import { CensorService } from '../modules/censor';
import { libraryPaths, loadLibrary } from '../modules/dictionary';
import { localRewrite } from '../modules/local-censor';
import { CoherenceSettings } from '../types';
import { modelPicker } from './model-picker';

export class CensorModal extends Modal {
    private service: CensorService;
    private dictionaryText = '';
    private direction: 'forward' | 'reverse' | 'ai' = 'forward';
    private useMasking = false;
    private sentenceLevel = false;
    private recursive: boolean;
    private selectedDictionaryName: string;
    private model: string;
    private prompt: string;
    private run?: AbortController;

    constructor(app: App, private settings: CoherenceSettings, private fileOrFolder?: TFile | TFolder) {
        super(app);
        this.service = new CensorService(app);
        this.selectedDictionaryName = settings.censorActiveDictionary;
        this.dictionaryText = this.dictionary?.content ?? '';
        this.recursive = settings.censorRecursive;
        this.model = settings.censorModel || settings.summarizerModel;
        this.prompt = settings.censorPrompt;
    }

    private get dictionary() {
        return this.settings.censorDictionaries.find(d => d.name === this.selectedDictionaryName);
    }

    onOpen() {
        const { contentEl: root, fileOrFolder: target } = this;
        root.empty();
        new Setting(root).setName('Censor and alias').setHeading();
        if (!target) { root.createEl('p', {text: 'Choose a note or folder first.'}); return; }
        root.createEl('p', {text: `Target: ${target.path}`});
        new Setting(root).setName('Method').addDropdown(d => d
            .addOption('forward','Replace or mask dictionary terms')
            .addOption('reverse','Reverse aliases')
            .addOption('ai','Local AI rewrite')
            .setValue(this.direction).onChange(value => {
                this.direction = value as typeof this.direction;
                this.onOpen();
            }));

        if (this.direction === 'ai') {
            root.createEl('p', {text: 'Uses the local server in AI connection without a dictionary. Choose a model that runs on this computer. Copies are saved as numbered notes in Censored without original filenames or frontmatter. Review for missed details before sharing.'});
            modelPicker(root, this.settings, 'Local rewrite model', this.model, value => { this.model = value; }, true);
            new Setting(root).setName('Rewrite prompt').setDesc('Changes here apply to this run. Edit the default in the plugin settings.')
                .addTextArea(t => {
                    t.inputEl.rows = 8;
                    t.inputEl.addClass('coherence-w-100');
                    t.setValue(this.prompt).onChange(value => this.prompt = value);
                });
        } else {
            if (this.direction === 'forward') {
                new Setting(root).setName('Use masking').setDesc('Hide terms with the replacement character.')
                    .addToggle(t => t.setValue(this.useMasking).onChange(v => { this.useMasking = v; this.onOpen(); }));
                if (this.useMasking) new Setting(root).setName('Mask entire sentences')
                    .addToggle(t => t.setValue(this.sentenceLevel).onChange(v => this.sentenceLevel = v));
            }
            new Setting(root).setName('Dictionary').addDropdown(d => {
                this.settings.censorDictionaries.forEach(dict => { d.addOption(dict.name, dict.name); });
                d.setValue(this.selectedDictionaryName).onChange(value => {
                    this.selectedDictionaryName = value;
                    this.dictionaryText = this.dictionary?.content ?? '';
                    this.onOpen();
                });
            });
            if (this.dictionary?.notePath) root.createEl('p', {text: `Reading mappings from ${this.dictionary.notePath}`});
            else new Setting(root).setName('Dictionary content').setDesc('One mapping per line. Changes here apply to this run.')
                .addTextArea(t => {
                    t.inputEl.rows = 10;
                    t.inputEl.addClass('coherence-w-100');
                    t.setValue(this.dictionaryText).setPlaceholder('Name, variant = alias').onChange(v => this.dictionaryText = v);
                });
        }
        if (target instanceof TFolder) new Setting(root).setName('Include subfolders')
            .addToggle(t => t.setValue(this.recursive).onChange(v => this.recursive = v));
        new Setting(root).addButton(b => b.setButtonText(this.direction === 'ai' ? 'Create rewritten copies' : 'Process').setCta()
            .onClick(async () => {
                if (this.run) return;
                this.run = new AbortController();
                try { await this.process(target, this.run.signal); }
                catch (e) {
                    if (!this.run.signal.aborted) { new Notice(String(e)); this.onOpen(); }
                } finally { this.run = undefined; }
            }));
    }

    private async process(target: TFolder | TFile, signal: AbortSignal) {
        const {direction, settings, contentEl: root} = this;
        const excluded = libraryPaths(settings);
        const files: TFile[] = [];
        const collect = (item: TFolder | TFile) => {
            if (item instanceof TFile) {
                if (item.extension === 'md' && !excluded.has(item.path)) files.push(item);
                return;
            }
            for (const child of item.children) {
                if (child instanceof TFile || (this.recursive && child instanceof TFolder && child.name !== 'Censored')) collect(child);
            }
        };
        collect(target);
        if (!files.length) throw new Error('No eligible Markdown notes. Dictionary notes are excluded.');
        const rewrite = direction === 'ai' ? localRewrite(this.app, settings, this.model, this.prompt) : undefined;
        const dict = this.dictionary;
        const selected = dict?.notePath ? dict : {name: this.selectedDictionaryName, content: this.dictionaryText};
        root.empty();
        const progress = root.createEl('p', {text: 'Preparing…'});
        new Setting(root).addButton(b => b.setButtonText('Stop').onClick(() => this.close()));
        const mappings = rewrite ? [] : (await loadLibrary(this.app, selected, 'aliases')).aliases;
        const suffix = direction === 'reverse' ? '_reversed' : settings.censorSuffix;
        const errors: string[] = [];
        let processed = 0;
        for (const [i, file] of files.entries()) {
            if (signal.aborted) return;
            progress.setText(`Processing ${i + 1} of ${files.length} · ${file.path}`);
            try {
                if (rewrite) {
                    const path = await rewrite(file, signal);
                    root.createEl('p', {text: `${file.path} → ${path}`});
                } else if (direction !== 'ai') {
                    await this.service.processFile(file, mappings, direction, this.useMasking,
                        this.sentenceLevel, settings.censorOutputMode, suffix, settings.censorReplacementChar);
                }
                processed++;
            } catch (e) {
                if (signal.aborted) return;
                errors.push(`${file.path} · ${String(e)}`);
            }
        }
        progress.setText(`Processed ${processed} of ${files.length}. Errors: ${errors.length}.`);
        for (const message of errors) root.createEl('p', {text: message, cls: 'error-text'});
        if (!errors.length && !rewrite) { new Notice(progress.textContent ?? 'Finished'); this.close(); }
        else root.querySelector('button')?.setText('Close');
    }

    onClose() {
        this.run?.abort();
        this.contentEl.empty();
    }
}
