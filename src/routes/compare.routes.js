const express = require('express');
const router = express.Router();
const compareController = require('../controllers/compare.controller');

router.post('/', compareController.compareChannels);

module.exports = router;
