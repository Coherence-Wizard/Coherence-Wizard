import { App, Modal, Setting, Notice, TFolder, TFile } from 'obsidian';
import { ConcatonizerService, MergeOptions } from '../modules/concatonizer';
import { CoherenceSettings } from '../types';

export class ConcatonizerModal extends Modal {
    service: ConcatonizerService;
    recursive: boolean;
    stripYaml: boolean;
    outputName: string;
    includeFilename = true;
    options: MergeOptions = { mode: 'off', tags: '', nested: true, sort: 'name', property: 'date', descending: false };
    folder?: TFolder | null;

    constructor(app: App, settings: CoherenceSettings, target?: TFolder | TFile) {
        super(app);
        this.service = new ConcatonizerService(app);
        this.folder = target instanceof TFolder ? target : target?.parent;
        this.recursive = settings.concatonizerRecursive;
        this.stripYaml = settings.concatonizerStripYaml;
        const name = this.folder?.path === '/' ? 'Vault' : this.folder?.name;
        this.outputName = `${name || 'Notes'}${settings.concatonizerSuffix || '_combined'}.md`;
    }

    onOpen() {
        const {contentEl: root, folder, options} = this;
        root.empty();
        if (!folder) { root.createEl('p', {text: 'Select a folder first.'}); return; }
        new Setting(root).setName('Combine notes').setHeading();
        root.createEl('p', {text: `Folder: ${folder.path}. Originals stay in place. Choose a new output name.`});
        const invalidate = () => preview.empty();
        new Setting(root).setName('Output filename').addText(t => t.setValue(this.outputName).onChange(v => {this.outputName = v; invalidate();}));
        new Setting(root).setName('Include subfolders').addToggle(t => t.setValue(this.recursive).onChange(v => {this.recursive = v; invalidate();}));
        new Setting(root).setName('Filter by tags').setDesc('Checks inline tags and note properties.')
            .addDropdown(d => d.addOption('off','All notes').addOption('one','One tag').addOption('any','Any listed tag').addOption('all','All listed tags')
                .setValue(options.mode).onChange(v => { options.mode = v as MergeOptions['mode']; this.onOpen(); }));
        if (options.mode !== 'off') {
            new Setting(root).setName('Tags').setDesc('Separate tags with commas or spaces. The # is optional.')
                .addText(t => t.setPlaceholder('Writing, projects/book').setValue(options.tags).onChange(v => {options.tags = v; invalidate();}));
            new Setting(root).setName('Include subtags').setDesc('A search for #writing also matches #writing/drafts.')
                .addToggle(t => t.setValue(options.nested).onChange(v => {options.nested = v; invalidate();}));
        }
        new Setting(root).setName('Sort by').addDropdown(d => d.addOption('name','Alphabetical by note name').addOption('property','Note property')
            .setValue(options.sort).onChange(v => {options.sort = v as MergeOptions['sort']; this.onOpen();}));
        if (options.sort === 'property') new Setting(root).setName('Property name').setDesc('Use a date, number or text field. Missing values come last.')
            .addText(t => t.setValue(options.property).onChange(v => {options.property = v; invalidate();}));
        new Setting(root).setName('Descending order').addToggle(t => t.setValue(options.descending).onChange(v => {options.descending = v; invalidate();}));
        new Setting(root).setName('Strip YAML').setDesc('Remove frontmatter from the combined text.').addToggle(t => t.setValue(this.stripYaml).onChange(v => this.stripYaml = v));
        new Setting(root).setName('Include filenames as headings').addToggle(t => t.setValue(this.includeFilename).onChange(v => this.includeFilename = v));
        new Setting(root).addButton(b => b.setButtonText('Preview order').onClick(() => {
            preview.empty();
            try {
                const { rows } = this.service.plan(folder, this.outputName, this.recursive, options);
                preview.createEl('strong', {text: `${rows.length} matching notes`});
                const list = preview.createEl('ol');
                for (const {file, key} of rows) list.createEl('li', {text: options.sort === 'name' ? file.path : `${key || '(missing)'} · ${file.path}`});
            } catch (e) { new Notice(String(e)); }
        })).addButton(b => b.setButtonText('Combine notes').setCta().onClick(async () => {
            b.setDisabled(true);
            try {
                new Notice(await this.service.combine(folder, this.outputName, this.recursive, this.stripYaml, this.includeFilename, options));
                this.close();
            } catch (e) { new Notice(String(e)); b.setDisabled(false); }
        }));
        const preview = root.createDiv();
    }
    onClose() { this.contentEl.empty(); }
}
