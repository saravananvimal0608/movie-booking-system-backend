import Theatre from "../models/theatreModel.js";
import User from "../models/userModel.js";




export const getTheatresForUsers = async (req, res) => {
    try {
        const { city, search } = req.query

        const filter = { status: 'ACTIVE' }
        if (city) {
            const safeCity = city.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
            filter['address.city'] = { $regex: `^${safeCity}$`, $options: 'i' }
        }
        if (search) filter.theatreName = { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' }

        const theatres = await Theatre.find(filter)
            .select('theatreName description address facilities images status')
            .sort({ createdAt: -1 })

        return res.status(200).json({ success: true, message: 'Theatres fetched successfully', data: theatres })
    } catch (error) {
        res.status(500).json({ message: 'Internal Server Error', error: error.message })
    }
}

export const createTheatre = async (req, res) => {
    try {
        const { id, role } = req.user;

        const {
            theatreName,
            description,
            address,
            location,
            facilities,
            ownerId
        } = req.body;

        // Only Super Admin can set theatre status
        if (req.body.status && role !== 'SUPER_ADMIN') {
            return res.status(403).json({
                message: "Only Super Admin can set theatre status",
                success: false
            });
        }

        // 1. Assign Theatre Owner ID
        let userId;
        let status = 'PENDING';

        if (role === 'SUPER_ADMIN') {

            // Super Admin must select a Theatre Owner
            if (!ownerId) {
                return res.status(400).json({
                    message: "Please select a Theatre Owner",
                    success: false
                });
            }

            const owner = await User.findOne({
                _id: ownerId,
                role: 'TheatreOwner'
            });

            if (!owner) {
                return res.status(404).json({
                    message: "Theatre Owner not found",
                    success: false
                });
            }

            userId = owner._id;

            // Super Admin can choose the theatre status while creating
            if (req.body.status && !['ACTIVE', 'INACTIVE', 'PENDING'].includes(req.body.status)) {
                return res.status(400).json({
                    message: "Invalid theatre status",
                    success: false
                });
            }
            status = req.body.status || 'PENDING';

        } else if (role === 'TheatreOwner') {

            // Get owner ID from JWT
            userId = id;
        }

        // 2. Get uploaded images
        const images = req.files?.map(file => file.path) || [];

        // 3. Validate required fields
        if (
            !theatreName ||
            !description ||
            !address ||
            !location ||
            !facilities ||
            images.length === 0
        ) {
            return res.status(400).json({
                message: "All fields are required",
                success: false
            });
        }

        // 4. Create Theatre
        const theatre = await Theatre.create({
            userId,
            theatreName,
            description,
            address: JSON.parse(address),
            location: JSON.parse(location),
            facilities: JSON.parse(facilities),
            images,
            status: role === 'SUPER_ADMIN' ? status : 'PENDING'
        });

        return res.status(201).json({
            message: "Theatre added successfully",
            success: true,
            data: theatre
        });

    } catch (error) {
        return res.status(500).json({
            message: "Internal Server Error",
            error: error.message
        });
    }
};


export const getTheatres = async (req, res) => {
    const { id, role } = req.user;
    try {
        const { search, status, page, limit } = req.query

        const filter = role === 'SUPER_ADMIN' ? {} : { userId: id }
        if (search) {
            const safe = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
            filter.theatreName = { $regex: safe, $options: 'i' }
        }
        if (status) filter.status = status

        const pageNum = Math.max(1, Number(page) || 1)
        const limitNum = Math.min(100, Math.max(0, Number(limit) || 0)) // 0 = no pagination
        const total = await Theatre.countDocuments(filter)

        let query = Theatre.find(filter).populate('userId', 'firstName lastName email').sort({ createdAt: -1 })
        if (limitNum) query = query.skip((pageNum - 1) * limitNum).limit(limitNum)
        const theatres = await query

        res.status(200).json({
            message: theatres.length ? "Theatres fetched successfully" : "no theatre found",
            data: theatres,
            total,
            page: pageNum,
            totalPages: limitNum ? Math.ceil(total / limitNum) : 1,
            success: true
        })

    } catch (error) {
        res.status(500).json({ message: "Internal Server Error", error: error.message, stack: error.stack })
    }
}

export const updateTheatre = async (req, res) => {
    try {
        const { id } = req.params
        const { role } = req.user

        const theatre = await Theatre.findById(id)
        if (!theatre) {
            return res.status(404).json({ message: "Theatre not found", success: false })
        }

        const { theatreName, description, address, location, facilities, status } = req.body

        // Only Super Admin can change theatre status
        if (status && role !== 'SUPER_ADMIN') {
            return res.status(403).json({ message: "Only Super Admin can change theatre status", success: false })
        }
        if (status && !['ACTIVE', 'INACTIVE', 'PENDING'].includes(status)) {
            return res.status(400).json({ message: "Invalid theatre status", success: false })
        }

        const newImages = req.files?.map(file => file.path) || []

        const updatedData = {
            ...(theatreName && { theatreName }),
            ...(description && { description }),
            ...(address && { address: JSON.parse(address) }),
            ...(location && { location: JSON.parse(location) }),
            ...(facilities && { facilities: JSON.parse(facilities) }),
            ...(status && role === 'SUPER_ADMIN' && { status }),
            ...(newImages.length > 0 && { images: newImages })
        }

        const updated = await Theatre.findByIdAndUpdate(id, updatedData, { new: true })

        res.status(200).json({ message: "Theatre updated successfully", data: updated, success: true })
    } catch (error) {
        res.status(500).json({ message: "Internal Server Error", error: error.message, stack: error.stack })
    }
}

export const deleteTheatre = async (req, res) => {
    try {
        const { id } = req.params
        const ownerId = req.user.id

        const theatre = await Theatre.findById(id)
        if (!theatre) {
            return res.status(404).json({ message: "Theatre not found", success: false })
        }

        if (theatre.ownerId.toString() !== ownerId) {
            return res.status(403).json({ message: "Not authorized to delete this theatre", success: false })
        }

        await Theatre.findByIdAndDelete(id)

        res.status(200).json({ message: "Theatre deleted successfully", success: true })
    } catch (error) {
        res.status(500).json({ message: "Internal Server Error", error: error.message, stack: error.stack })
    }
}

export const getSingleTheatre = async (req, res) => {
    try {
        const { id } = req.params

        if (!id) {
            return res.status(400).json({
                message: "Theatre id is required",
                success: false
            })
        }
        const theatre = await Theatre.findById(id).populate('userId', 'name email')

        if (!theatre) {
            return res.status(404).json({
                message: "Theatre not found",
                success: false
            })
        }
        res.status(200).json({
            message: "Theatre fetched successfully",
            data: theatre,
            success: true
        })
    } catch (error) {
        res.status(500).json({ message: "Internal Server Error", error: error.message, stack: error.stack })
    }
}