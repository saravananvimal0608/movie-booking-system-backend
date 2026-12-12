import mongoose from 'mongoose'

const movieSchema = new mongoose.Schema({

    title: {
        type: String,
        required: true,
        trim: true
    },

    description: {
        type: String,
        required: true
    },

    genre: [{
        type: String,
        enum: ['Action', 'Comedy', 'Drama', 'Horror', 'Romance', 'Thriller', 'Sci-Fi', 'Animation', 'Documentary', 'Fantasy', 'Mystery', 'Adventure'],
        required: true
    }],

    language: [{
        type: String,
        required: true
    }],

    duration: {
        type: Number, // in minutes
        required: true
    },

    releaseDate: {
        type: Date,
        required: true
    },
    

    rating: {
        type: String,
        enum: ['U', 'UA', 'A', 'S'],
        default: 'UA'
    },

    cast: [{
        name: { type: String, required: true },
        role: { type: String },
        image: { type: String }
    }],

    director: {
        type: String,
        required: true
    },

    poster: {
        type: String,  // cloudinary url
        required: true
    },

    banner: {
        type: String   // cloudinary url
    },

    trailerUrl: {
        type: String
    },

    status: {
        type: String,
        enum: ['UPCOMING', 'RELEASED', 'INACTIVE'],
        default: 'UPCOMING'
    },

    theatreId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Theatre',
        required: true
    },

    addedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    }

}, { timestamps: true })

const Movie = mongoose.model('Movie', movieSchema)

export default Movie
