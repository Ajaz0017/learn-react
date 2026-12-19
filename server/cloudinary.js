import { v2 as cloudinary } from 'cloudinary';
import { fail } from './http.js';

let configured = false;
export function getCloudinary() {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    fail(503, 'Media uploads are not configured (Cloudinary env vars missing)');
  }
  if (!configured) {
    cloudinary.config({
      cloud_name: CLOUDINARY_CLOUD_NAME,
      api_key: CLOUDINARY_API_KEY,
      api_secret: CLOUDINARY_API_SECRET,
      secure: true,
    });
    configured = true;
  }
  return cloudinary;
}

export const userFolder = (userId) => `couplechat/u${userId}`;

export async function destroyMedia(publicId, resourceType, type = 'upload') {
  try {
    await getCloudinary().uploader.destroy(publicId, { resource_type: resourceType, type, invalidate: true });
  } catch (err) {
    console.error('Cloudinary destroy failed:', err?.message || err);
  }
}

/**
 * Private (authenticated) media can only be fetched through signed URLs, and a signature covers
 * one exact size/format, so the server pre-signs every variant the app shows.
 * Old public uploads are returned unchanged (the client derives their variants itself).
 */
export function withSignedUrls(meta, messageType) {
  if (!meta?.private || !meta.publicId) return meta;
  let cloudinary;
  try { cloudinary = getCloudinary(); } catch { return { ...meta, url: null }; }
  const isImage = meta.resourceType === 'image';
  const isAudio = messageType === 'audio'; // voice notes are stored as Cloudinary "video"
  const sign = (raw, format) =>
    cloudinary.url(meta.publicId, {
      resource_type: meta.resourceType,
      type: 'authenticated',
      sign_url: true,
      secure: true,
      ...(format ? { format } : {}),
      ...(raw ? { transformation: [{ raw_transformation: raw }] } : {}),
    });
  const { url: _ignored, ...rest } = meta;
  if (isImage) {
    const fmt = meta.format || 'jpg';
    return {
      ...rest,
      url: sign(null, fmt),
      urls: {
        w400: sign('f_auto,q_auto,c_limit,w_400', fmt),
        w640: sign('f_auto,q_auto,c_limit,w_640', fmt),
        w960: sign('f_auto,q_auto,c_limit,w_960', fmt),
        blur: sign('f_auto,q_1,w_24,e_blur:400', fmt),
        full: sign('f_auto,q_auto:good,c_limit,w_2400', fmt),
        download: sign('fl_attachment', fmt),
      },
    };
  }
  if (isAudio) {
    return { ...rest, url: sign(null, meta.format || 'webm'), urls: { audio: sign(null, 'mp3') } };
  }
  return {
    ...rest,
    url: sign(null, meta.format || 'mp4'),
    urls: {
      video: sign('q_auto,vc_auto', 'mp4'),
      poster: sign('so_0,f_auto,q_auto,c_limit,w_700', 'jpg'),
      posterLarge: sign('so_0,f_auto,q_auto,c_limit,w_1280', 'jpg'),
      download: sign('fl_attachment', meta.format || 'mp4'),
    },
  };
}
