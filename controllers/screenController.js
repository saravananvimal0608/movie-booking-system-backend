import Screen from '../models/screenModel.js'


export const createScreen = async (req, res) => {
    try {
        const { theatreId, screenName, totalSeats, } = req.body

        if (!theatreId || !screenName || !totalSeats) {
            return res.status(400).json({
                message: "All fields are required",
                success: false,
            })
        }
        const existingScreen = await Screen.findOne({ theatreId, screenName })

        if (existingScreen) {
            return res.status(400).json({
                message: "Screen name already exists. Please enter a different name."
            })
        }

        const screen = await Screen.create({
            theatreId, screenName, totalSeats,
        })

        return res.status(201).json({
            message: "Screen created successfully",
            data: screen,
        })
    } catch (error) {
        return res.status(500).json({ message: "Internal Server Error", error: error.message, stack: error.stack })

    }
}


export const updateScreen = async (req, res) => {
    try {
        const { id } = req.params;

        const screen = await Screen.findById(id);

        if (!screen) {
            return res.status(404).json({
                message: "Screen not found",
                success: false
            });
        }

        const {
            screenName,
            screenType,
            totalSeats,
            status
        } = req.body;

        // Check duplicate screen name within the same theatre
        if (screenName && screenName.trim() !== screen.screenName) {
            const existingScreen = await Screen.findOne({
                theatreId: screen.theatreId,
                screenName: screenName.trim(),
                _id: { $ne: id }
            });

            if (existingScreen) {
                return res.status(400).json({
                    message: "Screen name already exists. Please enter a different name.",
                    success: false
                });
            }
        }

        const updatedData = {
            ...(screenName !== undefined && { screenName: screenName.trim() }),
            ...(screenType !== undefined && { screenType }),
            ...(totalSeats !== undefined && { totalSeats }),
            ...(status !== undefined && { status })
        };

        const updated = await Screen.findByIdAndUpdate(
            id,
            { $set: updatedData },
            { new: true, runValidators: true }
        );

        return res.status(200).json({
            message: "Screen updated successfully",
            data: updated,
            success: true
        });

    } catch (error) {
        return res.status(500).json({
            message: "Internal Server Error",
            error: error.message
        });
    }
};



export const deleteScreen = async (req, res) => {
    try {
        const { id } = req.params

        const screen = await Screen.findById(id)
        if (!screen) {
            return res.status(404).json({ message: "Screen not found", success: false })
        }

        await Screen.findByIdAndDelete(id)

        return res.status(200).json({ message: "Screen deleted successfully", success: true })
    } catch (error) {
        return res.status(500).json({ message: "Internal Server Error", error: error.message, stack: error.stack })
    }
}

export const getScreensByTheatreId = async (req, res) => {
    try {
        const { id } = req.params
        const { search, status, page, limit } = req.query

        const filter = { theatreId: id }
        if (search) {
            const safe = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
            filter.$or = [
                { screenName: { $regex: safe, $options: 'i' } },
                { screenType: { $regex: safe, $options: 'i' } },
            ]
        }
        if (status) filter.status = status

        const pageNum = Math.max(1, Number(page) || 1)
        const limitNum = Math.min(100, Math.max(0, Number(limit) || 0)) // 0 = no pagination
        const total = await Screen.countDocuments(filter)

        let query = Screen.find(filter).sort({ createdAt: 1 })
        if (limitNum) query = query.skip((pageNum - 1) * limitNum).limit(limitNum)
        const screens = await query

        return res.status(200).json({
            message: screens.length ? "Screens retrieved successfully" : "No screens found for this theatre",
            data: screens,
            total,
            page: pageNum,
            totalPages: limitNum ? Math.ceil(total / limitNum) : 1,
        })
    } catch (error) {
        return res.status(500).json({ message: "Internal Server Error", error: error.message, stack: error.stack })
    }
}