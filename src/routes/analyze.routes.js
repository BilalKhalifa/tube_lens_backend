const express = require('express');
const router = express.Router();
const protectRoute = require('../middleware/auth.middleware')


const {
    analyzeChannel,
    getChannelFromDB
} = require('../controllers/analyze.controller');

router.post('/', protectRoute ,analyzeChannel);

router.get('/channel/:channelId', protectRoute ,getChannelFromDB);

module.exports = router;