import { App, FuzzySuggestModal, Notice, Setting, TFile } from 'obsidian';
import { Dictionary, DictionaryKind, loadLibrary } from '../modules/dictionary';

class LibraryPicker extends FuzzySuggestModal<TFile> {
    constructor(app: App, private choose: (file: TFile) => Promise<void>) {
        super(app);
        this.setPlaceholder('Find a dictionary note by name or path');
    }
    getItems() { return this.app.vault.getMarkdownFiles(); }
    getItemText(file: TFile) { return file.path; }
    onChooseItem(file: TFile) { void this.choose(file).catch(e => new Notice(String(e))); }
}

export function librarySetting(app: App, root: HTMLElement, dict: Dictionary, kind: DictionaryKind, update: () => Promise<void>) {
    const setting = new Setting(root).setName('Dictionary source')
        .setDesc(dict.notePath ? `Using ${dict.notePath}. The note is read again for each run.` : 'Use the text below or select a Markdown note with the same format. Your typed entries are kept.')
        .addButton(b => b.setButtonText('Choose note').onClick(() => {
            new LibraryPicker(app, async file => {
                const parsed = await loadLibrary(app, {...dict, notePath: file.path}, kind);
                dict.notePath = file.path;
                await update();
                new Notice(`Loaded ${parsed.categories.size + parsed.aliases.length} entries.`);
            }).open();
        }));
    if (dict.notePath) setting.addButton(b => b.setButtonText('Use typed entries').onClick(async () => {
        delete dict.notePath;
        await update();
    }));
}
