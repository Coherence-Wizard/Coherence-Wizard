import { App, Modal, Setting, Notice, TFile, TFolder } from 'obsidian';
import { WisdomService } from '../modules/wisdom';
import { AIService, createAIService } from '../modules/ai-service';
import { CoherenceSettings } from '../types';

export class WisdomModal extends Modal {
    service: WisdomService;
    ollama: AIService;
    target: TFile | TFolder | null = null;

    // Settings
    selectedModel: string;
    mode: 'safe' | 'generalized';
    prompt: string;
    recursive = false;

    models: string[] = [];

    constructor(app: App, settings: CoherenceSettings, target?: TFile | TFolder) {
        super(app);
        this.ollama = createAIService(settings);
        this.service = new WisdomService(app.vault, this.ollama);
        this.target = target ?? this.app.workspace.getActiveFile();

        // Load defaults from settings
        this.selectedModel = settings.wisdomModel;
        this.mode = settings.wisdomMode;
        this.prompt = settings.wisdomPrompt;
        this.recursive = settings.wisdomRecursive;
    }

    async onOpen() {
        const { contentEl } = this;
        contentEl.empty();
        new Setting(contentEl).setName('Distill · extract wisdom').setHeading();
        contentEl.createEl('p', { text: 'Loading models...' });

        try {
            this.models = await this.ollama.listModels();
        } catch {
            contentEl.createEl('p', { text: 'Failed to load models.', cls: 'error-text' });
        }

        this.display();
    }

    display() {
        const { contentEl } = this;
        contentEl.empty();
        new Setting(contentEl).setName('Distill · extract wisdom').setHeading();

        if (this.target) {
            const type = this.target instanceof TFile ? 'File' : 'Folder';
            contentEl.createEl('p', { text: `Target: ${this.target.name} (${type})` });
        } else {
            contentEl.createEl('p', { text: 'No file or folder selected.', cls: 'error-text' });
            return;
        }

        // Model Selection
        new Setting(contentEl)
            .setName('Model')
            .addDropdown(drop => {
                this.models.forEach(m => {drop.addOption(m, m)});
                drop.setValue(this.selectedModel);
                drop.onChange(value => this.selectedModel = value);
            });

        // Mode Selection#

        const desc = 'Generalized (AI rewrite) or safe (copy as-is)';

        new Setting(contentEl)
            .setName('Mode')
            .setDesc(desc)
            .addDropdown(drop => drop
                .addOption('generalized', 'Generalized (AI)')
                .addOption('safe', 'Safe (copy only)')
                .setValue(this.mode)
                .onChange(value => this.mode = value as 'safe' | 'generalized'));

        if (this.target instanceof TFolder) {
            new Setting(contentEl)
                .setName('Recursive')
                .setDesc('Include notes in subfolders. Off by default.')
                .addToggle(toggle => toggle.setValue(this.recursive).onChange(value => this.recursive = value));
        }

        // Action
        new Setting(contentEl)
            .addButton(btn => btn
                .setButtonText('Extract wisdom')
                .setCta()
                .onClick(() => {
                    void (async () => {
                        btn.setButtonText('Processing...').setDisabled(true);
                        try {
                            if (this.target instanceof TFile) {
                                // Single File
                                const result = await this.service.processFile(
                                    this.target,
                                    this.selectedModel,
                                    this.mode,
                                    this.prompt
                                );
                                new Notice(result);
                            } else if (this.target instanceof TFolder) {
                                // Folder
                                const result = await this.service.processFolder(
                                    this.target.path,
                                    this.selectedModel,
                                    this.mode,
                                    this.prompt,
                                    this.recursive
                                );
                                new Notice(`Batch Complete: ${result.processed} processed, ${result.skipped} skipped, ${result.errors} errors.`);
                            }
                            this.close();
                        } catch {
                            new Notice('Error during extraction.');
                            btn.setButtonText('Extract wisdom').setDisabled(false);
                        }
                    })();
                }));
    }

    onClose() {
        const { contentEl } = this;
        contentEl.empty();
    }
}
