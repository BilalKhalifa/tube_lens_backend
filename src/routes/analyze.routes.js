const express = require('express');
const router = express.Router();
const {
    analyzeChannel,
    getChannelFromDB
} = require('../controllers/analyze.controller');

router.post('/', analyzeChannel);

router.get('/channel/:channelId', getChannelFromDB);

module.exports = router;