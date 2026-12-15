import Movie from '../models/movieModel.js'
import Theatre from '../models/theatreModel.js'

// Marks UPCOMING movies whose release date has passed as RELEASED
const syncReleasedMovies = () => Movie.updateMany(
    { status: 'UPCOMING', releaseDate: { $lte: new Date() } },
    { $set: { status: 'RELEASED' } }
)

export const getAllMoviesForUsers = async (req, res) => {
    try {
        await syncReleasedMovies()

        const { status, genre, language, search } = req.query

        const filter = {}
        if (status) filter.status = status
        if (genre) filter.genre = { $in: [genre] }
        if (language) filter.language = { $in: [language] }

        if (search) {
            const safeSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
            const regex = { $regex: safeSearch, $options: 'i' }
            const theatres = await Theatre.find({ theatreName: regex }).select('userId')
            const ownerIds = theatres.map(t => t.userId)
            filter.$or = [{ title: regex }, { addedBy: { $in: ownerIds } }]
        }

        const movies = await Movie.find(filter)
            .populate('addedBy', 'firstName lastName')
            .sort({ createdAt: -1 })

        const moviesWithTheatres = await Promise.all(
            movies.map(async (movie) => {
                const theatres = await Theatre.find({ userId: movie.addedBy?._id }).select('theatreName')
                return {
                    ...movie.toObject(),
                    banner: movie.banner || null,
                    trailerUrl: movie.trailerUrl || null,
                    theatreNames: theatres.map(t => t.theatreName)
                }
            })
        )

        return res.status(200).json({ success: true, message: 'Movies fetched successfully', data: moviesWithTheatres })
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Internal Server Error', error: error.message })
    }
}

export const addMovie = async (req, res) => {
    try {
        const { id, role } = req.user
        const { title, description, genre, language, duration, releaseDate, rating, cast, director, trailerUrl, status, userId, theatreId } = req.body

        if (!title || !description || !genre || !language || !duration || !releaseDate || !director || !theatreId) {
            return res.status(400).json({ success: false, message: "All required fields must be provided" })
        }

        const theatre = await Theatre.findById(theatreId)
        if (!theatre) {
            return res.status(404).json({ success: false, message: "Theatre not found" })
        }

        // Theatre Owner can only add movies to their own theatre
        if (role !== 'SUPER_ADMIN' && theatre.userId.toString() !== id) {
            return res.status(403).json({ success: false, message: "You can only add movies to your own theatre" })
        }

        const poster = req.files?.poster?.[0]?.path
        const banner = req.files?.banner?.[0]?.path || null
        const castImages = req.files?.castImages || []

        if (!poster) {
            return res.status(400).json({ success: false, message: "Movie poster is required" })
        }

        const parsedCast = cast ? JSON.parse(cast) : []
        const castWithImages = parsedCast.map((c, i) => ({
            ...c,
            image: castImages[i]?.path || null
        }))

        const movie = await Movie.create({
            title,
            description,
            genre: JSON.parse(genre),
            language: JSON.parse(language),
            duration: Number(duration),
            releaseDate,
            rating,
            cast: castWithImages,
            director,
            trailerUrl,
            status,
            poster,
            banner,
            theatreId,
            addedBy: role === "SUPER_ADMIN" ? userId : req.user.id
        })

        return res.status(201).json({ success: true, message: "Movie added successfully", data: movie })
    } catch (error) {
        return res.status(500).json({ success: false, message: "Internal Server Error", error: error.message })
    }
}


export const getMovieByTheatreId = async (req, res) => {
    try {
        await syncReleasedMovies()

        const { id } = req.params

        if (!id) {
            return res.status(400).json({ success: false, message: "Theatre ID is required" })
        }

        const movies = await Movie.find({ theatreId: id })
            .populate('addedBy', 'firstName lastName email')
            .populate('theatreId', 'theatreName address.city')
            .sort({ createdAt: -1 })

        if (movies.length === 0) {
            return res.status(200).json({ success: true, message: "No movies found for this theatre", data: [] })
        }

        return res.status(200).json({ success: true, message: "Movies fetched successfully", data: movies })
    } catch (error) {
        return res.status(500).json({ success: false, message: "Internal Server Error", error: error.message })
    }
}

