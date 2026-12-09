import mongoose from 'mongoose'

const showSchema = new mongoose.Schema({

    theatreId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Theatre',
        required: true,
        index: true
    },

    screenId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Screen',
        required: true,
        index: true
    },

    movieId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Movie',
        required: true
    },

    showDate: {
        type: Date,
        required: true,
        index: true
    },

    startTime: {
        type: String, // "HH:MM" 24-hour format
        required: true
    },

    endTime: {
        type: String, // "HH:MM" 24-hour format
        required: true
    },


    status: {
        type: String,
        enum: ['ACTIVE', 'INACTIVE'],
        default: 'ACTIVE'
    }

}, { timestamps: true })

const Show = mongoose.model('Show', showSchema)

export default Show
