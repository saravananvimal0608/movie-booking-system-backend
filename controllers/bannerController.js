import Banner from '../models/bannerModel.js'

export const createBanner = async (req, res) => {
    try {
        const { link } = req.body
        const images = req.files?.map(file => file.path) || []

        if (images.length === 0) {
            return res.status(400).json({ message: "At least one banner image is required", success: false })
        }

        const banner = await Banner.create({ images, link: link || '' })

        return res.status(201).json({ message: "Banner created successfully", data: banner, success: true })
    } catch (error) {
        return res.status(500).json({ message: "Internal Server Error", error: error.message })
    }
}

export const getAllBanners = async (req, res) => {
    try {
        const banners = await Banner.find().sort({ createdAt: -1 })

        if (banners.length === 0) {
            return res.status(200).json({ message: "No banners found", data: [], success: true })
        }

        return res.status(200).json({ message: "Banners fetched successfully", data: banners, success: true })
    } catch (error) {
        return res.status(500).json({ message: "Internal Server Error", error: error.message })
    }
}

export const getBannerById = async (req, res) => {
    try {
        const banner = await Banner.findById(req.params.id)

        if (!banner) {
            return res.status(404).json({ message: "Banner not found", success: false })
        }

        return res.status(200).json({ message: "Banner fetched successfully", data: banner, success: true })
    } catch (error) {
        return res.status(500).json({ message: "Internal Server Error", error: error.message })
    }
}

export const updateBanner = async (req, res) => {
    try {
        const banner = await Banner.findById(req.params.id)

        if (!banner) {
            return res.status(404).json({ message: "Banner not found", success: false })
        }

        // existingImages — JSON array of the current image urls to keep
        const keptImages = req.body.existingImages ? JSON.parse(req.body.existingImages) : banner.images
        const newImages = req.files?.map(file => file.path) || []
        const images = [...keptImages, ...newImages]

        if (images.length === 0) {
            return res.status(400).json({ message: "At least one banner image is required", success: false })
        }

        const updated = await Banner.findByIdAndUpdate(req.params.id, {
            $set: { images, ...(req.body.link !== undefined && { link: req.body.link }) }
        }, { new: true })

        return res.status(200).json({ message: "Banner updated successfully", data: updated, success: true })
    } catch (error) {
        return res.status(500).json({ message: "Internal Server Error", error: error.message })
    }
}

export const deleteBanner = async (req, res) => {
    try {
        const banner = await Banner.findById(req.params.id)

        if (!banner) {
            return res.status(404).json({ message: "Banner not found", success: false })
        }

        await Banner.findByIdAndDelete(req.params.id)

        return res.status(200).json({ message: "Banner deleted successfully", success: true })
    } catch (error) {
        return res.status(500).json({ message: "Internal Server Error", error: error.message })
    }
}
