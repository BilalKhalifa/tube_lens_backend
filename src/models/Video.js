const mongoose = require('mongoose');

const videoSchema = new mongoose.Schema(
  {
    videoId: {
      type: String,
      required: true,
      unique: true
    },
    channelId: {
      type: String,
      required: true
    },
    title: {
      type: String,
      required: true
    },
    description: {
      type: String
    },
    views: {
      type: Number,
      default: 0
    },
    likes: {
      type: Number,
      default: 0
    },
    comments: {
      type: Number,
      default: 0
    },
    duration: {
      type: Number   // store in seconds
    },
    publishedAt: {
      type: Date
    },
    thumbnail: {
      type: String
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model('Video', videoSchema);
