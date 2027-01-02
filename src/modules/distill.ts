import { App, getFrontMatterInfo, normalizePath, TFile, TFolder } from 'obsidian';
import { createAIService } from './ai-service';
import type { CoherenceSettings } from '../types';

export interface DistillOptions {
    mode: CoherenceSettings['distillMode'];
    recursive: boolean;
    multiStage: boolean;
    output: CoherenceSettings['generalizerOutputMode'];
    suffix: string;
    link: boolean;
}

function fill(template: string, text: string) {
    return template.includes('{text}') ? template.replaceAll('{text}', () => text) : template + '\n\n' + text;
}

export class DistillService {
    private ollama: ReturnType<typeof createAIService>;
    private settings: CoherenceSettings;

    constructor(private app: App, settings: CoherenceSettings) {
        this.settings = {...settings};
        this.ollama = createAIService(settings);
    }

    async processFile(file: TFile, options: DistillOptions) {
        const { vault } = this.app;
        const settings = this.settings;
        const content = await vault.read(file);
        const start = getFrontMatterInfo(content).contentStart;
        let body = content.slice(start);
        if (!body.trim()) return false;
        if (options.mode !== 'copy') {
            const template = options.mode === 'wisdom' ? settings.generalizerWisdomPrompt : settings.generalizerPrompt;
            if (!settings.summarizerModel.trim() || !template.trim()) throw new Error('Choose a shared model and a prompt first.');
            const generate = async (prompt: string) => {
                const result = await this.ollama.generate(settings.summarizerModel, fill(prompt, body), {
                    system: settings.generalizerSystemPrompt,
                    num_predict: settings.generalizerMaxTokens,
                    repeat_penalty: settings.generalizerRepeatPenalty
                });
                const text = result.replace(/<\/end_of_turn>/g, '').trim();
                if (!text) throw new Error('The model returned no text.');
                return text;
            };
            if (options.multiStage) body = await generate(settings.generalizerIntermediatePrompt);
            body = await generate(template);
        }
        const source = options.link ? '\n\nSource: ' + this.app.fileManager.generateMarkdownLink(file, '') + '\n' : '';
        const parent = file.parent?.path === '/' ? '' : file.parent?.path ?? '';
        const folder = options.output === 'folder' ? normalizePath(parent + '/Generalized') : parent;
        if (folder && !await vault.adapter.exists(folder)) await vault.createFolder(folder);
        const base = normalizePath(folder + '/' + file.basename + options.suffix);
        let path = base + '.md';
        for (let n = 2; await vault.adapter.exists(path); n++) path = base + '-' + n + '.md';
        await vault.create(path, content.slice(0, start) + body + source);
        return true;
    }

    async run(target: TFile | TFolder, options: DistillOptions) {
        if (!options.suffix.trim() || /[\\/:*?"<>|]/.test(options.suffix)) throw new Error('Choose a valid filename suffix.');
        const files: TFile[] = [];
        const collect = (folder: TFolder) => {
            for (const child of folder.children) {
                if (child instanceof TFile && child.extension === 'md' && !child.basename.endsWith(options.suffix)) files.push(child);
                else if (options.recursive && child instanceof TFolder && child.name !== 'Generalized') collect(child);
            }
        };
        if (target instanceof TFile) files.push(target);
        else collect(target);
        let processed = 0;
        const errors: string[] = [];
        for (const file of files) {
            try { if (await this.processFile(file, options)) processed++; }
            catch (e) { errors.push(file.path + ' · ' + String(e)); }
        }
        return {processed, skipped: files.length - processed - errors.length, errors};
    }
}
