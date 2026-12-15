import mongoose from 'mongoose'
import Seat from '../models/seatModel.js'
import Screen from '../models/screenModel.js'

const VALID_SEAT_TYPES = ['NORMAL', 'BALCONY', 'PREMIUM', 'RECLINER']
const VALID_ROW_NAMES = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i)) // A-Z

export const createSeats = async (req, res) => {
    const session = await mongoose.startSession()
    session.startTransaction()

    try {
        const { screenId, startRow, endRow, seatsPerRow, seatTypes, reversedRowName } = req.body

        console.log("Received request to create seats:", { screenId, startRow, endRow, seatsPerRow, seatTypes })
        // Basic input validation
        if (!screenId || !startRow || !endRow || !seatsPerRow || !seatTypes || !Array.isArray(seatTypes) || seatTypes.length === 0) {
            console.log("seatTypes.length", seatTypes.length === 0)
            await session.abortTransaction()
            return res.status(400).json({ success: false, message: "screenId, startRow, endRow, seatsPerRow and seatTypes are required" })
        }

        const start = startRow.toUpperCase()
        const end = endRow.toUpperCase()

        // Validate row names are A-Z
        if (!VALID_ROW_NAMES.includes(start) || !VALID_ROW_NAMES.includes(end)) {
            await session.abortTransaction()
            return res.status(400).json({ success: false, message: "startRow and endRow must be letters A–Z" })
        }

        // Validate range order
        if (start.charCodeAt(0) > end.charCodeAt(0)) {
            await session.abortTransaction()
            return res.status(400).json({ success: false, message: `startRow "${start}" must come before endRow "${end}"` })
        }

        // Validate seatsPerRow
        const seatsPerRowNum = Number(seatsPerRow)
        if (!Number.isInteger(seatsPerRowNum) || seatsPerRowNum <= 0) {
            await session.abortTransaction()
            return res.status(400).json({ success: false, message: "seatsPerRow must be a positive integer" })
        }

        // Validate seatTypes segments and sum
        let segmentTotal = 0
        for (const seg of seatTypes) {
            if (!VALID_SEAT_TYPES.includes(seg.seatType)) {
                await session.abortTransaction()
                return res.status(400).json({ success: false, message: `Invalid seatType "${seg.seatType}". Allowed: ${VALID_SEAT_TYPES.join(', ')}` })
            }
            if (!Number.isInteger(Number(seg.seatCount)) || Number(seg.seatCount) <= 0) {
                await session.abortTransaction()
                return res.status(400).json({ success: false, message: `seatCount must be a positive integer for seatType "${seg.seatType}"` })
            }
            if (seg.price === undefined || !Number.isFinite(Number(seg.price)) || Number(seg.price) < 0) {
                await session.abortTransaction()
                return res.status(400).json({ success: false, message: `Invalid price for seatType "${seg.seatType}"` })
            }
            segmentTotal += Number(seg.seatCount)
        }


        // Generate row letters from range
        const rowLetters = []
        for (let c = start.charCodeAt(0); c <= end.charCodeAt(0); c++) {
            rowLetters.push(String.fromCharCode(c))
        }

        // Screen must exist
        const screen = await Screen.findById(screenId).session(session)
        if (!screen) {
            await session.abortTransaction()
            return res.status(404).json({ success: false, message: "Screen not found" })
        }

        // Screen must be active
        if (screen.status !== 'ACTIVE') {
            await session.abortTransaction()
            return res.status(400).json({ success: false, message: "Cannot add seats to an inactive screen" })
        }

        // Row count must not exceed screen.totalRows
        if (rowLetters.length > screen.totalRows) {
            await session.abortTransaction()
            return res.status(400).json({
                success: false,
                message: `Row count (${rowLetters.length}) exceeds screen's totalRows (${screen.totalRows})`
            })
        }

        // Prevent duplicate row names already in DB
        const existingRows = await Seat.distinct('rowName', { screenId }).session(session)
        const duplicateRows = rowLetters.filter(r => existingRows.includes(r))
        if (duplicateRows.length > 0) {
            await session.abortTransaction()
            return res.status(400).json({
                success: false,
                message: `Row(s) ${duplicateRows.join(', ')} already exist for this screen`
            })
        }

        // Count existing seats inside transaction for concurrency safety
        const existingSeatsCount = await Seat.countDocuments({ screenId }).session(session)
        const newSeatsTotal = rowLetters.length * seatsPerRowNum
        const totalAfterCreation = existingSeatsCount + newSeatsTotal

        if (totalAfterCreation > screen.totalSeats) {
            await session.abortTransaction()
            return res.status(400).json({
                success: false,
                message: `Cannot create ${newSeatsTotal} seats. Screen capacity is ${screen.totalSeats}, already has ${existingSeatsCount}, only ${screen.totalSeats - existingSeatsCount} remaining`
            })
        }

        // Build seats array
        const seatsToInsert = []
        const isReversed = reversedRowName === true || reversedRowName === 'true'
        for (const rowName of rowLetters) {
            let seatNumberCounter = 1
            for (const seg of seatTypes) {
                const count = Number(seg.seatCount)
                for (let i = 0; i < count; i++) {
                    seatsToInsert.push({
                        screenId,
                        rowName,
                        seatNumber: seatNumberCounter,
                        seatLabel: `${rowName}${seatNumberCounter}`,
                        seatType: seg.seatType,
                        price: Number(seg.price),
                        reversedRowName: isReversed
                    })
                    seatNumberCounter++
                }
            }
        }

        const createdSeats = await Seat.insertMany(seatsToInsert, { session, ordered: true })

        await session.commitTransaction()

        return res.status(201).json({
            success: true,
            message: "Seats created successfully",
            totalSeatsCreated: createdSeats.length,
            remainingSeats: screen.totalSeats - totalAfterCreation,
            data: createdSeats
        })

    } catch (error) {
        await session.abortTransaction()

        if (error.code === 11000) {
            return res.status(400).json({ success: false, message: "Duplicate seat label already exists for this screen" })
        }

        return res.status(500).json({ success: false, message: "Seat creation failed", error: error.message })
    } finally {
        session.endSession()
    }
}

