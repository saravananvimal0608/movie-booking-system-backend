import express from 'express'
import authMiddleware from '../middleware/auth.js'
import superAdminMiddleware from '../middleware/superAdminMiddleware.js'
import upload from '../middleware/upload.js'
import { createBanner, getAllBanners, getBannerById, updateBanner, deleteBanner } from '../controllers/bannerController.js'

const router = express.Router()

router.post('/add', authMiddleware, superAdminMiddleware, upload.array('images', 10), createBanner)
router.get('/all', getAllBanners)
router.get('/:id', authMiddleware, superAdminMiddleware, getBannerById)
router.put('/update/:id', authMiddleware, superAdminMiddleware, upload.array('images', 10), updateBanner)
router.delete('/delete/:id', authMiddleware, superAdminMiddleware, deleteBanner)

export default router
