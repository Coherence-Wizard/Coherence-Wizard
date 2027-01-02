import { Platform } from 'obsidian';

// The desktop client uses cancellable requests and does not follow redirects.
export function requestFor(url: URL): typeof import('http').request {
    if (Platform.isDesktop) {
        // eslint-disable-next-line @typescript-eslint/no-require-imports -- Keep synchronous Node imports inside the desktop guard.
        const transport = (url.protocol === 'https:' ? require('https') : require('http')) as typeof import('http');
        return transport.request;
    }
    throw new Error('Desktop transport is unavailable on mobile.');
}
