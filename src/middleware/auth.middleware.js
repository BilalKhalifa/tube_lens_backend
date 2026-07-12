const jwt = require('jsonwebtoken');
const jwksClient = require('jwks-rsa'); // 1. Import JWKS client

// 2. Configure the client pointing to your Supabase project's JWKS Discovery URL
const client = jwksClient({
    jwksUri: 'https://fduxpglsgzmiomggwlei.supabase.co/auth/v1/.well-known/jwks.json',
    cache: true, // Cache the keys locally so we don't query Supabase on every request
    rateLimit: true,
    jwksRequestsPerMinute: 10
    });

    // 3. Create a helper function that fetches the correct key for jsonwebtoken
    function getKey(header, callback) {
    client.getSigningKey(header.kid, function(err, key) {
        if (err) {
        callback(err);
        } else {
        const signingKey = key.getPublicKey();
        callback(null, signingKey);
        }
    });
    }

    const protectRoute = (req, res, next) => {
    const authHeader = req.headers['authorization'];

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Access denied. No token provided.' });
    }

    const token = authHeader.split(' ')[1];

    // 4. Verify the token using our getKey helper and specifying ES256 algorithm
    jwt.verify(token, getKey, { algorithms: ['ES256'] }, (err, decoded) => {
        if (err) {
        console.error("🔴 JWT Verification Error Details:", err);
        return res.status(401).json({ error: 'Invalid or expired token.' });
        }
        
        // 5. Attach decoded user payload to request
        req.user = decoded;
        next();
    });
};

module.exports = protectRoute;