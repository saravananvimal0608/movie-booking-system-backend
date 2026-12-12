import Show from '../models/showModel.js'
import Theatre from '../models/theatreModel.js'
import Seat from '../models/seatModel.js'

import { findConflictingShow, conflictResponse, validateShowInput, parseShowDate } from '../utils/showValidation.js'

export const createShow = async (req, res) => {
    try {
        const validated = await validateShowInput(req, res)
        if (!validated) return

        const { theatreId, screenId, movieId, showDate, startTime, endTime, status } = validated

        if (status === 'ACTIVE') {
            const conflict = await findConflictingShow({ theatreId, screenId, showDate, startTime, endTime })
            if (conflict) return conflictResponse(res, conflict)
        }

        const seatCount = await Seat.countDocuments({ screenId, isActive: true })

        if (seatCount === 0) {
            return res.status(400).json({ success: false, message: 'No seats found for this screen. Please add seats before creating a show.' })
        }

        const show = await Show.create({ theatreId, screenId, movieId, showDate, startTime, endTime, status })

        const populated = await show.populate([
            { path: 'theatreId', select: 'theatreName address.city' },
            { path: 'screenId', select: 'screenName screenType' },
            { path: 'movieId', select: 'title poster duration' }
        ])

        return res.status(201).json({ success: true, message: 'Show timing created successfully', data: populated })
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Internal Server Error', error: error.message })
    }
}


export const getAllShows = async (req, res) => {
    try {
        const { id, role } = req.user
        const { theatreId, screenId, movieId, showDate, status } = req.query

        const filter = {}

        if (role !== 'SUPER_ADMIN') {
            const theatres = await Theatre.find({ userId: id }).select('_id')
            const theatreIds = theatres.map(t => t._id)

            if (theatreId) {
                if (!theatreIds.some(t => t.toString() === theatreId)) {
                    return res.status(200).json({ success: true, message: 'Shows fetched successfully', data: [] })
                }
                filter.theatreId = theatreId
            } else {
                filter.theatreId = { $in: theatreIds }
            }
        } else if (theatreId) {
            filter.theatreId = theatreId
        }

        if (screenId) filter.screenId = screenId
        if (movieId) filter.movieId = movieId
        if (status) filter.status = status
        if (showDate) {
            const dayStart = parseShowDate(showDate)
            if (!dayStart) {
                return res.status(400).json({ success: false, message: 'Invalid show date' })
            }
            const dayEnd = new Date(dayStart)
            dayEnd.setUTCDate(dayEnd.getUTCDate() + 1)
            filter.showDate = { $gte: dayStart, $lt: dayEnd }
        }

        const shows = await Show.find(filter)
            .populate('theatreId', 'theatreName address.city')
            .populate('screenId', 'screenName screenType')
            .populate('movieId', 'title poster duration')
            .sort({ showDate: 1, startTime: 1 })

        return res.status(200).json({ success: true, message: 'Shows fetched successfully', data: shows })
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Internal Server Error', error: error.message })
    }
}


export const getShowById = async (req, res) => {
    try {
        const show = await Show.findById(req.params.id)
            .populate('theatreId', 'theatreName address.city')
            .populate('screenId', 'screenName screenType')
            .populate('movieId', 'title poster duration')

        if (!show) {
            return res.status(404).json({ success: false, message: 'Show not found' })
        }

        return res.status(200).json({ success: true, data: show })
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Internal Server Error', error: error.message })
    }
}


export const updateShow = async (req, res) => {
    try {
        const { id } = req.params

        const show = await Show.findById(id)
        if (!show) {
            return res.status(404).json({ success: false, message: 'Show not found' })
        }

        // Merge incoming fields with existing values, then validate the result
        req.body = {
            theatreId: req.body.theatreId ?? show.theatreId.toString(),
            screenId: req.body.screenId ?? show.screenId.toString(),
            movieId: req.body.movieId ?? show.movieId.toString(),
            showDate: req.body.showDate ?? show.showDate,
            startTime: req.body.startTime ?? show.startTime,
            endTime: req.body.endTime ?? show.endTime,
            status: req.body.status ?? show.status
        }

        const validated = await validateShowInput(req, res)
        if (!validated) return

        const { theatreId, screenId, movieId, showDate, startTime, endTime, status } = validated

        if (status === 'ACTIVE') {
            const conflict = await findConflictingShow({ theatreId, screenId, showDate, startTime, endTime, excludeId: id })
            if (conflict) return conflictResponse(res, conflict)
        }

        const seatCount = await Seat.countDocuments({ screenId })

        if (seatCount === 0) {
            return res.status(400).json({ success: false, message: 'No seats found for this screen. Please add seats before updating the show.' })
        }

        const updated = await Show.findByIdAndUpdate(
            id,
            { $set: { theatreId, screenId, movieId, showDate, startTime, endTime, status } },
            { new: true, runValidators: true }
        ).populate([
            { path: 'theatreId', select: 'theatreName address.city' },
            { path: 'screenId', select: 'screenName screenType' },
            { path: 'movieId', select: 'title poster duration' }
        ])

        return res.status(200).json({ success: true, message: 'Show timing updated successfully', data: updated })
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Internal Server Error', error: error.message })
    }
}


export const deleteShow = async (req, res) => {
    try {
        const { id } = req.params

        const show = await Show.findById(id)
        if (!show) {
            return res.status(404).json({ success: false, message: 'Show not found' })
        }

        await Show.findByIdAndDelete(id)

        return res.status(200).json({ success: true, message: 'Show timing deleted successfully' })
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Internal Server Error', error: error.message })
    }
}


export const getAllShowsUsers = async (req, res) => {
    try {
        const { theatreId, screenId, movieId, showDate } = req.query

        const filter = { status: 'ACTIVE' }

        if (theatreId) filter.theatreId = theatreId
        if (screenId) filter.screenId = screenId
        if (movieId) filter.movieId = movieId
        if (showDate) {
            const dayStart = parseShowDate(showDate)
            if (!dayStart) {
                return res.status(400).json({ success: false, message: 'Invalid show date' })
            }
            const dayEnd = new Date(dayStart)
            dayEnd.setUTCDate(dayEnd.getUTCDate() + 1)
            filter.showDate = { $gte: dayStart, $lt: dayEnd }
        }

        const shows = await Show.find(filter)
            .populate('theatreId', 'theatreName address.city')
            .populate('screenId', 'screenName screenType')
            .populate('movieId', 'title poster duration genre status banner trailerUrl releaseDate rating')
            .sort({ showDate: 1, startTime: 1 })

        return res.status(200).json({ success: true, message: 'Shows fetched successfully', data: shows })
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Internal Server Error', error: error.message })
    }
}