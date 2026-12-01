// A calendar date, or a timestamp with an explicit offset; @IsISO8601({ strict: true }) then rejects impossible dates.
export const WORKOUT_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2}))?$/;
export const CALENDAR_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
