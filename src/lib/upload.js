import { post } from './api.js';

/**
 * Upload a file straight to Cloudinary with a server-signed request.
 * kind: 'media' | 'snap' | 'avatar'   resourceType: 'image' | 'video' (audio = video)
 */
export async function uploadFile(file, { kind, resourceType, onProgress, signal } = {}) {
  const sig = await post('/upload/sign', { kind });
  const form = new FormData();
  form.append('file', file);
  form.append('api_key', sig.apiKey);
  form.append('timestamp', String(sig.timestamp));
  form.append('signature', sig.signature);
  form.append('folder', sig.folder);
  if (sig.type) form.append('type', sig.type);

  const data = await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `https://api.cloudinary.com/v1_1/${sig.cloudName}/${resourceType}/upload`);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () => {
      let body = {};
      try { body = JSON.parse(xhr.responseText); } catch { /* ignore */ }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body);
      else reject(new Error(body?.error?.message || `Upload failed (${xhr.status})`));
    };
    xhr.onerror = () => reject(new Error('Upload failed. Check your connection.'));
    xhr.onabort = () => reject(new DOMException('Aborted', 'AbortError'));
    signal?.addEventListener('abort', () => xhr.abort());
    xhr.send(form);
  });

  return {
    publicId: data.public_id,
    resourceType: data.resource_type,
    url: data.secure_url,
    width: data.width,
    height: data.height,
    duration: data.duration,
    bytes: data.bytes,
    format: data.format,
  };
}
