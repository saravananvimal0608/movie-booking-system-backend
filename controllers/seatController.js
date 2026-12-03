import mongoose from 'mongoose'
import Seat from '../models/seatModel.js'
import Screen from '../models/screenModel.js'

const VALID_SEAT_TYPES = ['NORMAL', 'BALCONY', 'PREMIUM', 'RECLINER']
const VALID_ROW_NAMES = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i)) // A-Z

export const createSeats = async (req, res) => {
    const session = await mongoose.startSession()
    session.startTransaction()

    try {
        const { screenId, rows } = req.body

        // Basic input validation
        if (!screenId || !rows || !Array.isArray(rows) || rows.length === 0) {
            await session.abortTransaction()
            return res.status(400).json({ success: false, message: "screenId and rows array are required" })
        }

        // Validation 9: screen must exist
        const screen = await Screen.findById(screenId).session(session)
        if (!screen) {
            await session.abortTransaction()
            return res.status(404).json({ success: false, message: "Screen not found" })
        }

        // Validation 10: screen must be active
        if (screen.status !== 'ACTIVE') {
            await session.abortTransaction()
            return res.status(400).json({ success: false, message: "Cannot add seats to an inactive screen" })
        }

        // Validation 2: configured rows must not exceed screen.totalRows
        if (rows.length > screen.totalRows) {
            await session.abortTransaction()
            return res.status(400).json({
                success: false,
                message: `Row count (${rows.length}) exceeds screen's totalRows (${screen.totalRows})`
            })
        }

        // Validation 5: prevent duplicate row names in request
        const rowNamesInRequest = rows.map(r => r.rowName?.toUpperCase())
        const uniqueRowNames = new Set(rowNamesInRequest)
        if (uniqueRowNames.size !== rowNamesInRequest.length) {
            await session.abortTransaction()
            return res.status(400).json({ success: false, message: "Duplicate row names found in request" })
        }

        // Validation 4: row names must be A-Z
        for (const rowName of rowNamesInRequest) {
            if (!VALID_ROW_NAMES.includes(rowName)) {
                await session.abortTransaction()
                return res.status(400).json({ success: false, message: `Invalid row name "${rowName}". Only A-Z are allowed` })
            }
        }

        // Validation 5: prevent duplicate row names already in DB
        const existingRows = await Seat.distinct('rowName', { screenId }).session(session)
        const duplicateRows = rowNamesInRequest.filter(r => existingRows.includes(r))
        if (duplicateRows.length > 0) {
            await session.abortTransaction()
            return res.status(400).json({
                success: false,
                message: `Row(s) ${duplicateRows.join(', ')} already exist for this screen`
            })
        }

        // Count existing seats (inside transaction for concurrency safety)
        const existingSeatsCount = await Seat.countDocuments({ screenId }).session(session)

        // Build seats array with full validation per row
        const seatsToInsert = []

        for (const row of rows) {
            const { rowName, seatTypes } = row
            const normalizedRowName = rowName?.toUpperCase()

            if (!normalizedRowName || !seatTypes || !Array.isArray(seatTypes) || seatTypes.length === 0) {
                await session.abortTransaction()
                return res.status(400).json({
                    success: false,
                    message: `Row "${rowName}" must have a rowName and seatTypes array`
                })
            }


            let seatNumberCounter = 1

            for (const seatTypeConfig of seatTypes) {
                const { seatType, seatCount, price } = seatTypeConfig

                // Validation 7: validate seatType
                if (!VALID_SEAT_TYPES.includes(seatType)) {
                    await session.abortTransaction()
                    return res.status(400).json({
                        success: false,
                        message: `Invalid seatType "${seatType}" in row "${normalizedRowName}". Allowed: ${VALID_SEAT_TYPES.join(', ')}`
                    })
                }

                // Validation 8: no zero or negative seat counts
                if (!Number.isInteger(seatCount) || seatCount <= 0) {
                    await session.abortTransaction()
                    return res.status(400).json({
                        success: false,
                        message: `seatCount must be a positive integer in row "${normalizedRowName}"`
                    })
                }

                // Validation 7: validate price
                if (price === undefined || !Number.isFinite(price) || price < 0) {
                    await session.abortTransaction()
                    return res.status(400).json({
                        success: false,
                        message: `Invalid price in row "${normalizedRowName}" for seatType "${seatType}"`
                    })
                }

                for (let i = 0; i < seatCount; i++) {
                    seatsToInsert.push({
                        screenId,
                        rowName: normalizedRowName,
                        seatNumber: seatNumberCounter,
                        seatLabel: `${normalizedRowName}${seatNumberCounter}`,
                        seatType,
                        price
                    })
                    seatNumberCounter++
                }
            }
        }

        // Validation 1: total seats must not exceed screen.totalSeats
        const totalAfterCreation = existingSeatsCount + seatsToInsert.length
        if (totalAfterCreation > screen.totalSeats) {
            await session.abortTransaction()
            return res.status(400).json({
                success: false,
                message: `Cannot create ${seatsToInsert.length} seats. Screen capacity is ${screen.totalSeats}, already has ${existingSeatsCount}, only ${screen.totalSeats - existingSeatsCount} remaining`
            })
        }

        // Validation 6: check for duplicate seatLabels within request itself
        const seatLabels = seatsToInsert.map(s => s.seatLabel)
        const uniqueLabels = new Set(seatLabels)
        if (uniqueLabels.size !== seatLabels.length) {
            await session.abortTransaction()
            return res.status(400).json({ success: false, message: "Duplicate seat labels found in request" })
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

        const seats = await Seat.find({ screenId }).sort({ rowName: 1, seatNumber: 1 })

        if (seats.length === 0) {
            return res.status(200).json({ success: true, message: "No seats found for this screen", data: [] })
        }

        return res.status(200).json({ success: true, message: "Seats fetched successfully", data: seats })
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

export const deleteSeatsByScreenId = async (req, res) => {
    try {
        const { screenId } = req.params

        const result = await Seat.deleteMany({ screenId })

        return res.status(200).json({ success: true, message: `${result.deletedCount} seats deleted successfully` })
    } catch (error) {
        return res.status(500).json({ success: false, message: "Internal Server Error", error: error.message })
    }
}
