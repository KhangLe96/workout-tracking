// Set every variable explicitly so a developer's local .env cannot change e2e results.
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.THROTTLE_TTL = '60000';
process.env.THROTTLE_LIMIT = '10000';
process.env.BODY_LIMIT = '1kb';
process.env.MAX_ENTRIES_PER_REQUEST = '3';
process.env.MAX_SETS_PER_ENTRY = '3';
process.env.WHITELIST_DOMAINS = 'localhost:*,*.allowed.test';
process.env.WORKOUT_DB_SCHEMA = 'workout';
