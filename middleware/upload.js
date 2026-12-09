import multer from 'multer';
import { CloudinaryStorage } from 'multer-storage-cloudinary';
import cloudinary from '../config/cloudinary.js';

const storage = new CloudinaryStorage({
    cloudinary,
    params: {
        folder: 'ticket-booking',
        allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'avif'],
    },
});

const upload = multer({ storage });

export default upload;
