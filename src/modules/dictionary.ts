import { App, getFrontMatterInfo, TFile } from 'obsidian';
import type { CoherenceSettings } from '../types';

export interface Dictionary {name: string; content: string; notePath?: string}
export type DictionaryKind = 'categories' | 'aliases';

export function libraryPaths(settings: CoherenceSettings) {
    return new Set([...settings.categorizerDictionaries, ...settings.censorDictionaries].flatMap(d => d.notePath ? [d.notePath] : []));
}

export function parseLibrary(text: string, kind: DictionaryKind) {
    const categories = new Map<string, string>();
    const aliases: {variants: string[]; alias: string}[] = [];
    const start = getFrontMatterInfo(text).contentStart;
    const offset = text.slice(0, start).split('\n').length;
    for (const [i, raw] of text.slice(start).split('\n').entries()) {
        const line = raw.trim().replace(/^[-*+]\s+/, '').trim();
        if (!line || /^#{1,6}(?:\s|$)/.test(line) || (kind === 'aliases' && line.startsWith('#'))) continue;
        if (kind === 'categories') {
            const [label, ...rest] = line.split(';');
            const name = label.trim();
            if (!name || /[\\|[\]]|^(`{3}|~{3})/.test(name) || name.split('/').some(p => !p.trim() || /^\.{1,2}$/.test(p.trim()))) {
                throw new Error(`Invalid category on line ${i + offset}. Use Category; optional description.`);
            }
            categories.set(name, rest.join(';').trim());
        } else {
            const parts = line.split('=');
            const variants = parts[0].split(',').map(v => v.trim());
            if (parts.length !== 2 || !parts[1].trim() || variants.some(v => !v)) {
                throw new Error(`Invalid mapping on line ${i + offset}. Use Name, Variant = Alias.`);
            }
            aliases.push({variants, alias: parts[1].trim()});
        }
    }
    if (!categories.size && !aliases.length) throw new Error('The dictionary contains no entries.');
    return {categories, aliases};
}

export async function loadLibrary(app: App, dictionary: Dictionary | undefined, kind: DictionaryKind) {
    if (!dictionary) throw new Error('Select a dictionary first.');
    if (!dictionary.notePath) return parseLibrary(dictionary.content, kind);
    const file = app.vault.getAbstractFileByPath(dictionary.notePath);
    if (!(file instanceof TFile) || file.extension !== 'md') throw new Error('Dictionary note missing. Select it again in settings.');
    return parseLibrary(await app.vault.read(file), kind);
}
