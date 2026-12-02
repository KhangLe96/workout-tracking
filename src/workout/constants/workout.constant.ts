// A calendar date, or a timestamp with an explicit offset. The offset is required: without one, new Date()
// would read the timestamp in the server's timezone.
export const WORKOUT_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2}))?$/;
export const CALENDAR_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const MAX_ENTRIES_PER_REQUEST = 50;
export const MAX_SETS_PER_ENTRY = 20;

export const DEFAULT_HISTORY_LIMIT = 20;
export const MAX_HISTORY_LIMIT = 100;
export const MAX_HISTORY_PAGE = 100_000;
