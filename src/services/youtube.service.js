const axios = require('axios');

const BASE_URL = 'https://www.googleapis.com/youtube/v3';

// 🔎 Search channel using handle
const getChannelByHandle = async (handle) => {
  const response = await axios.get(`${BASE_URL}/search`, {
    params: {
      part: 'snippet',
      q: handle,
      type: 'channel',
      maxResults: 1,
      key: process.env.YOUTUBE_API_KEY
    }
  });

  return response.data.items[0];
};

// 📊 Get full channel details using channelId
const getChannelDetails = async (channelId) => {
  const response = await axios.get(`${BASE_URL}/channels`, {
    params: {
      part: 'snippet,statistics',
      id: channelId,
      key: process.env.YOUTUBE_API_KEY
    }
  });

  return response.data.items[0];
};

// 🎥 Get latest videos
const getChannelVideos = async (channelId) => {
  const response = await axios.get(`${BASE_URL}/search`, {
    params: {
      part: 'snippet',
      channelId: channelId,
      maxResults: 20,
      order: 'date',
      type: 'video',
      key: process.env.YOUTUBE_API_KEY
    }
  });

  return response.data.items;
};

// 📊 Get statistics for multiple videos
const getVideosStatistics = async (videoIds) => {
  const response = await axios.get(`${BASE_URL}/videos`, {
    params: {
      part: 'statistics,contentDetails',
      id: videoIds.join(','),   // comma separated ids
      key: process.env.YOUTUBE_API_KEY
    }
  });

  return response.data.items;
};
module.exports = {
  getChannelByHandle,
  getChannelDetails,
  getChannelVideos,
  getVideosStatistics
};
