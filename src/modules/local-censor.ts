import { App, getFrontMatterInfo, normalizePath, TFile } from 'obsidian';
import { AIConnectionSettings, createAIService } from './ai-service';

export function localCensorService(settings: AIConnectionSettings) {
    const endpoint = settings.aiProvider === 'unsloth' || settings.aiProvider === 'openai-compatible' ? settings.openaiBaseUrl : settings.ollamaUrl;
    const url = new URL(endpoint);
    if (!['http:', 'https:'].includes(url.protocol) || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
        || url.username || url.password || url.search || url.hash) {
        throw new Error('Local rewrite requires a localhost or loopback server in AI connection.');
    }
    return createAIService(settings);
}

export function checkModel(model: string) {
    if (!model.trim() || /(?:[-:]cloud(?:$|:)|^cloud\/)/i.test(model)) throw new Error('Choose a locally hosted model.');
}

export function localRewrite(app: App, settings: AIConnectionSettings, model: string, prompt: string) {
    const ai = localCensorService(settings);
    checkModel(model);
    if (!prompt.trim()) throw new Error('Enter a rewrite prompt.');
    return async (file: TFile, signal: AbortSignal) => {
        const text = await app.vault.read(file);
        const body = text.slice(getFrontMatterInfo(text).contentStart).trim();
        if (!body) throw new Error('The note has no body.');
        // Use the cancellable transport so a redirect cannot forward private text.
        const result = await ai.generate(model.trim(), body, {system: prompt, think: false}, signal);
        const cleaned = result.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
        const output = cleaned.slice(getFrontMatterInfo(cleaned).contentStart).trim();
        if (!output || /<\/?think>/i.test(output)) throw new Error('The model returned no usable rewrite.');
        signal.throwIfAborted();
        const folder = normalizePath(`${file.parent?.path ?? ''}/Censored`);
        if (!await app.vault.adapter.exists(folder)) await app.vault.createFolder(folder);
        // The original filename may itself identify someone.
        let i = 1;
        let path = normalizePath(`${folder}/Rewrite ${i}.md`);
        while (await app.vault.adapter.exists(path)) path = normalizePath(`${folder}/Rewrite ${++i}.md`);
        signal.throwIfAborted();
        await app.vault.create(path, output + '\n');
        return path;
    };
}
