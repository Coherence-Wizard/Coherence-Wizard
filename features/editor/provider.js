const http = require('node:http');
const https = require('node:https');
const {SizeError} = require('./edit');

const PROVIDERS = {
  ollama: {name: 'Ollama', base: 'http://127.0.0.1:11434'},
  unsloth: {name: 'Unsloth Studio', base: 'http://127.0.0.1:8888/v1'},
  lmstudio: {name: 'LM Studio', base: 'http://127.0.0.1:1234/v1'},
  compatible: {name: 'OpenAI-compatible', base: 'http://127.0.0.1:8080/v1'}
};

function request(url, payload, key, signal) {
  // Node transport supports cancellation without requiring CORS changes on local servers.
  const transport = url.protocol === 'https:' ? https : http;
  const data = payload === undefined ? null : JSON.stringify(payload);
  return new Promise((resolve, reject) => {
    const req = transport.request(url, {
      method: data === null ? 'GET' : 'POST', signal,
      headers: {accept: 'application/json', ...(data === null ? {} : {'Content-Type': 'application/json'}),
        ...(key ? {Authorization: 'Bearer ' + key} : {})}
    }, res => {
      const chunks = [];
      let length = 0;
      res.on('data', chunk => {
        length += chunk.length;
        if (length > 16 * 1024 * 1024) req.destroy(Error('Model server response exceeded 16 MiB.'));
        else chunks.push(chunk);
      });
      res.on('error', reject);
      res.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8');
        let value;
        try { value = JSON.parse(body); } catch { /* Some servers return plain text errors. */ }
        if (res.statusCode < 200 || res.statusCode >= 300 || value?.error) {
          const detail = value?.error?.message || value?.error || value?.detail || body;
          const description = String(typeof detail === 'object' ? JSON.stringify(detail) : detail);
          const msg = 'HTTP ' + res.statusCode + ' · ' + (key ? description.split(key).join('[redacted]') : description).slice(0, 500);
          const overflow = res.statusCode === 413 || /context.{0,30}(exceed|length|too (?:long|large)|overflow|limit)|exceed.{0,30}context|prompt.{0,20}too (?:long|large)|n_ctx|input.{0,25}too long/i.test(msg);
          reject(overflow ? new SizeError(msg) : Error(msg));
        } else if (value === undefined) reject(Error('The server returned invalid JSON. Check the API base URL.'));
        else resolve(value);
      });
    });
    req.setTimeout(600000, () => req.destroy(Error('The server did not respond for 10 minutes.')));
    req.on('error', reject);
    req.end(data);
  });
}

function client(config, key = '') {
  const parsed = new URL(config.base.trim());
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.search || parsed.hash)
    throw Error('Use an HTTP or HTTPS API base URL without credentials, a query or a fragment.');
  const base = parsed.href.replace(/\/+$/, '');
  const native = base.replace(/\/(?:api|v1)$/, '');
  const api = config.provider === 'ollama' ? native + '/api' : base;
  const call = (url, data, signal) => request(new URL(url), data, key, signal);
  const model = config.model.trim();
  return {
    async models(signal) {
      const ollama = config.provider === 'ollama';
      const data = await call(api + (ollama ? '/tags' : '/models'), undefined, signal);
      const entries = ollama ? data.models : data.data;
      if (!Array.isArray(entries)) throw Error('This endpoint did not return a model list. Check the provider and API base URL.');
      return [...new Set(entries.map(m => ollama ? m.name : m.id).filter(Boolean))].sort();
    },
    async generate(system, content, output, signal) {
      const messages = [{role:'system', content:system}, {role:'user', content}];
      const ollama = config.provider === 'ollama';
      const params = ollama ? {options: {num_ctx:config.context, num_predict:output, temperature:config.temperature, top_p:config.topP}} :
        {max_tokens:output, temperature:config.temperature, top_p:config.topP};
      if (config.disableThinking && ollama) params.think = false;
      if (config.disableThinking && config.provider === 'unsloth') params.enable_thinking = false;
      const data = await call(api + (ollama ? '/chat' : '/chat/completions'), {model, messages, stream:false, ...params}, signal);
      const reason = ollama ? data.done_reason : data.choices?.[0]?.finish_reason;
      if (reason === 'length' || reason === 'max_tokens') throw new SizeError('The model reached its output limit.', 'output');
      if (reason && reason !== 'stop') throw Error('Generation ended with ' + reason + '.');
      const text = ollama ? data.message?.content : data.choices?.[0]?.message?.content;
      if (typeof text !== 'string') throw Error('The server returned no assistant message.');
      return text;
    },
    async unload(signal) {
      if (!model) throw Error('Choose a model first.');
      if (config.provider === 'ollama') {
        const result = await call(api + '/generate', {model, keep_alive:0, stream:false}, signal);
        if (result.done !== true || (result.done_reason && result.done_reason !== 'unload')) throw Error('Ollama did not confirm unloading.');
      } else if (config.provider === 'unsloth') {
        const result = await call(native + '/api/inference/unload', {model_path:model}, signal);
        if (result.status !== 'unloaded') throw Error('Unsloth did not confirm unloading: ' + String(result.status || result.detail || 'unknown status'));
      } else if (config.provider === 'lmstudio') {
        const {models} = await call(native + '/api/v1/models', undefined, signal);
        const instances = (models || []).flatMap(m => (m.loaded_instances || []).map(i => ({key:m.key, id:i.id})));
        const exact = instances.find(i => i.id === model);
        const matches = instances.filter(i => i.key === model);
        if (!exact && matches.length !== 1) throw Error(matches.length ? 'Multiple instances are loaded. Set the exact instance ID in settings.' : 'No loaded LM Studio instance matched ' + model + '.');
        const id = (exact || matches[0]).id;
        const result = await call(native + '/api/v1/models/unload', {instance_id:id}, signal);
        if (result.instance_id !== id) throw Error('LM Studio did not confirm unloading this instance.');
      } else throw Error('This server uses the generic OpenAI API. Unload the model in its server controls.');
    }
  };
}
module.exports = {PROVIDERS, client};