export const updateMovie = async (req, res) => {
    try {
        const { id: userId, role } = req.user

        const movie = await Movie.findById(req.params.id)
        if (!movie) return res.status(404).json({ success: false, message: "Movie not found" })

        const { title, description, genre, language, duration, releaseDate, rating, cast, director, trailerUrl, status, theatreId } = req.body

        // Validate theatre if it's being changed
        let theatre = null
        if (theatreId) {
            theatre = await Theatre.findById(theatreId)
            if (!theatre) {
                return res.status(404).json({ success: false, message: "Theatre not found" })
            }

            // Theatre Owner can only assign movies to their own theatre
            if (role !== 'SUPER_ADMIN' && theatre.userId.toString() !== userId) {
                return res.status(403).json({ success: false, message: "You can only assign movies to your own theatre" })
            }
        }

        const updateData = {
            ...(title && { title }),
            ...(description && { description }),
            ...(genre && { genre: JSON.parse(genre) }),
            ...(language && { language: JSON.parse(language) }),
            ...(duration && { duration: Number(duration) }),
            ...(releaseDate && { releaseDate }),
            ...(rating && { rating }),
            ...(cast && { cast: JSON.parse(cast) }),
            ...(director && { director }),
            ...(trailerUrl !== undefined && { trailerUrl }),
            ...(status && { status }),
            // Sync theatre and its owner together
            ...(theatre && { theatreId: theatre._id, addedBy: theatre.userId }),
        }

        if (req.files?.poster?.[0]?.path) updateData.poster = req.files.poster[0].path
        if (req.files?.banner?.[0]?.path) updateData.banner = req.files.banner[0].path
        if (cast) {
            const parsedCast = JSON.parse(cast)
            const castImages = req.files?.castImages || []
            updateData.cast = parsedCast.map((c, i) => ({
                ...c,
                image: castImages[i]?.path || c.image || null
            }))
        }

        const updated = await Movie.findByIdAndUpdate(req.params.id, updateData, { new: true })

        return res.status(200).json({ success: true, message: "Movie updated successfully", data: updated })
    } catch (error) {
        return res.status(500).json({ success: false, message: "Internal Server Error", error: error.message })
    }
}

export const deleteMovie = async (req, res) => {
    try {
        const movie = await Movie.findById(req.params.id)
        if (!movie) return res.status(404).json({ success: false, message: "Movie not found" })

        await Movie.findByIdAndDelete(req.params.id)

        return res.status(200).json({ success: true, message: "Movie deleted successfully" })
    } catch (error) {
        return res.status(500).json({ success: false, message: "Internal Server Error", error: error.message })
    }
}

export const deleteManyMovies = async (req, res) => {
    try {
        const { ids } = req.body
        if (!Array.isArray(ids) || ids.length === 0)
            return res.status(400).json({ success: false, message: "No movie IDs provided" })

        const result = await Movie.deleteMany({ _id: { $in: ids } })
        return res.status(200).json({ success: true, message: `${result.deletedCount} movie(s) deleted successfully` })
    } catch (error) {
        return res.status(500).json({ success: false, message: "Internal Server Error", error: error.message })
    }
}

export const getMovieById = async (req, res) => {
    try {
        const movie = await Movie.findById(req.params.id)
            .populate('addedBy', 'firstName lastName')
            .populate('theatreId', 'theatreName address')

        if (!movie) return res.status(404).json({ success: false, message: 'Movie not found' })

        return res.status(200).json({ success: true, message: 'Movie fetched successfully', data: movie })
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Internal Server Error', error: error.message })
    }
}

