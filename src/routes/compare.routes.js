const express = require('express');
const router = express.Router();
const compareController = require('../controllers/compare.controller');
const protectRoute = require('../middleware/auth.middleware')

router.post('/', protectRoute ,compareController.compareChannels);

module.exports = router;
