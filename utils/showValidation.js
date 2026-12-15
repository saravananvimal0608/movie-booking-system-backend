import mongoose from 'mongoose'
import Show from '../models/showModel.js'
import Theatre from '../models/theatreModel.js'
import Screen from '../models/screenModel.js'
import Movie from '../models/movieModel.js'

const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/

export const isValidTime = (t) => typeof t === 'string' && TIME_REGEX.test(t)

export const parseShowDate = (value) => {
    const d = new Date(value)
    if (isNaN(d.getTime())) return null
    d.setUTCHours(0, 0, 0, 0)
    return d
}

const DAY_MINUTES = 24 * 60
const toMinutes = (t) => {
    const [h, m] = t.split(':').map(Number)
    return h * 60 + m
}

// Shows may cross midnight: when endTime <= startTime the show ends the next day.
// Checks whether another ACTIVE show overlaps on the same screen, including
// overnight spillover from the previous day and into the next day.
export const findConflictingShow = async ({ theatreId, screenId, showDate, startTime, endTime, excludeId }) => {
    const windowStart = new Date(showDate)
    windowStart.setUTCDate(windowStart.getUTCDate() - 1)
    const windowEnd = new Date(showDate)
    windowEnd.setUTCDate(windowEnd.getUTCDate() + 2)

    const candidates = await Show.find({
        theatreId,
        screenId,
        showDate: { $gte: windowStart, $lt: windowEnd },
        status: 'ACTIVE',
        ...(excludeId && { _id: { $ne: excludeId } })
    }).populate('movieId', 'title')

    const newStart = toMinutes(startTime)
    const newEnd = toMinutes(endTime) + (endTime <= startTime ? DAY_MINUTES : 0)

    return candidates.find(s => {
        const dayOffset = Math.round((s.showDate - showDate) / 86400000) * DAY_MINUTES
        const sStart = dayOffset + toMinutes(s.startTime)
        const sEnd = dayOffset + toMinutes(s.endTime) + (s.endTime <= s.startTime ? DAY_MINUTES : 0)
        return sStart < newEnd && sEnd > newStart
    }) || null
}

export const formatIndianTime = (time) => {
    const [hours, minutes] = time.split(":");

    const date = new Date();
    date.setHours(Number(hours), Number(minutes), 0, 0);

    return date.toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
        timeZone: "Asia/Kolkata"
    });
};

export const conflictResponse = (res, conflict) => res.status(409).json({
    success: false,
    message: `Show timing conflicts with "${conflict.movieId?.title || 'another show'}" already scheduled ${formatIndianTime(conflict.startTime)} - ${formatIndianTime(conflict.endTime)} on this screen.`,
});

export const validateShowInput = async (req, res) => {
    const { theatreId, screenId, movieId, showDate, startTime, endTime, status } = req.body

    if (!theatreId || !screenId || !movieId || !showDate || !startTime || !endTime) {
        res.status(400).json({ success: false, message: 'All fields are required' })
        return null
    }

    for (const [name, value] of Object.entries({ theatreId, screenId, movieId })) {
        if (!mongoose.isValidObjectId(value)) {
            res.status(400).json({ success: false, message: `Invalid ${name}` })
            return null
        }
    }

    const parsedDate = parseShowDate(showDate)
    if (!parsedDate) {
        res.status(400).json({ success: false, message: 'Invalid show date' })
        return null
    }

    if (!isValidTime(startTime) || !isValidTime(endTime)) {
        res.status(400).json({ success: false, message: 'Invalid time format. Use HH:MM (24-hour)' })
        return null
    }

    if (endTime === startTime) {
        res.status(400).json({ success: false, message: 'End time cannot be the same as start time' })
        return null
    }

    if (status && !['ACTIVE', 'INACTIVE'].includes(status)) {
        res.status(400).json({ success: false, message: 'Invalid status' })
        return null
    }

    const [theatre, screen, movie] = await Promise.all([
        Theatre.findById(theatreId),
        Screen.findById(screenId),
        Movie.findById(movieId)
    ])

    if (!theatre) {
        res.status(404).json({ success: false, message: 'Theatre not found' })
        return null
    }
    if (!screen) {
        res.status(404).json({ success: false, message: 'Screen not found' })
        return null
    }
    if (!movie) {
        res.status(404).json({ success: false, message: 'Movie not found' })
        return null
    }

    if (screen.theatreId.toString() !== theatreId) {
        res.status(400).json({ success: false, message: 'Screen does not belong to the selected theatre' })
        return null
    }

    if (movie.theatreId && movie.theatreId.toString() !== theatreId) {
        res.status(400).json({ success: false, message: 'Movie does not belong to the selected theatre' })
        return null
    }

    if (movie.releaseDate) {
        const release = new Date(movie.releaseDate)
        release.setUTCHours(0, 0, 0, 0)
        if (parsedDate < release) {
            res.status(400).json({ success: false, message: `Show date cannot be before the movie's release date (${release.toISOString().split('T')[0]})` })
            return null
        }
    }

    return { theatreId, screenId, movieId, showDate: parsedDate, startTime, endTime, status: status || 'ACTIVE' }
}
