const youtubeService = require('../services/youtube.service');
const Channel = require('../models/Channel');
const Video = require('../models/Video');

const calculateAnalytics = async (channelId) => {
  const videos = await Video.find({ channelId });

  const totalViews = videos.reduce((sum, v) => sum + (v.views || 0), 0);
  const totalLikes = videos.reduce((sum, v) => sum + (v.likes || 0), 0);
  const totalComments = videos.reduce((sum, v) => sum + (v.comments || 0), 0);

  const avgViews = totalViews / videos.length || 0;
  const engagementRate = totalViews > 0
    ? ((totalLikes + totalComments) / totalViews) * 100
    : 0;

  return {
    avgViews: Math.round(avgViews),
    engagementRate: Number(engagementRate.toFixed(2)),
    totalLikes,
    totalComments
  };
};

exports.compareChannels = async (req, res) => {
  try {
    const { channelA, channelB } = req.body;

    if (!channelA || !channelB) {
      return res.status(400).json({
        success: false,
        message: "Both channels are required"
      });
    }

    const cleanA = channelA.replace('@', '');
    const cleanB = channelB.replace('@', '');

    // 🔎 Search both channels via YouTube
    const searchA = await youtubeService.getChannelByHandle(cleanA);
    const searchB = await youtubeService.getChannelByHandle(cleanB);

    if (!searchA || !searchB) {
      return res.status(404).json({
        success: false,
        message: "One or both channels not found on YouTube"
      });
    }

    const channelIdA = searchA.id.channelId;
    const channelIdB = searchB.id.channelId;

    // 🧠 Fetch from MongoDB (must be analyzed first)
    const chA = await Channel.findOne({ channelId: channelIdA });
    const chB = await Channel.findOne({ channelId: channelIdB });

    if (!chA || !chB) {
      return res.status(404).json({
        success: false,
        message: "One or both channels not analyzed yet. Analyze them first."
      });
    }

    const analyticsA = await calculateAnalytics(channelIdA);
    const analyticsB = await calculateAnalytics(channelIdB);

    // Normalize metrics
    const maxSubs = Math.max(chA.subscribers, chB.subscribers);
    const maxViews = Math.max(analyticsA.avgViews, analyticsB.avgViews);
    const maxEngagement = Math.max(
    analyticsA.engagementRate,
    analyticsB.engagementRate
    );

    // Weighted scoring
    const scoreA =
    ((chA.subscribers / maxSubs) * 25) +
    ((analyticsA.avgViews / maxViews) * 35) +
    ((analyticsA.engagementRate / maxEngagement) * 40);

    const scoreB =
    ((chB.subscribers / maxSubs) * 25) +
    ((analyticsB.avgViews / maxViews) * 35) +
    ((analyticsB.engagementRate / maxEngagement) * 40);


   return res.json({
    success: true,
    channelA: {
        title: chA.title,
        subscribers: chA.subscribers,
        totalVideos: chA.totalVideos,
        ...analyticsA,
        score: Math.round(scoreA)
    },
    channelB: {
        title: chB.title,
        subscribers: chB.subscribers,
        totalVideos: chB.totalVideos,
        ...analyticsB,
        score: Math.round(scoreB)
    },
    winner:
        scoreA > scoreB
        ? chA.title
        : scoreB > scoreA
        ? chB.title
        : "Tie"
    });


  } catch (error) {
    console.error("COMPARE ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Comparison failed"
    });
  }
};
