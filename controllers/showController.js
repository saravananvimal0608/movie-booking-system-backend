import Show from '../models/showModel.js'
import Theatre from '../models/theatreModel.js'
import Seat from '../models/seatModel.js'

import { findConflictingShow, conflictResponse, validateShowInput, parseShowDate, formatIndianTime } from '../utils/showValidation.js'
import Movie from '../models/movieModel.js'

export const createShow = async (req, res) => {
    try {
        const validated = await validateShowInput(req, res)
        if (!validated) return

        const { theatreId, screenId, movieId, showDate, startTime, endTime, status } = validated

        // optional date range: create the same show for every date showDate → endDate
        const MAX_RANGE_DAYS = 31
        let dates = [showDate]
        if (req.body.endDate) {
            const rangeEnd = parseShowDate(req.body.endDate)
            if (!rangeEnd) {
                return res.status(400).json({ success: false, message: 'Invalid end date' })
            }
            if (rangeEnd < showDate) {
                return res.status(400).json({ success: false, message: 'End date cannot be before the show date' })
            }
            dates = []
            for (let d = new Date(showDate); d <= rangeEnd; d.setUTCDate(d.getUTCDate() + 1)) {
                if (dates.length >= MAX_RANGE_DAYS) {
                    return res.status(400).json({ success: false, message: `Date range cannot exceed ${MAX_RANGE_DAYS} days` })
                }
                dates.push(new Date(d))
            }
        }

        const seatCount = await Seat.countDocuments({ screenId, isActive: true })

        if (seatCount === 0) {
            return res.status(400).json({ success: false, message: 'No seats found for this screen. Please add seats before creating a show.' })
        }

        if (status === 'ACTIVE') {
            const conflicts = []
            for (const date of dates) {
                const conflict = await findConflictingShow({ theatreId, screenId, showDate: date, startTime, endTime })
                if (conflict) conflicts.push({ date, conflict })
            }
            if (conflicts.length) {
                const { date, conflict } = conflicts[0]
                return res.status(409).json({
                    success: false,
                    message: `This screen is already booked by "${conflict.movieId?.title || 'another show'}" from ${formatIndianTime(conflict.startTime)} to ${formatIndianTime(conflict.endTime)} on ${date.toISOString().split('T')[0]}${conflicts.length > 1 ? ` (${conflicts.length} dates in the range have conflicts)` : ''}. Pick a different time or screen.`
                })
            }
        }

        const created = await Show.insertMany(
            dates.map(date => ({ theatreId, screenId, movieId, showDate: date, startTime, endTime, status }))
        )

        const populated = await Show.populate(created, [
            { path: 'theatreId', select: 'theatreName address.city' },
            { path: 'screenId', select: 'screenName screenType' },
            { path: 'movieId', select: 'title poster duration' }
        ])

        return res.status(201).json({
            success: true,
            message: dates.length > 1 ? `${dates.length} shows created successfully` : 'Show timing created successfully',
            data: dates.length > 1 ? populated : populated[0],
            count: populated.length
        })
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

export const deleteManyShows = async (req, res) => {
    try {
        const { ids } = req.body
        if (!Array.isArray(ids) || ids.length === 0)
            return res.status(400).json({ success: false, message: 'No show IDs provided' })

        const result = await Show.deleteMany({ _id: { $in: ids } })
        return res.status(200).json({ success: true, message: `${result.deletedCount} show(s) deleted successfully` })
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

export const getAllShowsByMovieName = async (req, res) => {
    try {
        const { movieName, showDate } = req.query

        if (!movieName || !movieName.trim()) {
            return res.status(400).json({ success: false, message: 'Movie name is required' })
        }

        const movies = await Movie.find({ title: { $regex: movieName.trim(), $options: 'i' } }).select('_id')

        if (!movies.length) {
            return res.status(200).json({ success: true, message: 'Shows fetched successfully', data: [] })
        }

        const filter = { status: 'ACTIVE', movieId: { $in: movies.map(m => m._id) } }

        const today = new Date().toISOString().split('T')[0]
        let isToday = false

        if (showDate) {
            const dayStart = parseShowDate(showDate)
            if (!dayStart) return res.status(400).json({ success: false, message: 'Invalid show date' })
            const dayEnd = new Date(dayStart)
            dayEnd.setUTCDate(dayEnd.getUTCDate() + 1)
            filter.showDate = { $gte: dayStart, $lt: dayEnd }
            isToday = showDate === today
        }

        let shows = await Show.find(filter)
            .populate('theatreId', 'theatreName address')
            .populate('screenId', 'screenName screenType')
            .populate('movieId', 'title poster duration genre rating language')
            .sort({ startTime: 1 })

        // filter out past shows when date is today
        if (isToday) {
            const now = new Date()
            const currentMinutes = now.getHours() * 60 + now.getMinutes()
            shows = shows.filter(s => {
                const [h, m] = s.startTime.split(':').map(Number)
                return h * 60 + m > currentMinutes
            })
        }

        return res.status(200).json({ success: true, message: 'Shows fetched successfully', data: shows })
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Internal Server Error', error: error.message })
    }
}