export const getSeatsByScreenId = async (req, res) => {
    try {
        const { screenId } = req.params
        const { search, seatType, isActive, page, limit } = req.query

        const filter = { screenId }
        if (search) {
            const safe = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
            filter.$or = [
                { seatLabel: { $regex: safe, $options: 'i' } },
                { rowName: { $regex: safe, $options: 'i' } },
            ]
        }
        if (seatType) filter.seatType = seatType
        if (isActive === 'true' || isActive === 'false') filter.isActive = isActive === 'true'

        const pageNum = Math.max(1, Number(page) || 1)
        const limitNum = Math.min(500, Math.max(0, Number(limit) || 0)) // 0 = no pagination
        const total = await Seat.countDocuments(filter)

        let query = Seat.find(filter).sort({ rowName: 1, seatNumber: 1 })
        if (limitNum) query = query.skip((pageNum - 1) * limitNum).limit(limitNum)
        const seats = await query

        return res.status(200).json({
            success: true,
            message: seats.length ? "Seats fetched successfully" : "No seats found for this screen",
            data: seats,
            total,
            page: pageNum,
            totalPages: limitNum ? Math.ceil(total / limitNum) : 1,
        })
    } catch (error) {
        return res.status(500).json({ success: false, message: "Internal Server Error", error: error.message })
    }
}

export const updateSeat = async (req, res) => {
    try {
        const { id } = req.params

        const seat = await Seat.findById(id)
        if (!seat) {
            return res.status(404).json({ success: false, message: "Seat not found" })
        }

        const { seatType, price, isActive } = req.body

        if (seatType && !VALID_SEAT_TYPES.includes(seatType)) {
            return res.status(400).json({ success: false, message: `Invalid seatType. Allowed: ${VALID_SEAT_TYPES.join(', ')}` })
        }

        const updatedData = {
            ...(seatType && { seatType }),
            ...(price !== undefined && { price }),
            ...(isActive !== undefined && { isActive })
        }

        const updated = await Seat.findByIdAndUpdate(id, updatedData, { new: true })

        return res.status(200).json({ success: true, message: "Seat updated successfully", data: updated })
    } catch (error) {
        return res.status(500).json({ success: false, message: "Internal Server Error", error: error.message })
    }
}

export const deleteSeat = async (req, res) => {
    try {
        const { id } = req.params

        const seat = await Seat.findById(id)
        if (!seat) {
            return res.status(404).json({ success: false, message: "Seat not found" })
        }

        await Seat.findByIdAndDelete(id)

        return res.status(200).json({ success: true, message: "Seat deleted successfully" })
    } catch (error) {
        return res.status(500).json({ success: false, message: "Internal Server Error", error: error.message })
    }
}

export const deleteMultipleSeats = async (req, res) => {
    try {
        const { seatIds } = req.body

        if (!seatIds || !Array.isArray(seatIds) || seatIds.length === 0) {
            return res.status(400).json({ success: false, message: "seatIds array is required" })
        }

        const result = await Seat.deleteMany({ _id: { $in: seatIds } })

        return res.status(200).json({ success: true, message: `${result.deletedCount} seat(s) deleted successfully` })
    } catch (error) {
        return res.status(500).json({ success: false, message: "Internal Server Error", error: error.message })
    }
}

export const deleteSeatsByScreenId = async (req, res) => {
    try {
        const { screenId } = req.params

        const result = await Seat.deleteMany({ screenId })

        return res.status(200).json({ success: true, message: `${result.deletedCount} seats deleted successfully` })
    } catch (error) {
        return res.status(500).json({ success: false, message: "Internal Server Error", error: error.message })
    }
}
