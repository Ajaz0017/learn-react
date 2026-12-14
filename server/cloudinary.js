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
