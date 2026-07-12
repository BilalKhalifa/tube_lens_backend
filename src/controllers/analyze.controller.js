const youtubeService = require('../services/youtube.service');
const Channel = require('../models/Channel');
const Video = require('../models/Video');
const axios = require('axios');

const CACHE_HOURS = 24;

// Convert ISO duration to seconds safely
const parseDuration = (isoDuration) => {
  if (!isoDuration) return 0;

  const match = isoDuration.match(/PT(\d+H)?(\d+M)?(\d+S)?/);

  const hours = match && match[1] ? parseInt(match[1]) : 0;
  const minutes = match && match[2] ? parseInt(match[2]) : 0;
  const seconds = match && match[3] ? parseInt(match[3]) : 0;

  return (hours * 3600) + (minutes * 60) + seconds;
};

exports.analyzeChannel = async (req, res) => {

  console.log("🔍 Analyze request received from authenticated User ID:", req.user.sub);

  try {
    const { channelInput } = req.body;

    if (!channelInput) {
      return res.status(400).json({
        success: false,
        message: "Channel input is required"
      });
    }

    const cleanInput = channelInput.replace('@', '');

    const channelSearch =
      await youtubeService.getChannelByHandle(cleanInput);

    if (!channelSearch) {
      return res.status(404).json({
        success: false,
        message: "Channel not found"
      });
    }

    const channelId = channelSearch.id.channelId;

    const existingChannel =
      await Channel.findOne({ channelId });

    const now = new Date();
    const isCacheValid =
      existingChannel &&
      existingChannel.lastFetched &&
      (now - existingChannel.lastFetched) <
      CACHE_HOURS * 60 * 60 * 1000;

    let savedChannel;

    if (isCacheValid) {
      savedChannel = existingChannel;
    } else {
      const channelData =
        await youtubeService.getChannelDetails(channelId);

      savedChannel = await Channel.findOneAndUpdate(
        { channelId },
        {
          channelId,
          title: channelData.snippet.title,
          description: channelData.snippet.description,
          subscribers: Number(channelData.statistics.subscriberCount),
          totalViews: Number(channelData.statistics.viewCount),
          totalVideos: Number(channelData.statistics.videoCount),
          thumbnail: channelData.snippet.thumbnails.high.url,
          lastFetched: new Date()
        },
        { upsert: true, returnDocument: 'after' }
      );

      const videos =
        await youtubeService.getChannelVideos(channelId);

      const videoIds =
        videos.map(v => v.id.videoId);

      const videoStats =
        await youtubeService.getVideosStatistics(videoIds);

      const statsMap = {};
      videoStats.forEach(v => {
        statsMap[v.id] = v;
      });

      for (const video of videos) {
        const stats = statsMap[video.id.videoId];
        if (!stats) continue;

        const publishedDate =
          video.snippet.publishedAt
            ? new Date(video.snippet.publishedAt)
            : new Date();

        await Video.findOneAndUpdate(
          { videoId: video.id.videoId },
          {
            videoId: video.id.videoId,
            channelId,
            views: Number(stats.statistics.viewCount),
            likes: Number(stats.statistics.likeCount || 0),
            comments: Number(stats.statistics.commentCount || 0),
            duration: parseDuration(stats.contentDetails.duration),
            publishedAt: publishedDate
          },
          { upsert: true }
        );
      }
    }

    // ===============================
    // ANALYTICS CALCULATION
    // ===============================

    const savedVideos =
      await Video.find({ channelId })
        .sort({ publishedAt: 1 });

    const totalViews =
      savedVideos.reduce(
        (sum, v) => sum + (v.views || 0),
        0
      );

    const totalLikes =
      savedVideos.reduce(
        (sum, v) => sum + (v.likes || 0),
        0
      );

    const totalComments =
      savedVideos.reduce(
        (sum, v) => sum + (v.comments || 0),
        0
      );

    const videoCount =
      savedVideos.length || 1;

    const avgViews = totalViews / videoCount;
    const avgLikes = totalLikes / videoCount;
    const avgComments = totalComments / videoCount;

    const engagementRate =
      totalViews > 0
        ? ((totalLikes + totalComments) / totalViews) * 100
        : 0;

    // ===============================
    // INTELLIGENCE LAYER
    // ===============================

    // 🔥 Momentum
    const midpoint =
      Math.floor(savedVideos.length / 2);

    const olderVideos =
      savedVideos.slice(0, midpoint);

    const recentVideos =
      savedVideos.slice(midpoint);

    const avgOlder =
      olderVideos.reduce(
        (sum, v) => sum + (v.views || 0),
        0
      ) / (olderVideos.length || 1);

    const avgRecent =
      recentVideos.reduce(
        (sum, v) => sum + (v.views || 0),
        0
      ) / (recentVideos.length || 1);

    let momentum = "Stable";

    if (avgRecent > avgOlder * 1.15)
      momentum = "Growing";

    if (avgRecent < avgOlder * 0.85)
      momentum = "Declining";

    const momentumIncreasePercent =
      avgOlder > 0
        ? ((avgRecent - avgOlder) / avgOlder) * 100
        : 0;

    // 🔥 Engagement Score (0–10)
    const engagementScore =
      Math.min(
        10,
        Number((engagementRate / 2).toFixed(1))
      );

    // 🔥 Consistency
    let avgUploadGap = 0;
    let consistencyScore = "Low";

    if (savedVideos.length >= 2) {
      const firstDate =
        savedVideos[0].publishedAt;

      const lastDate =
        savedVideos[
          savedVideos.length - 1
        ].publishedAt;

      const totalDays =
        (lastDate - firstDate) /
        (1000 * 60 * 60 * 24);

      avgUploadGap =
        totalDays /
        (savedVideos.length - 1);

      if (avgUploadGap <= 4)
        consistencyScore = "High";
      else if (avgUploadGap <= 8)
        consistencyScore = "Moderate";
    }

    // 🔥 Subscriber Conversion
    const subscriberConversion =
      savedChannel.subscribers > 0
        ? (avgViews /
          savedChannel.subscribers) *
        100
        : 0;

    // 🔥 Performance Trend (Last 15 Videos)
    const performanceTrend =
      savedVideos
        .slice(-15)
        .map(v => ({
          date: v.publishedAt
            .toISOString()
            .split("T")[0],
          views: v.views
        }));

    // ===============================
    // UPLOAD TIME HEATMAP
    // ===============================

    const heatmapBuckets = {};
    const dayShortNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const dayFullNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

    savedVideos.forEach(v => {
      if (!v.publishedAt) return;
      const pubDate = new Date(v.publishedAt);

      const dayIndex = pubDate.getDay();
      const dayShort = dayShortNames[dayIndex];
      const dayFull = dayFullNames[dayIndex];

      const hour = pubDate.getHours();
      let slot = "";
      if (hour >= 0 && hour < 6) slot = "12AM";
      else if (hour >= 6 && hour < 12) slot = "6AM";
      else if (hour >= 12 && hour < 18) slot = "12PM";
      else if (hour >= 18 && hour < 21) slot = "6PM";
      else slot = "9PM";

      const views = v.views || 0;
      const likes = v.likes || 0;
      const comments = v.comments || 0;

      const score = views > 0 ? (likes + comments) / views : 0;

      const bucketKey = `${dayShort}-${slot}`;
      if (!heatmapBuckets[bucketKey]) {
        heatmapBuckets[bucketKey] = {
          dayShort,
          dayFull,
          slot,
          totalScore: 0,
          count: 0
        };
      }
      heatmapBuckets[bucketKey].totalScore += score;
      heatmapBuckets[bucketKey].count += 1;
    });

    const uploadTimeHeatmap = [];
    let bestUploadTime = null;
    let maxAvgScore = 0;

    const bucketAverages = [];

    for (const key in heatmapBuckets) {
      const b = heatmapBuckets[key];
      const avgScore = b.totalScore / b.count;
      if (avgScore > maxAvgScore) {
        maxAvgScore = avgScore;
      }
      bucketAverages.push({ ...b, avgScore });
    }

    bucketAverages.forEach(b => {
      const normalizedScore = maxAvgScore > 0 ? Math.round((b.avgScore / maxAvgScore) * 100) : 0;

      uploadTimeHeatmap.push({
        day: b.dayShort,
        slot: b.slot,
        score: normalizedScore
      });

      if (!bestUploadTime || normalizedScore > bestUploadTime.engagement) {
        bestUploadTime = {
          day: b.dayFull,
          time: b.slot,
          engagement: normalizedScore
        };
      }
    });

    if (!bestUploadTime) {
      bestUploadTime = { day: "N/A", time: "N/A", engagement: 0 };
    }

    // ===============================
    // AI SERVICE
    // ===============================

    let aiInsights = [];

    try {
      const aiResponse =
        await axios.post(
          `${process.env.AI_SERVICE_URL}/analyze`,
          {
            engagementRate:
              Number(
                engagementRate.toFixed(2)
              ),
            avgViews:
              Math.round(avgViews),
            subscribers:
              savedChannel.subscribers
          }
        );

      aiInsights =
        aiResponse.data.insights || [];
    } catch (err) {
      aiInsights = [
        "AI insights temporarily unavailable."
      ];
    }

    // ===============================
    // FINAL RESPONSE (Backward Safe)
    // ===============================

    return res.json({
      success: true,
      cached: isCacheValid,
      channel: {
        id: savedChannel.channelId,
        title: savedChannel.title,
        subscribers:
          savedChannel.subscribers,
        totalViews:
          savedChannel.totalViews,
        totalVideos:
          savedChannel.totalVideos,
        thumbnail:
          savedChannel.thumbnail
      },

      // 👇 OLD STRUCTURE (kept safe)
      analytics: {
        analyzedVideos:
          savedVideos.length,
        avgViews:
          Math.round(avgViews),
        avgLikes:
          Math.round(avgLikes),
        avgComments:
          Math.round(avgComments),
        engagementRate:
          Number(
            engagementRate.toFixed(2)
          ),
        uploadTimeHeatmap,
        bestUploadTime
      },

      // 👇 NEW INTELLIGENCE LAYER
      intelligence: {
        momentum,
        momentumIncreasePercent:
          Number(
            momentumIncreasePercent.toFixed(
              1
            )
          ),
        engagementScore,
        consistencyScore,
        avgUploadGap:
          Number(avgUploadGap.toFixed(1)),
        subscriberConversion:
          Number(
            subscriberConversion.toFixed(
              1
            )
          )
      },

      performanceTrend,
      aiInsights
    });

  } catch (error) {
    console.error("FULL ERROR:", error);

    return res.status(500).json({
      success: false,
      message:
        "Failed to analyze channel"
    });
  }
};

exports.getChannelFromDB = async (req, res) => {
  try {
    let { channelId } = req.params;

    // If user sends @handle
    if (channelId.startsWith('@')) {
      const cleanHandle = channelId.replace('@', '');

      const channelSearch =
        await youtubeService.getChannelByHandle(cleanHandle);

      if (!channelSearch) {
        return res.status(404).json({
          success: false,
          message: "Channel not found"
        });
      }

      channelId = channelSearch.id.channelId;
    }

    const channel =
      await Channel.findOne({ channelId });

    if (!channel) {
      return res.status(404).json({
        success: false,
        message: "Channel not analyzed yet. Analyze first."
      });
    }

    const videos =
      await Video.find({ channelId })
        .sort({ publishedAt: 1 });

    return res.json({
      success: true,
      channel: {
        id: channel.channelId,
        title: channel.title,
        subscribers: channel.subscribers,
        totalViews: channel.totalViews,
        totalVideos: channel.totalVideos,
        thumbnail: channel.thumbnail
      }
    });

  } catch (error) {
    console.error(error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch channel data"
    });
  }
};