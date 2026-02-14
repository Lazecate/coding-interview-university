import type { BuiltinToolFunction } from '../../models/tool.types.js';

/**
 * 日期时间工具
 * 提供日期时间处理功能
 */
export const datetime: BuiltinToolFunction = (input) => {
  const { operation, value, format, timezone } = input as {
    operation: string;
    value?: string | number;
    format?: string;
    timezone?: string;
  };

  if (!operation || typeof operation !== 'string') {
    throw new Error('Operation is required');
  }

  let date: Date;
  const now = new Date();

  switch (operation) {
    case 'now':
      date = now;
      break;

    case 'parse':
      if (!value) {
        throw new Error('Value is required for parse operation');
      }
      date = new Date(value);
      if (isNaN(date.getTime())) {
        throw new Error(`Invalid date: ${value}`);
      }
      break;

    case 'timestamp':
      if (typeof value === 'number') {
        date = new Date(value * 1000);
      } else if (typeof value === 'string') {
        date = new Date(parseInt(value, 10) * 1000);
      } else {
        date = now;
      }
      break;

    case 'add':
    case 'subtract':
      if (!value) {
        throw new Error('Value is required for add/subtract operation');
      }
      const match = (value as string).match(/^(\d+)\s*(day|hour|minute|second|week|month|year)s?$/i);
      if (!match) {
        throw new Error('Invalid value format. Use format like "1 day", "2 hours", etc.');
      }
      const [, amount, unit] = match;
      const num = parseInt(amount, 10);
      date = new Date(now);

      const multiplier = operation === 'subtract' ? -1 : 1;

      switch (unit.toLowerCase()) {
        case 'day':
          date.setDate(date.getDate() + num * multiplier);
          break;
        case 'hour':
          date.setHours(date.getHours() + num * multiplier);
          break;
        case 'minute':
          date.setMinutes(date.getMinutes() + num * multiplier);
          break;
        case 'second':
          date.setSeconds(date.getSeconds() + num * multiplier);
          break;
        case 'week':
          date.setDate(date.getDate() + num * 7 * multiplier);
          break;
        case 'month':
          date.setMonth(date.getMonth() + num * multiplier);
          break;
        case 'year':
          date.setFullYear(date.getFullYear() + num * multiplier);
          break;
      }
      break;

    default:
      throw new Error(`Unknown operation: ${operation}`);
  }

  return {
    operation,
    iso: date.toISOString(),
    timestamp: Math.floor(date.getTime() / 1000),
    milliseconds: date.getTime(),
    utc: date.toUTCString(),
    local: date.toString(),
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
    hour: date.getHours(),
    minute: date.getMinutes(),
    second: date.getSeconds(),
    dayOfWeek: date.getDay(),
    timezone: timezone || Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
};