export const getAllMovies = async (req, res) => {
    try {
        await syncReleasedMovies()

        const { status, genre, language, search, theatreId } = req.query
        const { id: userId, role } = req.user

        // Step 1: Build base filter
        const filter = {}
        if (status) filter.status = status
        if (genre) filter.genre = { $in: [genre] }
        if (language) filter.language = { $in: [language] }
        if (theatreId) filter.theatreId = theatreId

        // Step 2: TheatreOwner sees only their own movies
        if (role === 'TheatreOwner') {
            filter.addedBy = userId
        }

        // Step 3: If search provided, match by title OR theatre name
        if (search) {
            const safeSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
            const regex = { $regex: safeSearch, $options: 'i' }

            // Find theatres whose name matches → get their owner IDs
            const theatres = await Theatre.find({ theatreName: regex }).select('userId')
            const ownerIdsFromTheatre = theatres.map(t => t.userId)

            if (role === 'TheatreOwner') {
                // TheatreOwner: search only within their own movies by title or their own theatre name
                filter.$or = [
                    { title: regex },
                    { addedBy: { $in: ownerIdsFromTheatre.filter(id => id.toString() === userId) } }
                ]
            } else {
                // SUPER_ADMIN: search across all movies by title or any theatre name
                filter.$or = [
                    { title: regex },
                    { addedBy: { $in: ownerIdsFromTheatre } }
                ]
            }
        }

        // Step 4: Fetch movies
        const movies = await Movie.find(filter)
            .populate('addedBy', 'firstName lastName email')
            .populate('theatreId', 'theatreName address.city')
            .sort({ createdAt: -1 })

        // Step 5: Attach theatre names to each movie
        const moviesWithTheatres = await Promise.all(
            movies.map(async (movie) => {
                const theatres = await Theatre.find({ userId: movie.addedBy?._id }).select('theatreName')
                return {
                    ...movie.toObject(),
                    theatreNames: theatres.map(t => t.theatreName)
                }
            })
        )

        return res.status(200).json({ success: true, message: "Movies fetched successfully", data: moviesWithTheatres })
    } catch (error) {
        return res.status(500).json({ success: false, message: "Internal Server Error", error: error.message })
    }
}


// export const getAllMoviesForUser = async (req, res) => {
//     try {
//         const { status, genre, language, search } = req.query

//         // Step 1: Build base filter
//         const filter = {}
//         if (status) filter.status = status
//         if (genre) filter.genre = { $in: [genre] }
//         if (language) filter.language = { $in: [language] }

//         // Step 2: If search provided, match by title OR theatre name
//         if (search) {
//             const safeSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
//             const regex = { $regex: safeSearch, $options: 'i' }

//             // Find theatres whose name matches → get their owner IDs
//             const theatres = await Theatre.find({ theatreName: regex }).select('userId')
//             const ownerIdsFromTheatre = theatres.map(t => t.userId)

//             // Movie must match: title OR added by an owner whose theatre name matched
//             filter.$or = [
//                 { title: regex },
//                 { addedBy: { $in: ownerIdsFromTheatre } }
//             ]
//         }

//         // Step 3: Fetch movies
//         const movies = await Movie.find(filter)
//             .populate('addedBy', 'firstName lastName email')
//             .sort({ createdAt: -1 })

//         // Step 4: Attach theatre names to each movie
//         const moviesWithTheatres = await Promise.all(
//             movies.map(async (movie) => {
//                 const theatres = await Theatre.find({ userId: movie.addedBy?._id }).select('theatreName')
//                 return {
//                     ...movie.toObject(),
//                     theatreNames: theatres.map(t => t.theatreName)
//                 }
//             })
//         )

//         return res.status(200).json({ success: true, message: "Movies fetched successfully", data: moviesWithTheatres })
//     } catch (error) {
//         return res.status(500).json({ success: false, message: "Internal Server Error", error: error.message })
//     }
// }

