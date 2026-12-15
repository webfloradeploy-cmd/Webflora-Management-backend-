import { v2 as cloudinary } from 'cloudinary';
import { CloudinaryStorage } from 'multer-storage-cloudinary';
import dotenv from 'dotenv';

dotenv.config();

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const storage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: {
    folder: 'activity_logs',
    allowed_formats: ['jpg', 'png', 'jpeg', 'webp'],
    transformation: [{ width: 1000, height: 1000, crop: 'limit' }],
  },
});

export const uploadPdfToCloudinary = async (pdfInput, filename = 'document.pdf', folder = 'webflora_documents') => {
  try {
    if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
      return null;
    }
    if (!pdfInput) return null;

    const base64 = Buffer.isBuffer(pdfInput)
      ? pdfInput.toString('base64')
      : String(pdfInput).replace(/^data:application\/pdf;base64,/, '');

    const cleanName = filename.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/\.pdf$/i, '');
    const publicId = `${cleanName}_${Date.now()}.pdf`;

    const result = await cloudinary.uploader.upload(`data:application/pdf;base64,${base64}`, {
      resource_type: 'raw',
      folder,
      public_id: publicId,
      overwrite: true
    });

    return result?.secure_url || null;
  } catch (error) {
    console.warn('[Cloudinary PDF Upload Warning]:', error.message);
    return null;
  }
};

export { cloudinary, storage };
