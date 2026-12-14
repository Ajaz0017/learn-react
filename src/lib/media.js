// Cloudinary delivery helpers: insert a transformation after "/upload/".
const tx = (url, t) => url.replace('/upload/', `/upload/${t}/`);
const withExt = (url, ext) => url.replace(/\.[a-z0-9]+$/i, `.${ext}`);

export const imageUrl = (m, w = 800) => tx(m.url, `f_auto,q_auto,c_limit,w_${w}`);
export const blurUrl = (m) => tx(m.url, 'f_auto,q_1,w_24,e_blur:400');
export const fullImageUrl = (m) => tx(m.url, 'f_auto,q_auto:good,c_limit,w_2400');
export const videoUrl = (m) => withExt(tx(m.url, 'q_auto,vc_auto'), 'mp4');
export const posterUrl = (m, w = 700) => withExt(tx(m.url, `so_0,f_auto,q_auto,c_limit,w_${w}`), 'jpg');
export const audioUrl = (m) => withExt(m.url, 'mp3');
export const downloadUrl = (m) => tx(m.url, 'fl_attachment');

/** Read width/height/duration of a local file before uploading it. */
export function probeFile(file) {
  const url = URL.createObjectURL(file);
  if (file.type.startsWith('image/')) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ url, width: img.naturalWidth, height: img.naturalHeight });
      img.onerror = () => resolve({ url });
      img.src = url;
    });
  }
  return new Promise((resolve) => {
    const el = document.createElement(file.type.startsWith('audio/') ? 'audio' : 'video');
    el.preload = 'metadata';
    el.muted = true;
    el.onloadedmetadata = () =>
      resolve({ url, width: el.videoWidth || undefined, height: el.videoHeight || undefined, duration: Number.isFinite(el.duration) ? el.duration : undefined });
    el.onerror = () => resolve({ url });
    el.src = url;
  });
}

/** Deterministic pseudo waveform for audio without recorded levels. */
export function fakeWave(seed, n = 36) {
  let x = Number(String(seed).replace(/\D/g, '').slice(-6)) || 7;
  return Array.from({ length: n }, () => {
    x = (x * 9301 + 49297) % 233280;
    return 0.25 + (x / 233280) * 0.75;
  });
}
